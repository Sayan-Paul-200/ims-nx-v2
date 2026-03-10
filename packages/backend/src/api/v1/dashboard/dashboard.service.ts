import { schema, DrizzleClient } from '@invoice-management-system/db';
import { and, eq, desc, sql, gte, lte } from 'drizzle-orm';

const { invoices, states, invoiceStatuses, projects, billCategories } = schema;

export interface DashboardFilter {
  startDate?: string;
  endDate?: string;
  projectId?: string;
  stateId?: string;
  statusId?: string;
  billCategoryId?: string;
}

export interface DashboardContext {
  dbClient: DrizzleClient;
}

// import { getOrSet, RedisKeys } from '../../../utils/redis';

// Helper to generate stable cache keys
// const getCacheKey = (prefix: string, filters: DashboardFilter) => {
//     const sorted = Object.keys(filters).sort().reduce((acc, key) => {
//         const val = filters[key as keyof DashboardFilter];
//         if (val !== undefined && val !== null) {
//             acc[key] = val;
//         }
//         return acc;
//     // eslint-disable-next-line @typescript-eslint/no-explicit-any
//     }, {} as any);
//     return `${RedisKeys.DASHBOARD}:${prefix}:${JSON.stringify(sorted)}`;
// };

export const DashboardService = {
  /**
   * Helper to build WHERE clause based on filters
   */
  buildWhereClause(filters: DashboardFilter) {
    const conditions = [];

    if (filters.startDate) {
      conditions.push(gte(invoices.invoiceDate, filters.startDate));
    }
    if (filters.endDate) {
      conditions.push(lte(invoices.invoiceDate, filters.endDate));
    }
    if (filters.projectId) {
      conditions.push(eq(invoices.projectId, filters.projectId));
    }
    if (filters.stateId) {
      conditions.push(eq(invoices.stateId, filters.stateId));
    }
    if (filters.statusId) {
      conditions.push(eq(invoices.statusId, filters.statusId));
    }
    if (filters.billCategoryId) {
      conditions.push(eq(invoices.billCategoryId, filters.billCategoryId));
    }

    return conditions.length > 0 ? and(...conditions) : undefined;
  },

  /**
   * Get Aggregated Stats for KPIs and Deductions
   */
  async getStats(context: DashboardContext, filters: DashboardFilter) {
    // return getOrSet(getCacheKey('stats', filters), async () => {
    const where = this.buildWhereClause(filters);
    const dbClient = context.dbClient;

    const result = await dbClient
      .select({
        // KPI Totals
        invoiceBasicAmount: sql<number>`COALESCE(SUM(${invoices.basicAmount}), 0)`,
        invoiceGstAmount: sql<number>`COALESCE(SUM(${invoices.gstAmount}), 0)`,
        // totalAmount: sql<number>`COALESCE(SUM(${invoices.totalAmount}), 0)`,
        totalAmount: sql<number>`COALESCE(SUM(${invoices.basicAmount} + ${invoices.gstAmount}), 0)`,
        amountPaidByClient: sql<number>`COALESCE(SUM(${invoices.amountPaidByClient}), 0)`,
        // balancePendingAmount: sql<number>`COALESCE(SUM(${invoices.balancePendingAmount}), 0)`,
        // netPayable: sql<number>`COALESCE(SUM(${invoices.netPayable}), 0)`,
        balancePendingAmount: sql<number>`COALESCE(SUM((${invoices.basicAmount} + ${invoices.gstAmount}) - ${invoices.totalDeduction} - ${invoices.amountPaidByClient}), 0)`,
        netPayable: sql<number>`COALESCE(SUM((${invoices.basicAmount} + ${invoices.gstAmount}) - ${invoices.totalDeduction}), 0)`,

        // Deduction Totals
        tds: sql<number>`COALESCE(SUM(${invoices.tds}), 0)`,
        bocw: sql<number>`COALESCE(SUM(${invoices.bocw}), 0)`,
        retention: sql<number>`COALESCE(SUM(${invoices.retention}), 0)`,
        gstWithheld: sql<number>`COALESCE(SUM(${invoices.gstWithheld}), 0)`,
        gstTds: sql<number>`COALESCE(SUM(${invoices.gstTds}), 0)`,
        lowDepthDeduction: sql<number>`COALESCE(SUM(${invoices.lowDepthDeduction}), 0)`,
        ld: sql<number>`COALESCE(SUM(${invoices.ld}), 0)`,
        slaPenalty: sql<number>`COALESCE(SUM(${invoices.slaPenalty}), 0)`,
        penalty: sql<number>`COALESCE(SUM(${invoices.penalty}), 0)`,
        otherDeduction: sql<number>`COALESCE(SUM(${invoices.otherDeduction}), 0)`,
        totalDeduction: sql<number>`COALESCE(SUM(${invoices.totalDeduction}), 0)`,
      })
      .from(invoices)
      .where(where);

    const stats = result[0] as any;

    return {
      kpi: {
        invoiceBasicAmount: Number(stats.invoiceBasicAmount),
        invoiceGstAmount: Number(stats.invoiceGstAmount),
        totalAmount: Number(stats.totalAmount),
        amountPaidByClient: Number(stats.amountPaidByClient),
        balancePendingAmount: Number(stats.balancePendingAmount),
        netPayable: Number(stats.netPayable),
      },
      deductions: {
        tds: Number(stats.tds),
        bocw: Number(stats.bocw),
        retention: Number(stats.retention),
        gstWithheld: Number(stats.gstWithheld),
        gstTds: Number(stats.gstTds),
        lowDepthDeduction: Number(stats.lowDepthDeduction),
        ld: Number(stats.ld),
        slaPenalty: Number(stats.slaPenalty),
        penalty: Number(stats.penalty),
        otherDeduction: Number(stats.otherDeduction),
        totalDeduction: Number(stats.totalDeduction),
      },
    };
    // }, 600); // 10 minutes
  },

  /**
   * Get Chart Data (Grouped by State and Status)
   */
  async getChartData(context: DashboardContext, filters: DashboardFilter) {
    // return getOrSet(getCacheKey('charts', filters), async () => {
    const where = this.buildWhereClause(filters);
    const dbClient = context.dbClient;

    // 1. Group by State
    const byState = await dbClient
      .select({
        name: states.name,
        value: sql<number>`COALESCE(SUM(${invoices.basicAmount} + ${invoices.gstAmount}), 0)`,
      })
      .from(invoices)
      .leftJoin(states, eq(invoices.stateId, states.id))
      .where(where)
      .groupBy(states.name);

    // 2. Group by Status
    const byStatus = await dbClient
      .select({
        name: invoiceStatuses.name,
        value: sql<number>`COALESCE(SUM(${invoices.basicAmount} + ${invoices.gstAmount}), 0)`,
      })
      .from(invoices)
      .leftJoin(invoiceStatuses, eq(invoices.statusId, invoiceStatuses.id))
      .where(where)
      .groupBy(invoiceStatuses.name);

    // 3. Ageing Analysis (Invoice Date & Submission Date)
    // STRICT FILTER: Only "Under Process" invoices should appear in Ageing
    const ageingWhere = where
      ? and(where, eq(invoiceStatuses.name, 'Under Process'))
      : eq(invoiceStatuses.name, 'Under Process');

    const ageingQuery = await dbClient
      .select({
        invoiceDate: invoices.invoiceDate,
        submissionDate: invoices.submissionDate,
      })
      .from(invoices)
      .leftJoin(invoiceStatuses, eq(invoices.statusId, invoiceStatuses.id))
      .where(ageingWhere);

    const now = new Date();
    const buckets = [
      { label: '1 week', max: 7, countInv: 0, countSub: 0 },
      { label: '15 days', max: 15, countInv: 0, countSub: 0 },
      { label: '1 month', max: 30, countInv: 0, countSub: 0 },
      { label: '3 months', max: 90, countInv: 0, countSub: 0 },
      { label: '6 months', max: 180, countInv: 0, countSub: 0 },
    ];

    const getDaysDiff = (dateStr: string | null) => {
      if (!dateStr) return null;
      const d = new Date(dateStr);
      const diffTime = Math.abs(now.getTime() - d.getTime());
      return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    };

    const updateBuckets = (age: number, field: 'countInv' | 'countSub') => {
      for (const bucket of buckets) {
        if (age > bucket.max) {
          bucket[field]++;
        }
      }
    };

    ageingQuery.forEach((row) => {
      const ageInv = getDaysDiff(row.invoiceDate);
      const ageSub = getDaysDiff(row.submissionDate);

      if (ageInv !== null) updateBuckets(ageInv, 'countInv');
      // console.log('debug sub', row.submissionDate, ageSub);
      if (ageSub !== null) updateBuckets(ageSub, 'countSub');
    });

    const ageingData = buckets.map((b) => ({
      range: b.label,
      invoiceDate: b.countInv,
      submissionDate: b.countSub,
    }));

    return {
      byState: byState.map((item) => ({ ...item, value: Number(item.value) })),
      byStatus: byStatus.map((item) => ({
        ...item,
        value: Number(item.value),
      })),
      ageing: ageingData,
    };
    // }, 600); // 10 minutes
  },

  /**
   * Get Recent Invoices (Limit 10)
   */
  async getRecentInvoices(
    context: DashboardContext,
    filters: DashboardFilter,
    limit = 10,
  ) {
    // Not caching recent invoices for now as it's a simple query and limit 10
    const where = this.buildWhereClause(filters);
    const dbClient = context.dbClient;

    const results = await dbClient.query.invoices.findMany({
      where: where,
      orderBy: [desc(invoices.invoiceDate)],
      limit: limit,
      with: {
        project: true,
        state: true,
        status: true,
        billCategory: true,
      },
    });

    return results.map((inv) => ({
      ...inv,
      project: inv.project?.name,
      state: inv.state?.name,
      status: inv.status?.name,
      billCategory: inv.billCategory?.name,
    }));
  },

  /**
   * Get Detailed Report Stats (Project & Category Breakdown)
   */
  async getReportStats(context: DashboardContext, filters: DashboardFilter) {
    // return getOrSet(getCacheKey('reports', filters), async () => {
    const where = this.buildWhereClause(filters);
    const dbClient = context.dbClient;

    // 1. Project Analysis
    const byProject = await dbClient
      .select({
        name: projects.name,
        totalValue: sql<number>`COALESCE(SUM(${invoices.totalAmount}), 0)`,
        paidValue: sql<number>`COALESCE(SUM(${invoices.amountPaidByClient}), 0)`,
        pendingValue: sql<number>`COALESCE(SUM(${invoices.balancePendingAmount}), 0)`,
      })
      .from(invoices)
      .leftJoin(projects, eq(invoices.projectId, projects.id))
      .where(where)
      .groupBy(projects.name);

    // 2. Bill Category Analysis
    const byCategory = await dbClient
      .select({
        name: billCategories.name,
        value: sql<number>`COALESCE(SUM(${invoices.totalAmount}), 0)`,
      })
      .from(invoices)
      .leftJoin(billCategories, eq(invoices.billCategoryId, billCategories.id))
      .where(where)
      .groupBy(billCategories.name);

    // 3. State Analysis
    const byState = await dbClient
      .select({
        name: states.name,
        totalValue: sql<number>`COALESCE(SUM(${invoices.totalAmount}), 0)`,
        paidValue: sql<number>`COALESCE(SUM(${invoices.amountPaidByClient}), 0)`,
        pendingValue: sql<number>`COALESCE(SUM(${invoices.balancePendingAmount}), 0)`,
      })
      .from(invoices)
      .leftJoin(states, eq(invoices.stateId, states.id))
      .where(where)
      .groupBy(states.name);

    // 4. Status Analysis
    const byStatus = await dbClient
      .select({
        name: invoiceStatuses.name,
        count: sql<number>`COUNT(${invoices.id})`,
        totalValue: sql<number>`COALESCE(SUM(${invoices.totalAmount}), 0)`,
        paidValue: sql<number>`COALESCE(SUM(${invoices.amountPaidByClient}), 0)`,
        pendingValue: sql<number>`COALESCE(SUM(${invoices.balancePendingAmount}), 0)`, // Useful to see pending for 'Submitted' vs 'Approved'
      })
      .from(invoices)
      .leftJoin(invoiceStatuses, eq(invoices.statusId, invoiceStatuses.id))
      .where(where)
      .groupBy(invoiceStatuses.name);

    // 5. Overall Deduction Breakdown
    const deductionStats = await dbClient
      .select({
        tds: sql<number>`COALESCE(SUM(${invoices.tds}), 0)`,
        bocw: sql<number>`COALESCE(SUM(${invoices.bocw}), 0)`,
        retention: sql<number>`COALESCE(SUM(${invoices.retention}), 0)`,
        gstWithheld: sql<number>`COALESCE(SUM(${invoices.gstWithheld}), 0)`,
        gstTds: sql<number>`COALESCE(SUM(${invoices.gstTds}), 0)`,
        lowDepthDeduction: sql<number>`COALESCE(SUM(${invoices.lowDepthDeduction}), 0)`,
        ld: sql<number>`COALESCE(SUM(${invoices.ld}), 0)`,
        slaPenalty: sql<number>`COALESCE(SUM(${invoices.slaPenalty}), 0)`,
        penalty: sql<number>`COALESCE(SUM(${invoices.penalty}), 0)`,
        otherDeduction: sql<number>`COALESCE(SUM(${invoices.otherDeduction}), 0)`,
        totalDeduction: sql<number>`COALESCE(SUM(${invoices.totalDeduction}), 0)`,
      })
      .from(invoices)
      .where(where);

    const d = deductionStats[0];
    const deductionBreakdown = [
      { name: 'TDS', value: Number(d.tds) },
      { name: 'BOCW Cess', value: Number(d.bocw) },
      { name: 'Retention', value: Number(d.retention) },
      { name: 'GST Withheld', value: Number(d.gstWithheld) },
      { name: 'GST TDS', value: Number(d.gstTds) },
      { name: 'Low Depth Deduction', value: Number(d.lowDepthDeduction) },
      { name: 'Liquidated Damages (LD)', value: Number(d.ld) },
      { name: 'SLA Penalty', value: Number(d.slaPenalty) },
      { name: 'Other Penalties', value: Number(d.penalty) },
      { name: 'Other Deductions', value: Number(d.otherDeduction) },
    ].filter((item) => item.value > 0); // Only show deductions that exist

    return {
      byProject: byProject.map((p) => ({
        name: p.name || 'Unknown',
        totalValue: Number(p.totalValue),
        paidValue: Number(p.paidValue),
        pendingValue: Number(p.pendingValue),
      })),
      byCategory: byCategory.map((c) => ({
        name: c.name || 'Unknown',
        value: Number(c.value),
      })),
      byState: byState.map((s) => ({
        name: s.name || 'Unknown',
        totalValue: Number(s.totalValue),
        paidValue: Number(s.paidValue),
        pendingValue: Number(s.pendingValue),
      })),
      byStatus: byStatus.map((s) => ({
        name: s.name || 'Unknown',
        count: Number(s.count),
        totalValue: Number(s.totalValue),
        paidValue: Number(s.paidValue),
        pendingValue: Number(s.pendingValue),
      })),
      deductionBreakdown: deductionBreakdown,
    };
    // }, 600); // 10 minutes
  },
};
