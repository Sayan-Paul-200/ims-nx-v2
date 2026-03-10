import { Request, Response } from 'express';
import {
  eq,
  desc,
  asc,
  and,
  gte,
  lte,
  SQL,
  sql,
  getTableColumns,
  inArray,
  ilike,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { schema, userEmails } from '@invoice-management-system/db';
import {
  CreateInvoiceSchema,
  UpdateInvoiceSchema,
  ExcelInvoiceSchema,
} from './dtos';
import { sendEmail } from '../../../utils/email'; // Added Import
import { AuditService } from '../../../services/audit.service';
import { invalidateKeys, RedisKeys } from '../../../utils/redis';

// --- Helper: Row Level Security ---
async function getScopeCondition(req: Request): Promise<SQL | undefined> {
  const { dbClient } = req.globalContext;
  const { userId, role, projectId } = req.context;

  // 1. Staff: All invoices in their assigned Project
  if (role === 'staff') {
    let condition = eq(schema.invoices.createdById, userId);
    if (projectId) {
      condition = and(condition, eq(schema.invoices.projectId, projectId))!;
    }
    return condition;
  }

  // 2. Accountant: Paid invoices only (+ Project scope)
  if (role === 'accountant') {
    const statusRow = await dbClient
      .select({ id: schema.invoiceStatuses.id })
      .from(schema.invoiceStatuses)
      .where(eq(schema.invoiceStatuses.name, 'Paid'))
      .limit(1);

    if (statusRow.length === 0) return undefined; // No 'Paid' status found = Access Denied to all

    let condition = eq(schema.invoices.statusId, statusRow[0].id);
    if (projectId) {
      condition = and(condition, eq(schema.invoices.projectId, projectId))!;
    }
    return condition;
  }

  // 3. Admin: All access
  return undefined;
}

// --- Helper: Dynamic Sort Column ---

// --- Handlers ---

export const listInvoicesWithDeductions = async (
  req: Request,
  res: Response,
) => {
  const { dbClient } = req.globalContext;
  const {
    projectId,
    statusId,
    from,
    to,
    deductionFilter, // e.g. 'tds', 'bocw'
    sortOrder,
    stateId, // ADDED
    billCategoryId, // ADDED
    page = '1',
    limit = '20',
    search, // Added search param
  } = req.query;

  const pageNum = Math.max(1, Number(page));
  const limitNum = Math.max(1, Number(limit));
  const offset = (pageNum - 1) * limitNum;

  try {
    const scope = await getScopeCondition(req);

    // Edge Case for Accountant
    if (req.context.role === 'accountant' && !scope) {
      res.json({
        data: [],
        meta: { total: 0, page: pageNum, limit: limitNum, totalPages: 0 },
      });
      return;
    }

    const filters: SQL[] = [];

    // 1. RLS
    if (scope) filters.push(scope);

    // 2. Standard Filters
    if (typeof projectId === 'string' && projectId)
      filters.push(eq(schema.invoices.projectId, projectId));
    if (typeof statusId === 'string' && statusId)
      filters.push(eq(schema.invoices.statusId, statusId));
    if (typeof stateId === 'string' && stateId)
      filters.push(eq(schema.invoices.stateId, stateId)); // ADDED
    if (typeof billCategoryId === 'string' && billCategoryId)
      filters.push(eq(schema.invoices.billCategoryId, billCategoryId)); // ADDED
    if (typeof from === 'string' && from)
      filters.push(gte(schema.invoices.invoiceDate, from));
    if (typeof to === 'string' && to)
      filters.push(lte(schema.invoices.invoiceDate, to));
    if (typeof search === 'string' && search)
      filters.push(ilike(schema.invoices.invoiceNumber, `%${search}%`)); // Added search filter

    // 3. Deduction Filter (Primary Logic)
    let deductionCol: any = null;
    if (typeof deductionFilter === 'string') {
      const columnMap: Record<string, any> = {
        tds: schema.invoices.tds,
        bocw: schema.invoices.bocw,
        retention: schema.invoices.retention,
        gstWithheld: schema.invoices.gstWithheld,
        gstTds: schema.invoices.gstTds,
        lowDepthDeduction: schema.invoices.lowDepthDeduction,
        ld: schema.invoices.ld,
        slaPenalty: schema.invoices.slaPenalty,
        penalty: schema.invoices.penalty,
        otherDeduction: schema.invoices.otherDeduction,
      };

      const col = columnMap[deductionFilter];
      if (col) {
        deductionCol = col;
        filters.push(sql`${col} > 0`);
      }
    }

    const finalCondition = filters.length > 0 ? and(...filters) : undefined;

    const query = dbClient
      .select({
        id: schema.invoices.id,
        createdById: schema.invoices.createdById,
        projectId: schema.invoices.projectId,
        billCategoryId: schema.invoices.billCategoryId,
        milestoneId: schema.invoices.milestoneId,
        stateId: schema.invoices.stateId,
        statusId: schema.invoices.statusId,
        gstPercentageId: schema.gstPercentages.id,

        invoiceNumber: schema.invoices.invoiceNumber,
        invoiceDate: schema.invoices.invoiceDate,
        submissionDate: schema.invoices.submissionDate,

        basicAmount: schema.invoices.basicAmount,
        gstAmount: schema.invoices.gstAmount,
        totalAmount: schema.invoices.totalAmount,

        passedAmountByClient: schema.invoices.passedAmountByClient,
        retention: schema.invoices.retention,
        gstWithheld: schema.invoices.gstWithheld,
        tds: schema.invoices.tds,
        gstTds: schema.invoices.gstTds,
        bocw: schema.invoices.bocw,
        lowDepthDeduction: schema.invoices.lowDepthDeduction,
        ld: schema.invoices.ld,
        slaPenalty: schema.invoices.slaPenalty,
        penalty: schema.invoices.penalty,
        otherDeduction: schema.invoices.otherDeduction,
        totalDeduction: schema.invoices.totalDeduction,
        netPayable: schema.invoices.netPayable,

        amountPaidByClient: schema.invoices.amountPaidByClient,
        paymentDate: schema.invoices.paymentDate,
        balancePendingAmount: schema.invoices.balancePendingAmount,

        remarks: schema.invoices.remarks,
        accountantStatus: schema.invoices.accountantStatus, // Added missing field
        rejectionReason: schema.invoices.rejectionReason,
        invoiceCopyUrl: schema.invoices.invoiceCopyUrl,
        proofOfSubmissionUrl: schema.invoices.proofOfSubmissionUrl,
        supportingDocuments: schema.invoices.supportingDocuments,

        status: schema.invoiceStatuses.name,
        projectName: schema.projects.name,
        createdAt: schema.invoices.createdAt,

        createdByName: schema.users.fullName,
        createdByAvatar: schema.users.userPhotoUrl,
        createdByRole: schema.users.role,
        stateName: schema.states.name,
      })
      .from(schema.invoices)
      .leftJoin(
        schema.invoiceStatuses,
        eq(schema.invoices.statusId, schema.invoiceStatuses.id),
      )
      .leftJoin(
        schema.projects,
        eq(schema.invoices.projectId, schema.projects.id),
      )
      .leftJoin(schema.users, eq(schema.invoices.createdById, schema.users.id))
      .leftJoin(schema.states, eq(schema.invoices.stateId, schema.states.id))
      .leftJoin(
        schema.gstPercentages,
        eq(schema.invoices.gstPercentageValue, schema.gstPercentages.value),
      )
      .where(finalCondition);

    // 4. Sorting Logic (Refined per User Request)
    let sortCol: any = schema.invoices.createdAt; // Default fallback
    const sortBy = req.query.sortBy as string;

    if (sortBy === 'updated_at' || sortBy === 'updatedAt') {
      sortCol = schema.invoices.updatedAt;
    } else if (sortBy === 'created_at' || sortBy === 'createdAt') {
      sortCol = schema.invoices.createdAt;
    }

    if (deductionCol) {
      sortCol = deductionCol;
    }

    // Since user says "backend handler will have no relation to sortBy", we ignore req.query.sortBy.
    // We only look at sortOrder.
    const direction = sortOrder === 'asc' ? asc : desc;

    query.orderBy(direction(sortCol)).limit(limitNum).offset(offset);

    // 5. Get Total Count (Separate Query for Metadata)
    const totalCount = await getTotalCount(dbClient, finalCondition);
    const totalPages = Math.ceil(totalCount / limitNum);

    const results = await query;
    res.json({
      data: results,
      meta: {
        total: totalCount,
        page: pageNum,
        limit: limitNum,
        totalPages: totalPages,
      },
    });
  } catch (error) {
    console.error('List Deductions Error:', error);
    res.status(500).json({ error: 'Failed to fetch deductions' });
  }
};
// Helper to get total count
const getTotalCount = async (dbClient: any, conditions: SQL | undefined) => {
  const result = await dbClient
    .select({ count: sql<number>`count(*)` }) // Correctly use count(*) logic
    .from(schema.invoices)
    .where(conditions);
  return Number(result[0]?.count || 0);
};

export const listInvoices = async (req: Request, res: Response) => {
  const { dbClient } = req.globalContext;
  const {
    projectId,
    statusId,
    stateId, // Added Filter
    billCategoryId, // Added Filter
    from,
    to,
    dateType, // 'invoiceDate' or 'submissionDate'
    page = '1',
    limit = '20',
    fetchAllIds, // Existing: Flag to fetch all matching IDs for bulk operations
    exportAll, // ADDED: Flag to fetch all full records for export
    search, // Added search param
    sortBy, // ADDED: Sort Param
    sortOrder, // ADDED: Sort Order
  } = req.query;

  // Optimized Path: Fetch All IDs (No Pagination, Lightweight)
  if (fetchAllIds === 'true') {
    try {
      const scope = await getScopeCondition(req);
      if (req.context.role === 'accountant' && !scope) {
        res.json({ data: [] });
        return;
      }
      const filters: SQL[] = [];
      if (scope) filters.push(scope);
      if (typeof projectId === 'string' && projectId)
        filters.push(eq(schema.invoices.projectId, projectId));
      if (typeof statusId === 'string' && statusId)
        filters.push(eq(schema.invoices.statusId, statusId));
      if (typeof stateId === 'string' && stateId)
        filters.push(eq(schema.invoices.stateId, stateId));
      if (typeof billCategoryId === 'string' && billCategoryId)
        filters.push(eq(schema.invoices.billCategoryId, billCategoryId));

      const dateCol =
        dateType === 'submissionDate'
          ? schema.invoices.submissionDate
          : schema.invoices.invoiceDate;
      if (typeof from === 'string' && from) filters.push(gte(dateCol, from));
      if (typeof to === 'string' && to) filters.push(lte(dateCol, to));

      const finalCondition = filters.length > 0 ? and(...filters) : undefined;

      const results = await dbClient
        .select({
          id: schema.invoices.id,
          invoiceNumber: schema.invoices.invoiceNumber,
        })
        .from(schema.invoices)
        .where(finalCondition);

      res.json({ data: results });
      return;
    } catch (error) {
      console.error('Fetch All IDs Error:', error);
      res.status(500).json({ error: 'Failed to fetch invoice IDs' });
      return;
    }
  }

  // Optimized Path: Export All Full Records (No Pagination)
  if (exportAll === 'true') {
    try {
      const scope = await getScopeCondition(req);
      if (req.context.role === 'accountant' && !scope) {
        res.json({ data: [] });
        return;
      }

      const filters: SQL[] = [];
      if (scope) filters.push(scope);
      if (typeof projectId === 'string' && projectId)
        filters.push(eq(schema.invoices.projectId, projectId));
      if (typeof statusId === 'string' && statusId)
        filters.push(eq(schema.invoices.statusId, statusId));
      if (typeof stateId === 'string' && stateId)
        filters.push(eq(schema.invoices.stateId, stateId));
      if (typeof billCategoryId === 'string' && billCategoryId)
        filters.push(eq(schema.invoices.billCategoryId, billCategoryId));

      const dateCol =
        dateType === 'submissionDate'
          ? schema.invoices.submissionDate
          : schema.invoices.invoiceDate;
      if (typeof from === 'string' && from) filters.push(gte(dateCol, from));
      if (typeof to === 'string' && to) filters.push(lte(dateCol, to));

      const finalCondition = filters.length > 0 ? and(...filters) : undefined;

      const results = await dbClient
        .select({
          id: schema.invoices.id,
          createdById: schema.invoices.createdById,
          projectId: schema.invoices.projectId,
          billCategoryId: schema.invoices.billCategoryId,
          milestoneId: schema.invoices.milestoneId,
          stateId: schema.invoices.stateId,
          statusId: schema.invoices.statusId,
          gstPercentageId: schema.gstPercentages.id,

          invoiceNumber: schema.invoices.invoiceNumber,
          invoiceDate: schema.invoices.invoiceDate,
          submissionDate: schema.invoices.submissionDate,

          basicAmount: schema.invoices.basicAmount,
          gstAmount: schema.invoices.gstAmount,
          totalAmount: schema.invoices.totalAmount,

          passedAmountByClient: schema.invoices.passedAmountByClient,
          retention: schema.invoices.retention,
          gstWithheld: schema.invoices.gstWithheld,
          tds: schema.invoices.tds,
          gstTds: schema.invoices.gstTds,
          bocw: schema.invoices.bocw,
          lowDepthDeduction: schema.invoices.lowDepthDeduction,
          ld: schema.invoices.ld,
          slaPenalty: schema.invoices.slaPenalty,
          penalty: schema.invoices.penalty,
          otherDeduction: schema.invoices.otherDeduction,
          totalDeduction: schema.invoices.totalDeduction,
          netPayable: schema.invoices.netPayable,

          amountPaidByClient: schema.invoices.amountPaidByClient,
          paymentDate: schema.invoices.paymentDate,
          balancePendingAmount: schema.invoices.balancePendingAmount,

          remarks: schema.invoices.remarks,
          accountantStatus: schema.invoices.accountantStatus,
          rejectionReason: schema.invoices.rejectionReason,

          invoiceCopyUrl: schema.invoices.invoiceCopyUrl,
          proofOfSubmissionUrl: schema.invoices.proofOfSubmissionUrl,
          supportingDocuments: schema.invoices.supportingDocuments,

          status: schema.invoiceStatuses.name,
          projectName: schema.projects.name,
          createdAt: schema.invoices.createdAt,

          createdByName: schema.users.fullName,
          createdByAvatar: schema.users.userPhotoUrl,
          createdByRole: schema.users.role,
          stateName: schema.states.name,
        })
        .from(schema.invoices)
        .leftJoin(
          schema.invoiceStatuses,
          eq(schema.invoices.statusId, schema.invoiceStatuses.id),
        )
        .leftJoin(
          schema.projects,
          eq(schema.invoices.projectId, schema.projects.id),
        )
        .leftJoin(
          schema.users,
          eq(schema.invoices.createdById, schema.users.id),
        )
        .leftJoin(schema.states, eq(schema.invoices.stateId, schema.states.id))
        .leftJoin(
          schema.gstPercentages,
          eq(schema.invoices.gstPercentageValue, schema.gstPercentages.value),
        )
        .where(finalCondition)
        .orderBy(desc(schema.invoices.createdAt));

      res.json({ data: results });
      return;
    } catch (error) {
      console.error('Export All Error:', error);
      res.status(500).json({ error: 'Failed to export invoices' });
      return;
    }
  }

  const pageNum = Math.max(1, Number(page));
  const limitNum = Math.max(1, Number(limit));
  const offset = (pageNum - 1) * limitNum;

  try {
    const accountantUser = alias(schema.users, 'accountant_user');
    const scope = await getScopeCondition(req);

    // Edge Case for Accountant: If 'Paid' status doesn't exist, show nothing
    if (req.context.role === 'accountant' && !scope) {
      res.json({
        data: [],
        meta: { total: 0, page: pageNum, limit: limitNum, totalPages: 0 },
      });
      return;
    }

    const filters: SQL[] = [];

    // Apply RLS Scope
    if (scope) filters.push(scope);

    // Apply Query Params
    if (typeof projectId === 'string' && projectId)
      filters.push(eq(schema.invoices.projectId, projectId));
    if (typeof statusId === 'string' && statusId)
      filters.push(eq(schema.invoices.statusId, statusId));
    if (typeof stateId === 'string' && stateId)
      filters.push(eq(schema.invoices.stateId, stateId)); // Added
    if (typeof billCategoryId === 'string' && billCategoryId)
      filters.push(eq(schema.invoices.billCategoryId, billCategoryId)); // Added
    if (typeof search === 'string' && search)
      filters.push(ilike(schema.invoices.invoiceNumber, `%${search}%`)); // Added search filter

    // Date Filtering
    const dateCol =
      dateType === 'submissionDate'
        ? schema.invoices.submissionDate
        : schema.invoices.invoiceDate;
    if (typeof from === 'string' && from) filters.push(gte(dateCol, from));
    if (typeof to === 'string' && to) filters.push(lte(dateCol, to));

    const finalCondition = filters.length > 0 ? and(...filters) : undefined;

    // Sorting Logic
    let sortCol: any = schema.invoices.createdAt; // Default fallback
    if (sortBy === 'updated_at' || sortBy === 'updatedAt') {
      sortCol = schema.invoices.updatedAt;
    } else if (sortBy === 'created_at' || sortBy === 'createdAt') {
      sortCol = schema.invoices.createdAt;
    } else if (sortBy === 'invoiceNumber') {
      sortCol = schema.invoices.invoiceNumber;
    } else if (sortBy === 'invoiceDate') {
      sortCol = schema.invoices.invoiceDate;
    } else if (sortBy === 'totalAmount') {
      sortCol = schema.invoices.totalAmount;
    }

    const direction = sortOrder === 'asc' ? asc : desc;

    // 1. Get Data
    const dataQuery = dbClient
      .select({
        id: schema.invoices.id,
        createdById: schema.invoices.createdById,
        projectId: schema.invoices.projectId,
        billCategoryId: schema.invoices.billCategoryId,
        milestoneId: schema.invoices.milestoneId,
        stateId: schema.invoices.stateId,
        statusId: schema.invoices.statusId,
        gstPercentageId: schema.gstPercentages.id,

        invoiceNumber: schema.invoices.invoiceNumber,
        invoiceDate: schema.invoices.invoiceDate,
        submissionDate: schema.invoices.submissionDate,

        basicAmount: schema.invoices.basicAmount,
        gstAmount: schema.invoices.gstAmount,
        totalAmount: schema.invoices.totalAmount,

        // Deductions & Adjustments
        passedAmountByClient: schema.invoices.passedAmountByClient,
        retention: schema.invoices.retention,
        gstWithheld: schema.invoices.gstWithheld,
        tds: schema.invoices.tds,
        gstTds: schema.invoices.gstTds,
        bocw: schema.invoices.bocw,
        lowDepthDeduction: schema.invoices.lowDepthDeduction,
        ld: schema.invoices.ld,
        slaPenalty: schema.invoices.slaPenalty,
        penalty: schema.invoices.penalty,
        otherDeduction: schema.invoices.otherDeduction,
        totalDeduction: schema.invoices.totalDeduction,
        netPayable: schema.invoices.netPayable,

        amountPaidByClient: schema.invoices.amountPaidByClient,
        paymentDate: schema.invoices.paymentDate,
        balancePendingAmount: schema.invoices.balancePendingAmount,

        remarks: schema.invoices.remarks,
        accountantStatus: schema.invoices.accountantStatus,
        rejectionReason: schema.invoices.rejectionReason,

        // Files
        invoiceCopyUrl: schema.invoices.invoiceCopyUrl,
        proofOfSubmissionUrl: schema.invoices.proofOfSubmissionUrl,
        supportingDocuments: schema.invoices.supportingDocuments,

        status: schema.invoiceStatuses.name, // Join for display
        projectName: schema.projects.name,
        createdAt: schema.invoices.createdAt,

        // Creator Details
        // Creator Details
        createdByName: schema.users.fullName,
        createdByAvatar: schema.users.userPhotoUrl,
        createdByRole: schema.users.role,
        stateName: schema.states.name,

        // Accountant Action Details
        accountantActionAt: schema.invoices.accountantActionAt,
        accountantActionBy: schema.invoices.accountantActionBy,
        accountantActionByName: accountantUser.fullName,
        accountantActionByAvatar: accountantUser.userPhotoUrl,
      })
      .from(schema.invoices)
      .leftJoin(
        schema.invoiceStatuses,
        eq(schema.invoices.statusId, schema.invoiceStatuses.id),
      )
      .leftJoin(
        schema.projects,
        eq(schema.invoices.projectId, schema.projects.id),
      )
      .leftJoin(schema.users, eq(schema.invoices.createdById, schema.users.id))
      .leftJoin(schema.states, eq(schema.invoices.stateId, schema.states.id))
      .leftJoin(
        schema.gstPercentages,
        eq(schema.invoices.gstPercentageValue, schema.gstPercentages.value),
      )
      .leftJoin(
        accountantUser,
        eq(schema.invoices.accountantActionBy, accountantUser.id),
      ) // Aliased Join
      .where(finalCondition)
      .orderBy(direction(sortCol))
      .limit(limitNum)
      .offset(offset);

    // 2. Get Total Count (Separate Query for Metadata)
    const totalCount = await getTotalCount(dbClient, finalCondition);
    const totalPages = Math.ceil(totalCount / limitNum);

    const results = await dataQuery;

    res.json({
      data: results,
      meta: {
        total: totalCount,
        page: pageNum,
        limit: limitNum,
        totalPages: totalPages,
      },
    });
  } catch (error) {
    console.error('List Error:', error);
    res.status(500).json({ error: 'Failed to fetch invoices' });
  }
};

export const getInvoice = async (req: Request, res: Response) => {
  const { dbClient } = req.globalContext;
  const { id } = req.params;

  try {
    const accountantUser = alias(schema.users, 'accountant_user');
    const scope = await getScopeCondition(req);

    if (req.context.role === 'accountant' && !scope) {
      res.status(404).json({ error: 'Invoice not found' });
      return;
    }

    const result = await dbClient
      .select({
        ...getTableColumns(schema.invoices), // Select all invoice fields (includes gstPercentageValue)
        status: schema.invoiceStatuses.name,
        projectName: schema.projects.name,
        createdByName: schema.users.fullName,
        createdByAvatar: schema.users.userPhotoUrl,
        createdByRole: schema.users.role,
        stateName: schema.states.name,
        billCategoryName: schema.billCategories.name,
        milestoneName: schema.milestones.name,
        // gstValue: schema.gstPercentages.value, // Already have gstPercentageValue in table
        gstPercentageId: schema.gstPercentages.id, // Recover ID for UI

        accountantActionByName: accountantUser.fullName,
        accountantActionByAvatar: accountantUser.userPhotoUrl,
      })
      .from(schema.invoices)
      .leftJoin(
        schema.invoiceStatuses,
        eq(schema.invoices.statusId, schema.invoiceStatuses.id),
      )
      .leftJoin(
        schema.projects,
        eq(schema.invoices.projectId, schema.projects.id),
      )
      .leftJoin(schema.users, eq(schema.invoices.createdById, schema.users.id))
      .leftJoin(schema.states, eq(schema.invoices.stateId, schema.states.id))
      .leftJoin(
        schema.billCategories,
        eq(schema.invoices.billCategoryId, schema.billCategories.id),
      )
      .leftJoin(
        schema.milestones,
        eq(schema.invoices.milestoneId, schema.milestones.id),
      )
      // Aliased Join for Accountant details
      .leftJoin(
        accountantUser,
        eq(schema.invoices.accountantActionBy, accountantUser.id),
      )
      // .leftJoin(schema.gstPercentages, eq(schema.invoices.gstPercentageId, schema.gstPercentages.id)) // REMOVED
      // We join on VALUE to try and recover the ID for frontend dropdowns
      .leftJoin(
        schema.gstPercentages,
        eq(schema.invoices.gstPercentageValue, schema.gstPercentages.value),
      )
      .where(
        scope
          ? and(eq(schema.invoices.id, id), scope)
          : eq(schema.invoices.id, id),
      )
      .limit(1);

    if (result.length === 0) {
      res.status(404).json({
        error: 'Invoice not found',
        debug: {
          role: req.context.role,
          userId: req.context.userId,
          userProjectId: req.context.projectId,
          reqId: id,
        },
      });
      return;
    }

    // Parse updateHistory if it's a string (Handle corrupted data legacy fix)
    const invoice = result[0];
    if (invoice.updateHistory && typeof invoice.updateHistory === 'string') {
      try {
        invoice.updateHistory = JSON.parse(invoice.updateHistory);
      } catch (e) {
        // If parsing fails (corrupted data), return empty array
        invoice.updateHistory = [] as any;
      }
    }

    res.json(invoice);
  } catch (error) {
    console.error('Get Error:', error);
    res.status(500).json({ error: 'Failed to fetch invoice' });
  }
};

// --- Helper: Send Paid Invoice Email ---
async function sendPaidInvoiceNotification(
  dbClient: any,
  invoiceId: string,
  actionUserId: string,
) {
  try {
    // 1. Fetch Invoice Details with Project Name
    const [invoice] = await dbClient
      .select({
        invoiceNumber: schema.invoices.invoiceNumber,
        invoiceDate: schema.invoices.invoiceDate,
        totalAmount: schema.invoices.totalAmount,
        projectName: schema.projects.name,
        id: schema.invoices.id,
      })
      .from(schema.invoices)
      .leftJoin(
        schema.projects,
        eq(schema.invoices.projectId, schema.projects.id),
      )
      .where(eq(schema.invoices.id, invoiceId))
      .limit(1);

    if (!invoice) {
      console.error(`[Email] Invoice ${invoiceId} not found for notification.`);
      return;
    }

    // 2. Fetch Action User
    const [actionUser] = await dbClient
      .select({ name: schema.users.fullName, email: schema.userEmails.email })
      .from(schema.users)
      .leftJoin(
        schema.userEmails,
        and(
          eq(schema.users.id, schema.userEmails.userId),
          eq(schema.userEmails.isPrimary, true),
        ),
      )
      .where(eq(schema.users.id, actionUserId))
      .limit(1);

    // 3. Fetch Active Accountants
    const accountants = await dbClient
      .select({ name: schema.users.fullName, email: schema.userEmails.email })
      .from(schema.users)
      .leftJoin(
        schema.userEmails,
        and(
          eq(schema.users.id, schema.userEmails.userId),
          eq(schema.userEmails.isPrimary, true),
        ),
      )
      .where(
        and(
          eq(schema.users.role, 'accountant'),
          eq(schema.users.status, 'active'),
        ),
      );

    // 4. Send Emails
    const emailData = {
      actionByUserName: actionUser?.name || 'Unknown User',
      actionByUserEmail: actionUser?.email || 'N/A',
      invoiceNumber: invoice.invoiceNumber,
      projectName: invoice.projectName || 'N/A',
      invoiceDate: invoice.invoiceDate
        ? new Date(invoice.invoiceDate).toLocaleDateString()
        : 'N/A',
      totalAmount: invoice.totalAmount || '0.00',
      actionDate: new Date().toLocaleString(),
      invoiceId: invoice.id,
    };

    for (const accountant of accountants) {
      if (accountant.email) {
        await sendEmail(
          accountant.email,
          `Invoice ${invoice.invoiceNumber} Marked as Paid`,
          'paidInvoiceAccountant',
          {
            recipientName: accountant.name,
            ...emailData,
          },
        );
      }
    }
  } catch (error) {
    console.error('Failed to send paid invoice notifications:', error);
  }
}

// --- Helper: Send Accountant Action Email ---
async function sendAccountantActionNotification(
  dbClient: any,
  invoiceId: string,
  actionUserId: string,
  actionText: 'Approved' | 'Decline',
  rejectionReason?: string | null,
) {
  try {
    // 1. Fetch Invoice Details with Project Name and Creator Email
    const [invoice] = await dbClient
      .select({
        invoiceNumber: schema.invoices.invoiceNumber,
        totalAmount: schema.invoices.totalAmount,
        projectName: schema.projects.name,
        creatorName: schema.users.fullName,
        creatorEmail: schema.userEmails.email,
        id: schema.invoices.id,
      })
      .from(schema.invoices)
      .leftJoin(
        schema.projects,
        eq(schema.invoices.projectId, schema.projects.id),
      )
      .leftJoin(schema.users, eq(schema.invoices.createdById, schema.users.id))
      .leftJoin(
        schema.userEmails,
        and(
          eq(schema.users.id, schema.userEmails.userId),
          eq(schema.userEmails.isPrimary, true),
        ),
      )
      .where(eq(schema.invoices.id, invoiceId))
      .limit(1);

    if (!invoice || !invoice.creatorEmail) {
      console.error(
        `[Email] Invoice ${invoiceId} or creator email not found for accountant notification.`,
      );
      return;
    }

    // 2. Fetch Action User (Accountant)
    const [actionUser] = await dbClient
      .select({ name: schema.users.fullName })
      .from(schema.users)
      .where(eq(schema.users.id, actionUserId))
      .limit(1);

    // 3. Send Emails
    const emailData = {
      recipientName: invoice.creatorName || 'User',
      actionByUserName: actionUser?.name || 'Accountant',
      invoiceNumber: invoice.invoiceNumber,
      projectName: invoice.projectName || 'N/A',
      totalAmount: invoice.totalAmount || '0.00',
      actionDate: new Date().toLocaleString(),
    };

    if (actionText === 'Approved') {
      await sendEmail(
        invoice.creatorEmail,
        `Invoice ${invoice.invoiceNumber} Approved`,
        'accountantApproved',
        emailData,
      );
    } else {
      await sendEmail(
        invoice.creatorEmail,
        `Invoice ${invoice.invoiceNumber} Declined`,
        'accountantDeclined',
        {
          ...emailData,
          rejectionReason: rejectionReason || undefined,
        },
      );
    }
  } catch (error) {
    console.error(
      `Failed to send accountant ${actionText} notification:`,
      error,
    );
  }
}

export const createInvoice = async (req: Request, res: Response) => {
  const { dbClient } = req.globalContext;
  const { userId, projectId: userProjectId, role } = req.context;

  const validated = CreateInvoiceSchema.safeParse(req.body);
  if (!validated.success) {
    res.status(400).json({ errors: validated.error.issues });
    return;
  }
  const input = validated.data;

  // Enforce Staff Project Restriction (Requirement 01.b)
  if (role === 'staff') {
    if (!userProjectId) {
      res
        .status(403)
        .json({ error: 'Staff user must be assigned to a project' });
      return;
    }
    if (input.projectId !== userProjectId) {
      res
        .status(403)
        .json({ error: 'Cannot create invoice for a different project' });
      return;
    }
  }

  // --- VALIDATION: Check Project Assignments ---
  // Validate Bill Category
  if (input.billCategoryId) {
    const allowedCategories = await dbClient
      .select({ id: schema.projectBillCategories.billCategoryId })
      .from(schema.projectBillCategories)
      .where(eq(schema.projectBillCategories.projectId, input.projectId));

    // Only validate if project has ANY assigned categories
    if (allowedCategories.length > 0) {
      const isAllowed = allowedCategories.some(
        (c: any) => c.id === input.billCategoryId,
      );
      if (!isAllowed) {
        res.status(400).json({
          error: 'Selected Bill Category is not assigned to this Project.',
        });
        return;
      }
    }
  }

  // Validate Milestone
  if (input.milestoneId) {
    const allowedMilestones = await dbClient
      .select({ id: schema.projectMilestones.milestoneId })
      .from(schema.projectMilestones)
      .where(eq(schema.projectMilestones.projectId, input.projectId));

    if (allowedMilestones.length > 0) {
      const isAllowed = allowedMilestones.some(
        (m: any) => m.id === input.milestoneId,
      );
      if (!isAllowed) {
        res.status(400).json({
          error: 'Selected Milestone is not assigned to this Project.',
        });
        return;
      }
    }
  }

  try {
    // Uniqueness Check (Requirement 05: Invoice Number + Milestone must be unique)
    if (input.milestoneId) {
      const existingSimilar = await dbClient
        .select({ id: schema.invoices.id })
        .from(schema.invoices)
        .where(
          and(
            eq(schema.invoices.invoiceNumber, input.invoiceNumber),
            eq(schema.invoices.milestoneId, input.milestoneId),
          ),
        )
        .limit(1);

      if (existingSimilar.length > 0) {
        res.status(400).json({
          error: 'An invoice with this Number and Milestone already exists.',
        });
        return;
      }
    }

    // GST Value Lookup (Validation against Project REMOVED per user request)
    let finalGstValue = '0.00';
    if (input.gstPercentageId) {
      const [gstRow] = await dbClient
        .select({ value: schema.gstPercentages.value })
        .from(schema.gstPercentages)
        .where(eq(schema.gstPercentages.id, input.gstPercentageId))
        .limit(1);

      if (gstRow) {
        finalGstValue = gstRow.value || '0.00';
      }
    } else {
      // If no ID provided, check input.gstPercentageValue (for bulk import bypass or manual override?)
      // Standard flow via UI uses ID.
    }

    // If statusId is missing, default to 'Under Process' (Requirement 04)
    let statusId = input.statusId;
    if (!statusId) {
      // ... rest of the status fetching code
      const [defaultStatus] = await dbClient
        .select()
        .from(schema.invoiceStatuses)
        .where(eq(schema.invoiceStatuses.name, 'Under Process'))
        .limit(1);

      if (defaultStatus) statusId = defaultStatus.id;
      else {
        const [anyStatus] = await dbClient
          .select()
          .from(schema.invoiceStatuses)
          .limit(1);
        if (!anyStatus)
          throw new Error('No Invoice Statuses defined in system');
        statusId = anyStatus.id;
      }
    }

    // NEW: Check if Status is 'Paid', then set accountantStatus = 'waiting for approval'
    let accountantStatus:
      | 'waiting for approval'
      | 'Approved'
      | 'Decline'
      | null = null;
    let shouldSendEmail = false;
    if (statusId) {
      const [paidStatus] = await dbClient
        .select()
        .from(schema.invoiceStatuses)
        .where(eq(schema.invoiceStatuses.name, 'Paid'))
        .limit(1);

      if (paidStatus && paidStatus.id === statusId) {
        accountantStatus = 'waiting for approval';
        shouldSendEmail = true;
      }
    }

    // Extract fields to exclude from insert (Type-safe removal)
    const {
      gstPercentageId: _gId,
      gstPercentageValue: _gVal,
      ...insertData
    } = input;
    void _gId;
    void _gVal;

    // Explicitly set identical CreatedAt and UpdatedAt
    const now = new Date();

    const [newInvoice] = await dbClient
      .insert(schema.invoices)
      .values({
        ...insertData,
        statusId: statusId!,
        accountantStatus: accountantStatus,
        createdById: userId,
        gstPercentageValue: finalGstValue, // NEW: Store Value
        // Drizzle requires strings for decimal columns
        basicAmount: input.basicAmount.toString(),
        gstAmount: input.gstAmount.toString(),
        totalAmount: input.totalAmount.toString(),
        passedAmountByClient: input.passedAmountByClient?.toString() || '0',
        retention: input.retention?.toString() || '0',
        gstWithheld: input.gstWithheld?.toString() || '0',
        tds: input.tds?.toString() || '0',
        gstTds: input.gstTds?.toString() || '0',
        bocw: input.bocw?.toString() || '0',
        lowDepthDeduction: input.lowDepthDeduction?.toString() || '0',
        ld: input.ld?.toString() || '0',
        slaPenalty: input.slaPenalty?.toString() || '0',
        penalty: input.penalty?.toString() || '0',
        otherDeduction: input.otherDeduction?.toString() || '0',
        totalDeduction: input.totalDeduction?.toString() || '0',
        netPayable: input.netPayable?.toString() || '0',
        amountPaidByClient: input.amountPaidByClient?.toString() || '0',
        balancePendingAmount: input.balancePendingAmount?.toString() || '0',
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    if (shouldSendEmail) {
      // Async execution - do not await
      sendPaidInvoiceNotification(dbClient, newInvoice.id, userId).catch(
        (err) => console.error('Async Email Notification Failed:', err),
      );
    }

    // Audit Log
    void AuditService.log(req, 'CREATE', 'INVOICE', newInvoice.id, {
      invoiceNumber: newInvoice.invoiceNumber,
      amount: newInvoice.totalAmount,
    });

    // Invalidate Dashboard Cache
    await invalidateKeys(RedisKeys.DASHBOARD + ':*');

    res.status(201).json(newInvoice);
  } catch (error) {
    console.error('Create Invoice Error:', error);
    res.status(500).json({ error: 'Failed to create invoice' });
  }
};

export const updateInvoice = async (req: Request, res: Response) => {
  const { dbClient } = req.globalContext;
  const { id } = req.params;

  const { userId, projectId: userProjectId, role } = req.context;

  const validated = UpdateInvoiceSchema.safeParse(req.body);
  if (!validated.success) {
    res.status(400).json({ errors: validated.error.issues });
    return;
  }
  const input = validated.data;

  // Enforce Staff Project Restriction (Requirement 01.b)
  if (role === 'staff') {
    if (!userProjectId) {
      res
        .status(403)
        .json({ error: 'Staff user must be assigned to a project' });
      return;
    }
    // For update, we might check if the invoice belongs to the staff's project, but RLS handles read.
    // However, changing projectId disallowed? UpdateSchema might allow it?
    // Usually updates to projectId are restricted or rare.
  }

  try {
    const scope = await getScopeCondition(req);

    // Fetch previous state to detect Status Change and get update history
    const existingInvoice = await dbClient
      .select({
        statusId: schema.invoices.statusId,
        invoiceNumber: schema.invoices.invoiceNumber,
        invoiceDate: schema.invoices.invoiceDate,
        totalAmount: schema.invoices.totalAmount,
        projectId: schema.invoices.projectId,
        updateHistory: schema.invoices.updateHistory,
      })
      .from(schema.invoices)
      .where(eq(schema.invoices.id, id))
      .limit(1);

    if (existingInvoice.length === 0) {
      res.status(404).json({ error: 'Invoice not found' });
      return;
    }
    const currentInvoice = existingInvoice[0];
    const previousStatusId = existingInvoice[0].statusId;

    // --- UPDATE HISTORY TRACKING ---
    // Fetch user information for history entry
    const [user] = await dbClient
      .select({
        fullName: schema.users.fullName,
        email: userEmails.email,
      })
      .from(schema.users)
      .leftJoin(userEmails, eq(schema.users.id, userEmails.userId))
      .where(eq(schema.users.id, userId))
      .limit(1);

    // Create new history entry
    const newHistoryEntry = {
      timestamp: new Date().toISOString(),
      userId,
      userName: user?.fullName || 'Unknown User',
      userEmail: user?.email || '', // Added email
      summary: '', // Summary removed per user request
    };

    // Get existing history (parse JSONB array) and prepend new entry, keep only last 5
    let previousHistory: any[] = [];
    if (currentInvoice.updateHistory) {
      if (typeof currentInvoice.updateHistory === 'string') {
        try {
          previousHistory = JSON.parse(currentInvoice.updateHistory);
        } catch (e) {
          console.error('Failed to parse existing update history:', e);
          previousHistory = [];
        }
      } else if (Array.isArray(currentInvoice.updateHistory)) {
        previousHistory = currentInvoice.updateHistory;
      }
    }

    // Ensure previousHistory is an array (handle edge cases)
    if (!Array.isArray(previousHistory)) {
      previousHistory = [];
    }

    const updatedHistory = [newHistoryEntry, ...previousHistory].slice(0, 5);

    // --- VALIDATION: Check Project Assignments ---
    // If projectId is changing, use new one. Else use existing.
    const targetProjectId = input.projectId || currentInvoice.projectId;

    // Validate Bill Category
    if (input.billCategoryId) {
      const allowedCategories = await dbClient
        .select({ id: schema.projectBillCategories.billCategoryId })
        .from(schema.projectBillCategories)
        .where(eq(schema.projectBillCategories.projectId, targetProjectId));

      // Only validate if project has ANY assigned categories (Fallback: if 0, allow all)
      if (allowedCategories.length > 0) {
        const isAllowed = allowedCategories.some(
          (c: any) => c.id === input.billCategoryId,
        );
        if (!isAllowed) {
          res.status(400).json({
            error: 'Selected Bill Category is not assigned to this Project.',
          });
          return;
        }
      }
    }

    // Validate Milestone
    if (input.milestoneId) {
      const allowedMilestones = await dbClient
        .select({ id: schema.projectMilestones.milestoneId })
        .from(schema.projectMilestones)
        .where(eq(schema.projectMilestones.projectId, targetProjectId));

      if (allowedMilestones.length > 0) {
        const isAllowed = allowedMilestones.some(
          (m: any) => m.id === input.milestoneId,
        );
        if (!isAllowed) {
          res.status(400).json({
            error: 'Selected Milestone is not assigned to this Project.',
          });
          return;
        }
      }
    }

    // GST Value Lookup (Validation against Project REMOVED per user request)
    const gstValueUpdate: { gstPercentageValue?: string } = {};
    if (input.gstPercentageId) {
      const [gstRow] = await dbClient
        .select({ value: schema.gstPercentages.value })
        .from(schema.gstPercentages)
        .where(eq(schema.gstPercentages.id, input.gstPercentageId))
        .limit(1);

      if (gstRow) {
        gstValueUpdate.gstPercentageValue = gstRow.value
          ? String(gstRow.value)
          : '0.00';
      }
    }

    // NEW: Check if Status is changing to 'Paid'
    let accountantStatusUpdate: {
      accountantStatus?: 'waiting for approval' | 'Approved' | 'Decline' | null;
    } = {};
    let shouldSendEmail = false;

    if (input.statusId) {
      const [paidStatus] = await dbClient
        .select()
        .from(schema.invoiceStatuses)
        .where(eq(schema.invoiceStatuses.name, 'Paid'))
        .limit(1);

      if (paidStatus) {
        if (paidStatus.id === input.statusId) {
          accountantStatusUpdate = { accountantStatus: 'waiting for approval' };
          // TRIGGER EMAIL if status wasn't already Paid
          if (previousStatusId !== paidStatus.id) {
            shouldSendEmail = true;
          }
        } else {
          // If status is changed to something NOT Paid, reset accountantStatus to null
          accountantStatusUpdate = { accountantStatus: null };
        }
      }
    }

    // NEW: Handle Accountant Explicit Actions (Approve/Decline)
    let accountantTrackingUpdate: {
      accountantActionAt?: Date;
      accountantActionBy?: string;
    } = {};

    // If accountantStatus is being updated to Approved or Decline
    const finalAccountantStatus =
      input.accountantStatus || accountantStatusUpdate.accountantStatus;

    if (
      finalAccountantStatus === 'Approved' ||
      finalAccountantStatus === 'Decline'
    ) {
      accountantTrackingUpdate = {
        accountantActionAt: new Date(),
        accountantActionBy: userId,
      };
    }

    // Extract fields to exclude from update (Type-safe removal)
    const {
      gstPercentageId,
      gstPercentageValue,
      rejectionReason,
      ...updateData
    } = input;
    void gstPercentageId;
    void gstPercentageValue;

    // Handle rejection reason: explicitly pass it to DB if defined,
    // or clear it if status is changing to something other than Decline
    let finalRejectionReason: string | null | undefined = rejectionReason;
    if (
      finalAccountantStatus !== 'Decline' &&
      finalAccountantStatus !== undefined
    ) {
      finalRejectionReason = null; // Clear if approved/waiting
    }

    const [updated] = await dbClient
      .update(schema.invoices)
      .set({
        ...updateData,
        ...accountantStatusUpdate,
        ...accountantTrackingUpdate, // Apply Tracking
        ...gstValueUpdate, // Apply Value Update
        ...(finalRejectionReason !== undefined
          ? { rejectionReason: finalRejectionReason }
          : {}),
        updateHistory: JSON.stringify(updatedHistory) as any, // Apply Update History (stringify for JSONB)
        updatedAt: new Date(),
        // Convert decimals
        basicAmount: input.basicAmount?.toString(),
        gstAmount: input.gstAmount?.toString(),
        totalAmount: input.totalAmount?.toString(),
        passedAmountByClient: input.passedAmountByClient?.toString(),
        retention: input.retention?.toString(),
        gstWithheld: input.gstWithheld?.toString(),
        tds: input.tds?.toString(),
        gstTds: input.gstTds?.toString(),
        bocw: input.bocw?.toString(),
        lowDepthDeduction: input.lowDepthDeduction?.toString(),
        ld: input.ld?.toString(),
        slaPenalty: input.slaPenalty?.toString(),
        penalty: input.penalty?.toString(),
        otherDeduction: input.otherDeduction?.toString(),
        totalDeduction: input.totalDeduction?.toString(),
        netPayable: input.netPayable?.toString(),
        amountPaidByClient: input.amountPaidByClient?.toString(),
        balancePendingAmount: input.balancePendingAmount?.toString(),
      })
      .where(
        scope
          ? and(eq(schema.invoices.id, id), scope)
          : eq(schema.invoices.id, id),
      )
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Invoice not found or access denied' });
      return;
    }

    // --- EMAIL NOTIFICATION LOGIC ---
    if (shouldSendEmail) {
      // Async execution - do not await
      sendPaidInvoiceNotification(dbClient, id, userId).catch((err) =>
        console.error('Async Email Notification Failed:', err),
      );
    }

    if (
      input.accountantStatus === 'Approved' ||
      input.accountantStatus === 'Decline'
    ) {
      sendAccountantActionNotification(
        dbClient,
        id,
        userId,
        input.accountantStatus,
        finalRejectionReason,
      ).catch((err) =>
        console.error('Async Accountant Email Notification Failed:', err),
      );
    }

    // Audit Log
    // Audit Log
    void AuditService.log(req, 'UPDATE', 'INVOICE', id, {
      invoiceNumber: (updated as any).invoiceNumber || 'Unknown',
    });

    // Invalidate Dashboard Cache
    await invalidateKeys(RedisKeys.DASHBOARD + ':*');

    // --- RE-FETCH FULL OBJECT WITH JOINS (Final Fix) ---
    // User reported vanishing status because update only yields table columns.

    const accountantUserUpdate = alias(schema.users, 'accountant_user_update');

    const resultWithJoins = await dbClient
      .select({
        ...getTableColumns(schema.invoices),
        status: schema.invoiceStatuses.name,
        projectName: schema.projects.name,
        createdByName: schema.users.fullName,
        createdByAvatar: schema.users.userPhotoUrl,
        createdByRole: schema.users.role,
        stateName: schema.states.name,
        billCategoryName: schema.billCategories.name,
        milestoneName: schema.milestones.name,
        gstPercentageId: schema.gstPercentages.id,

        accountantStatus: schema.invoices.accountantStatus,
        accStatus: schema.invoices.accountantStatus, // Explicit Alias
        accountantActionByName: accountantUserUpdate.fullName,
        accountantActionByAvatar: accountantUserUpdate.userPhotoUrl,
      })
      .from(schema.invoices)
      .leftJoin(
        schema.invoiceStatuses,
        eq(schema.invoices.statusId, schema.invoiceStatuses.id),
      )
      .leftJoin(
        schema.projects,
        eq(schema.invoices.projectId, schema.projects.id),
      )
      .leftJoin(schema.users, eq(schema.invoices.createdById, schema.users.id))
      .leftJoin(schema.states, eq(schema.invoices.stateId, schema.states.id))
      .leftJoin(
        schema.billCategories,
        eq(schema.invoices.billCategoryId, schema.billCategories.id),
      )
      .leftJoin(
        schema.milestones,
        eq(schema.invoices.milestoneId, schema.milestones.id),
      )
      .leftJoin(
        schema.gstPercentages,
        eq(schema.invoices.gstPercentageValue, schema.gstPercentages.value),
      )
      .leftJoin(
        accountantUserUpdate,
        eq(schema.invoices.accountantActionBy, accountantUserUpdate.id),
      )
      .where(eq(schema.invoices.id, id))
      .limit(1);

    if (resultWithJoins.length > 0) {
      res.json(resultWithJoins[0]);
    } else {
      res.json(updated); // Fallback to the basic updated object if re-fetch fails
    }
  } catch (error) {
    console.error('Update Error:', error);
    res.status(500).json({ error: 'Failed to update invoice' });
  }
};

export const deleteInvoice = async (req: Request, res: Response) => {
  const { dbClient } = req.globalContext;
  const { id } = req.params;

  try {
    const scope = await getScopeCondition(req);

    // Check if Accountant (Prevent deletion generally, or apply RLS)
    if (req.context.role === 'accountant') {
      // Typically accountants can't delete, or check Paid status logic.
      // Assuming standard RLS for now:
      if (!scope) {
        res.status(403).json({ error: 'Access denied' });
        return;
      }
    }

    const [deleted] = await dbClient
      .delete(schema.invoices)
      .where(
        scope
          ? and(eq(schema.invoices.id, id), scope)
          : eq(schema.invoices.id, id),
      )
      .returning({
        id: schema.invoices.id,
        invoiceNumber: schema.invoices.invoiceNumber,
      });

    if (!deleted) {
      res.status(404).json({ error: 'Invoice not found' });
      return;
    }

    // Audit Log
    void AuditService.log(req, 'DELETE', 'INVOICE', id, {
      invoiceNumber: deleted.invoiceNumber,
    });

    // Invalidate Dashboard Cache
    await invalidateKeys(RedisKeys.DASHBOARD + ':*');

    res.json({ message: 'Deleted successfully' });
  } catch (error) {
    console.error('Delete Error:', error);
    res.status(500).json({ error: 'Failed to delete invoice' });
  }
};

// --- NEW: Bulk Import Handler ---
export const bulkImportInvoices = async (req: Request, res: Response) => {
  const { dbClient } = req.globalContext;
  const { userId } = req.context;
  const rawData = req.body; // Expecting Array

  if (!Array.isArray(rawData) || rawData.length === 0) {
    res
      .status(400)
      .json({ error: 'Input must be a non-empty array of invoices' });
    return;
  }

  // 1. Fetch Lookup Maps (Name -> ID) AND Relation Maps
  // We fetch all needed master data to resolve names from Excel
  const [
    projects,
    states,
    categories,
    milestones,
    statuses,
    pStates,
    pCats,
    pMiles,
  ] = await Promise.all([
    dbClient.select().from(schema.projects),
    dbClient.select().from(schema.states),
    dbClient.select().from(schema.billCategories),
    dbClient.select().from(schema.milestones),
    dbClient.select().from(schema.invoiceStatuses),
    // dbClient.select().from(schema.gstPercentages), // UNUSED
    // Relations:
    dbClient.select().from(schema.projectStates),
    dbClient.select().from(schema.projectBillCategories),
    dbClient.select().from(schema.projectMilestones),
  ]);

  const projectMap = new Map(projects.map((p) => [p.name.toLowerCase(), p.id]));
  const stateMap = new Map(states.map((s) => [s.name.toLowerCase(), s.id]));
  const categoryMap = new Map(
    categories.map((c) => [c.name.toLowerCase(), c.id]),
  );
  const milestoneMap = new Map(
    milestones.map((m) => [m.name.toLowerCase(), m.id]),
  );
  const statusMap = new Map(statuses.map((s) => [s.name.toLowerCase(), s.id]));
  // GST is matched by value (float), caution with float comparison
  // We'll stringify for safer map keys: "18.00" -> ID - UNUSED but kept for reference if needed? No, removing as per lint.

  // Build Relation Maps: ProjectID -> Set<RelatedID>
  const projectStateMap = new Map<string, Set<string>>();
  pStates.forEach((r: any) => {
    if (!projectStateMap.has(r.projectId))
      projectStateMap.set(r.projectId, new Set());
    projectStateMap.get(r.projectId)!.add(r.stateId);
  });

  const projectCategoryMap = new Map<string, Set<string>>();
  pCats.forEach((r: any) => {
    if (!projectCategoryMap.has(r.projectId))
      projectCategoryMap.set(r.projectId, new Set());
    projectCategoryMap.get(r.projectId)!.add(r.billCategoryId);
  });

  const projectMilestoneMap = new Map<string, Set<string>>();
  pMiles.forEach((r: any) => {
    if (!projectMilestoneMap.has(r.projectId))
      projectMilestoneMap.set(r.projectId, new Set());
    projectMilestoneMap.get(r.projectId)!.add(r.milestoneId);
  });

  const paidStatus = statuses.find((s) => s.name === 'Paid');
  const paidStatusId = paidStatus ? paidStatus.id : null;

  const results = {
    total: rawData.length,
    success: 0,
    failed: 0,
    errors: [] as any[],
  };

  let paidCount = 0;

  // 2. Process Rows
  for (let i = 0; i < rawData.length; i++) {
    const row = rawData[i];
    const rowNum = i + 1;

    // A. Validate Structure
    const validated = ExcelInvoiceSchema.safeParse(row);
    if (!validated.success) {
      results.failed++;
      results.errors.push({
        row: rowNum,
        error: 'Validation Failed',
        details: validated.error.issues,
      });
      continue;
    }
    const data = validated.data;

    // B. Resolve References
    const projId = projectMap.get(data.Project.toLowerCase());
    if (!projId) {
      results.failed++;
      results.errors.push({
        row: rowNum,
        error: `Project not found: ${data.Project}`,
      });
      continue;
    }

    const stateId = stateMap.get(data.State.toLowerCase());
    if (!stateId) {
      results.failed++;
      results.errors.push({
        row: rowNum,
        error: `State not found: ${data.State}`,
      });
      continue;
    }

    // Validate Project Relation: State
    const allowedStates = projectStateMap.get(projId);
    if (
      allowedStates &&
      allowedStates.size > 0 &&
      !allowedStates.has(stateId)
    ) {
      results.failed++;
      results.errors.push({
        row: rowNum,
        error: `State '${data.State}' is not assigned to Project '${data.Project}'`,
      });
      continue;
    }

    const statusId = statusMap.get(
      (data.Status || 'Under Process').toLowerCase(),
    );
    if (!statusId) {
      results.failed++;
      results.errors.push({
        row: rowNum,
        error: `Status not found: ${data.Status}`,
      });
      continue;
    }

    const catId = categoryMap.get((data['Bill Category'] || '').toLowerCase());
    if (!catId) {
      results.failed++;
      results.errors.push({
        row: rowNum,
        error: `Bill Category not found: ${data['Bill Category']}`,
      });
      continue;
    }

    // Validate Project Relation: Bill Category
    const allowedCats = projectCategoryMap.get(projId);
    if (allowedCats && allowedCats.size > 0 && !allowedCats.has(catId)) {
      results.failed++;
      results.errors.push({
        row: rowNum,
        error: `Bill Category '${data['Bill Category']}' is not assigned to Project '${data.Project}'`,
      });
      continue;
    }

    let mileId = milestoneMap.get((data.Milestone || '').toLowerCase());

    // Smart Matching for Percentages (0.9 -> 90%, 1 -> 100%, 90 -> 90%)
    if (!mileId && data.Milestone) {
      const mileStr = String(data.Milestone).trim();
      const asNum = parseFloat(mileStr);

      if (!isNaN(asNum)) {
        // Case 1: Decimal (0.9 -> 90%)
        if (asNum <= 1) {
          const p1 = `${asNum * 100}%`;
          mileId = milestoneMap.get(p1);
        }
        // Case 2: Integer (90 -> 90%)
        if (!mileId) {
          const p2 = `${asNum}%`;
          mileId = milestoneMap.get(p2);
        }
      }
    }

    if (!mileId) {
      results.failed++;
      results.errors.push({
        row: rowNum,
        error: `Milestone not found: ${data.Milestone}`,
      });
      continue;
    }

    // Validate Project Relation: Milestone
    const allowedMiles = projectMilestoneMap.get(projId);
    if (allowedMiles && allowedMiles.size > 0 && !allowedMiles.has(mileId)) {
      results.failed++;
      results.errors.push({
        row: rowNum,
        error: `Milestone '${data.Milestone}' is not assigned to Project '${data.Project}'`,
      });
      continue;
    }

    // Resolve GST Value & Validate against Project
    let finalGstValue = '0.00';
    if (data['GST Percentage'] !== undefined) {
      const gstVal = Number(data['GST Percentage']);

      if (!isNaN(gstVal)) {
        // Normalize: 0.18 -> 18.00, 18 -> 18.00
        let normalizedVal = gstVal;
        if (gstVal <= 1 && gstVal > 0) normalizedVal = gstVal * 100;
        const lookupKey = normalizedVal.toFixed(2);

        // ALLOW any GST Value (Validation against Project REMOVED per user request)
        finalGstValue = lookupKey;
      }
    }

    // C. Insert
    try {
      await dbClient.insert(schema.invoices).values({
        createdById: userId,
        projectId: projId,
        stateId: stateId,
        statusId: statusId,
        billCategoryId: catId,
        milestoneId: mileId,
        gstPercentageValue: finalGstValue,
        // gstPercentageId: gstId, // REMOVED

        invoiceNumber: data['Invoice Number'],
        invoiceDate: data['Invoice Date'].toISOString(),
        submissionDate: data['Submission Date']?.toISOString(),
        paymentDate: data['Payment Date']?.toISOString(),

        // Mapped Amounts
        basicAmount: data['Invoice Basic Amount'].toString(),
        gstAmount: data['Invoice GST Amount'].toString(),
        totalAmount: data['Total Amount'].toString(),
        passedAmountByClient: data['Passed Amount by Client']?.toString(),
        retention: data.Retention?.toString(),
        gstWithheld: data['GST Withheld']?.toString(),
        tds: data.TDS?.toString(),
        gstTds: data['GST TDS']?.toString(),
        bocw: data.BOCW?.toString(),
        lowDepthDeduction: data['Low Depth Deduction']?.toString(),
        ld: data.LD?.toString(),
        slaPenalty: data['SLA Penalty']?.toString(),
        penalty: data.Penalty?.toString(),
        otherDeduction: data['Other Deduction']?.toString(),
        totalDeduction: data['Total Deduction']?.toString(),
        netPayable: data['Net Payable']?.toString(),
        amountPaidByClient: data['Amount Paid by Client']?.toString(),
        balancePendingAmount: data.Balance?.toString(),

        remarks: data.Remarks,
        // Bulk import placeholders for required files (Frontend handles file mapping differently or user uploads later)
        // For now, we assume bulk import might skip file upload or use a default placeholder
        invoiceCopyUrl: null,
        proofOfSubmissionUrl: null,
        accountantStatus: (data['Accountant Status'] ||
          (data.Status?.toLowerCase() === 'paid'
            ? 'waiting for approval'
            : null)) as any,
      });
      results.success++;

      if (paidStatusId && statusId === paidStatusId) {
        paidCount++;
      }
    } catch (err: any) {
      results.failed++;
      results.errors.push({
        row: rowNum,
        error: 'Database Error',
        details: err.message,
      });
    }
  }

  if (paidCount > 0) {
    // Check if notification should be skipped (for chunked imports)
    const skipNotification = req.query.skipNotification === 'true';

    if (!skipNotification) {
      try {
        // Fetch Action User
        const [actionUser] = await dbClient
          .select({
            name: schema.users.fullName,
            email: schema.userEmails.email,
          })
          .from(schema.users)
          .leftJoin(
            schema.userEmails,
            and(
              eq(schema.users.id, schema.userEmails.userId),
              eq(schema.userEmails.isPrimary, true),
            ),
          )
          .where(eq(schema.users.id, userId))
          .limit(1);

        // Fetch Active Accountants
        const accountants = await dbClient
          .select({
            name: schema.users.fullName,
            email: schema.userEmails.email,
          })
          .from(schema.users)
          .leftJoin(
            schema.userEmails,
            and(
              eq(schema.users.id, schema.userEmails.userId),
              eq(schema.userEmails.isPrimary, true),
            ),
          )
          .where(
            and(
              eq(schema.users.role, 'accountant'),
              eq(schema.users.status, 'active'),
            ),
          );

        for (const accountant of accountants) {
          if (accountant.email) {
            await sendEmail(
              accountant.email,
              `Bulk Import Report: ${paidCount} Paid Invoices`,
              'bulkImportReport',
              {
                recipientName: accountant.name,
                actionByUserName: actionUser?.name || 'Unknown User',
                actionByUserEmail: actionUser?.email || 'N/A',
                totalPaidInvoices: paidCount,
                actionDate: new Date().toLocaleString(),
              },
            );
          }
        }
      } catch (emailErr) {
        console.error('Failed to send bulk import email report:', emailErr);
      }
    }
  }

  // Return paidCount so frontend can accumulate it
  if (results.success > 0) {
    void AuditService.log(req, 'BULK_IMPORT', 'INVOICE', null, {
      successCount: results.success,
      failedCount: results.failed,
      errors: results.errors.length,
    });

    // Invalidate Dashboard Cache
    await invalidateKeys(RedisKeys.DASHBOARD + ':*');
  }

  res.json({ ...results, paidCount });
};

export const sendBulkImportNotification = async (
  req: Request,
  res: Response,
) => {
  const { dbClient } = req.globalContext;
  const { userId } = req.context;
  const { paidCount, status } = req.body; // Added status

  if (typeof paidCount !== 'number' || paidCount <= 0) {
    res.status(400).json({ error: 'Invalid paidCount' });
    return;
  }

  const subjectPrefix =
    status === 'Cancelled' ? 'Cancelled Import Report' : 'Bulk Import Report';

  try {
    // Fetch Action User
    const [actionUser] = await dbClient
      .select({ name: schema.users.fullName, email: schema.userEmails.email })
      .from(schema.users)
      .leftJoin(
        schema.userEmails,
        and(
          eq(schema.users.id, schema.userEmails.userId),
          eq(schema.userEmails.isPrimary, true),
        ),
      )
      .where(eq(schema.users.id, userId))
      .limit(1);

    // Fetch Active Accountants
    const accountants = await dbClient
      .select({ name: schema.users.fullName, email: schema.userEmails.email })
      .from(schema.users)
      .leftJoin(
        schema.userEmails,
        and(
          eq(schema.users.id, schema.userEmails.userId),
          eq(schema.userEmails.isPrimary, true),
        ),
      )
      .where(
        and(
          eq(schema.users.role, 'accountant'),
          eq(schema.users.status, 'active'),
        ),
      );

    for (const accountant of accountants) {
      if (accountant.email) {
        await sendEmail(
          accountant.email,
          `${subjectPrefix}: ${paidCount} Paid Invoices`,
          'bulkImportReport',
          {
            recipientName: accountant.name,
            actionByUserName: actionUser?.name || 'Unknown User',
            actionByUserEmail: actionUser?.email || 'N/A',
            totalPaidInvoices: paidCount,
            actionDate: new Date().toLocaleString(),
          },
        );
      }
    }

    res.json({ message: 'Notification sent successfully' });
  } catch (error) {
    console.error('Manual Notification Error:', error);
    res.status(500).json({ error: 'Failed to send notification' });
  }
};

export const bulkDeleteInvoices = async (req: Request, res: Response) => {
  const { dbClient } = req.globalContext;
  const { ids } = req.body;

  if (!Array.isArray(ids) || ids.length === 0) {
    res.status(400).json({ error: 'IDs must be a non-empty array' });
    return;
  }

  try {
    const scope = await getScopeCondition(req);

    // Accountant Logic: Check if allowed (same as single delete)
    if (req.context.role === 'accountant') {
      if (!scope) {
        res.status(403).json({ error: 'Access denied' });
        return;
      }
    }

    // Use Common Table Expression or IN clause
    // Drizzle doesn't support 'inArray' cleanly with delete in all versions without helper
    // But we can use sql operator or simple delete with where using 'inArray'
    // import { inArray } from 'drizzle-orm' needed?
    // Let's use loop for safety if inArray is tricky with RLS scope combined
    // OR better: use transaction

    await dbClient.transaction(async (tx) => {
      // 1. Delete dependent history first (Explicitly, just in case cascade is flaky or if we want to be sure)
      // await tx.delete(schema.invoiceStatusHistory).where(inArray(schema.invoiceStatusHistory.invoiceId, ids));

      // 2. Delete Invoices with Scope
      // We assume ids are safe UUIDs (Zod validation would be better but simple array check done above)
      let condition = inArray(schema.invoices.id, ids);
      if (scope) {
        condition = and(condition, scope)!;
      }

      await tx.delete(schema.invoices).where(condition);
    });

    // Audit Log
    void AuditService.log(req, 'BULK_DELETE', 'INVOICE', null, {
      count: ids.length,
      ids: ids,
    });

    // Invalidate Dashboard Cache
    await invalidateKeys(RedisKeys.DASHBOARD + ':*');

    res.json({ message: 'Deleted successfully' });
  } catch (error) {
    console.error('Bulk Delete Error:', error);
    res.status(500).json({ error: 'Failed to delete invoices' });
  }
};

export const getStaffDashboardStats = async (req: Request, res: Response) => {
  const { dbClient } = req.globalContext;
  const { userId, projectId, role } = req.context;

  if (role !== 'staff') {
    res.status(403).json({ error: 'Access denied. Staff only.' });
    return;
  }

  try {
    // 1. Base Condition: Staff's own invoices
    let condition = eq(schema.invoices.createdById, userId);
    if (projectId) {
      condition = and(condition, eq(schema.invoices.projectId, projectId))!;
    }

    // 2. Fetch Aggregates from DB
    const kpiQuery = await dbClient
      .select({
        statusName: schema.invoiceStatuses.name,
        accountantStatus: schema.invoices.accountantStatus, // Added accountantStatus
        count: sql<number>`cast(count(${schema.invoices.id}) as int)`,
        totalAmount: sql<number>`sum(${schema.invoices.totalAmount})`,
      })
      .from(schema.invoices)
      .leftJoin(
        schema.invoiceStatuses,
        eq(schema.invoices.statusId, schema.invoiceStatuses.id),
      )
      .where(condition)
      .groupBy(schema.invoiceStatuses.name, schema.invoices.accountantStatus); // Group by both

    const kpiStats = {
      totalInvoices: 0,
      underProcess: 0,
      paid: 0,
      creditNotIssued: 0,
      cancelled: 0,
      totalAmount: 0, // Overall total
    };

    kpiQuery.forEach((row) => {
      const count = Number(row.count);
      const amount = Number(row.totalAmount || 0);

      kpiStats.totalInvoices += count;
      kpiStats.totalAmount += amount;

      if (row.statusName === 'Paid') {
        if (row.accountantStatus === 'Decline') {
          kpiStats.cancelled += count; // Treat Paid + Decline as Cancelled/Rejected
        } else {
          kpiStats.paid += count;
        }
      } else if (
        ['Under Process', 'Draft', 'Pending'].includes(row.statusName || '')
      )
        kpiStats.underProcess += count;
      else if (row.statusName === 'Credit Note Issued')
        kpiStats.creditNotIssued = count;
      else if (
        ['Cancelled', 'Rejected', 'Decline'].includes(row.statusName || '')
      )
        kpiStats.cancelled += count;
    });

    // 3. This Month Amount (Paid/Created)
    const now = new Date();
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1)
      .toISOString()
      .split('T')[0];
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0)
      .toISOString()
      .split('T')[0];

    const thisMonthStats = await dbClient
      .select({
        total: sql<number>`sum(${schema.invoices.totalAmount})`,
      })
      .from(schema.invoices)
      .where(
        and(
          condition,
          gte(schema.invoices.invoiceDate, firstDay),
          lte(schema.invoices.invoiceDate, lastDay),
        ),
      );

    const thisMonthAmount = Number(thisMonthStats[0]?.total || 0);

    // 4. Budget
    // Mocking Project Budget as 1Cr if not available or until schema updated
    const projectBudget = 10000000;
    let consumedBudget = 0;

    if (projectId) {
      // Consumed = Sum of NetPayable of Invoices
      const consumedRes = await dbClient
        .select({ val: sql<number>`sum(${schema.invoices.netPayable})` })
        .from(schema.invoices)
        .where(condition);
      consumedBudget = Number(consumedRes[0]?.val || 0);
    }

    // 5. Recent Invoices (Limit 5)
    const recentInvoices = await dbClient.query.invoices.findMany({
      where: condition,
      orderBy: [desc(schema.invoices.createdAt)],
      limit: 5,
      with: {
        project: true,
        status: true, // Needed for status name
      },
    });

    // 6. Monthly Trends (Last 6 months)
    const sixMonthsAgoDate = new Date();
    sixMonthsAgoDate.setMonth(sixMonthsAgoDate.getMonth() - 5);
    sixMonthsAgoDate.setDate(1);
    sixMonthsAgoDate.setHours(0, 0, 0, 0);

    const trendQuery = await dbClient
      .select({
        createdAt: schema.invoices.createdAt,
        submissionDate: schema.invoices.submissionDate,
        accountantActionAt: schema.invoices.accountantActionAt,
        status: schema.invoiceStatuses.name,
        accountantStatus: schema.invoices.accountantStatus,
      })
      .from(schema.invoices)
      .leftJoin(
        schema.invoiceStatuses,
        eq(schema.invoices.statusId, schema.invoiceStatuses.id),
      )
      .where(condition); // Remove strict date filter to capture all relevant events, filter in JS

    const trendsMap: Record<
      string,
      { approved: number; declined: number; waiting: number; sortDate: number }
    > = {};
    const monthNames = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ];

    // Initialize map for last 6 months
    for (let i = 0; i < 6; i++) {
      const d = new Date();
      d.setMonth(d.getMonth() - (5 - i));
      d.setDate(1);
      const mon = monthNames[d.getMonth()];
      trendsMap[mon] = {
        approved: 0,
        declined: 0,
        waiting: 0,
        sortDate: d.getTime(),
      };
    }

    trendQuery.forEach((row) => {
      // Only consider invoices that are in the "Paid" workflow (Status='Paid' or has accountant interaction)
      if (row.status === 'Paid' || row.accountantStatus) {
        // Bucket by Submission Date (Cohort Analysis) - When did it enter the flow?
        // Fallback to createdAt if submissionDate missing
        const dateStr = row.submissionDate || row.createdAt;
        if (dateStr) {
          const date = new Date(dateStr);
          if (date >= sixMonthsAgoDate) {
            const mon = monthNames[date.getMonth()];
            if (trendsMap[mon]) {
              if (row.accountantStatus === 'Approved') {
                trendsMap[mon].approved++;
              } else if (row.accountantStatus === 'Decline') {
                trendsMap[mon].declined++;
              } else {
                // 'waiting for approval' or null (if status is Paid but no accountantStatus set yet)
                trendsMap[mon].waiting++;
              }
            }
          }
        }
      }
    });

    const monthlyTrendData = Object.entries(trendsMap)
      .sort(([, a], [, b]) => a.sortDate - b.sortDate)
      .map(([k, v]) => ({
        month: k,
        approved: v.approved,
        declined: v.declined,
        waiting: v.waiting,
      }));

    // 7. Weekly Activity
    const oneWeekAgo = new Date();
    oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);

    const weeklyQuery = await dbClient
      .select({
        date: schema.invoices.createdAt,
      })
      .from(schema.invoices)
      .where(and(condition, gte(schema.invoices.createdAt, oneWeekAgo)));

    const daysMap: Record<string, number> = {
      Sun: 0,
      Mon: 0,
      Tue: 0,
      Wed: 0,
      Thu: 0,
      Fri: 0,
      Sat: 0,
    };
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    weeklyQuery.forEach((r) => {
      if (!r.date) return;
      const day = dayNames[new Date(r.date).getDay()];
      if (daysMap[day] !== undefined) daysMap[day]++;
    });

    const weeklyActivityData = Object.entries(daysMap).map(([k, v]) => ({
      day: k,
      invoices: v,
    }));

    // 8. Category Breakdown
    const catQuery = await dbClient
      .select({
        catName: schema.billCategories.name,
        total: sql<number>`sum(${schema.invoices.totalAmount})`,
      })
      .from(schema.invoices)
      .leftJoin(
        schema.billCategories,
        eq(schema.invoices.billCategoryId, schema.billCategories.id),
      )
      .where(condition)
      .groupBy(schema.billCategories.name);

    const categoryBreakdown = catQuery.map((r) => ({
      category: r.catName || 'Uncategorized',
      amount: Number(r.total),
    }));

    // 9. Donut Chart Status Analysis
    const statusQuery = await dbClient
      .select({
        name: schema.invoiceStatuses.name,
        value: sql<number>`COALESCE(SUM(${schema.invoices.basicAmount} + ${schema.invoices.gstAmount}), 0)`,
      })
      .from(schema.invoices)
      .leftJoin(
        schema.invoiceStatuses,
        eq(schema.invoices.statusId, schema.invoiceStatuses.id),
      )
      .where(condition)
      .groupBy(schema.invoiceStatuses.name);

    const byStatus = statusQuery.map((s) => ({
      name: s.name || 'Unknown',
      value: Number(s.value),
    }));

    res.json({
      stats: {
        ...kpiStats,
        projectBudget,
        consumedBudget,
        thisMonthAmount,
      },
      recentInvoices: recentInvoices.map((inv) => ({
        ...inv,
        status:
          typeof inv.status === 'object' && inv.status
            ? inv.status.name
            : inv.status,
        project:
          typeof inv.project === 'object' && inv.project
            ? inv.project.name
            : inv.project,
      })),
      monthlyTrendData,
      weeklyActivityData,
      categoryBreakdown,
      byStatus,
    });
  } catch (error) {
    console.error('Dashboard Stats Error:', error);
    res.status(500).json({ error: 'Failed to fetch dashboard statistics' });
  }
};
