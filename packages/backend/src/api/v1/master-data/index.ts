import { Router } from 'express';
import { desc, eq, sql } from 'drizzle-orm';
import { schema } from '@invoice-management-system/db';
import { blockManagerWrite } from '../middleware';
import { AuditService } from '../../../services/audit.service';

const router = Router();

import { getOrSet, deleteKey, RedisKeys } from '../../../utils/redis';
import { milestoneHandlers } from './milestones';

// --- Generic CRUD Handler Generator ---
const createCrudHandlers = (table: any, orderByField: any, entityName: string, cacheKey: string, uniqueField?: string, uniqueFieldType: 'text' | 'numeric' = 'text') => {
  return {
    // 1. LIST (GET)
    list: async (req: any, res: any) => {
      const { dbClient } = req.globalContext;
      try {
        const fetchFn = async () => {
             return await dbClient
              .select()
              .from(table)
              .orderBy(desc(orderByField));
        };

        const results = await getOrSet(`${RedisKeys.MASTER_DATA}:${cacheKey}`, fetchFn, 86400); // 24 hours
        res.json({ data: results });
      } catch (error) {
        console.error('Master Data List Error:', error);
        res.status(500).json({ error: 'Failed to fetch data' });
      }
    },

    // 2. CREATE (POST)
    create: async (req: any, res: any) => {
      const { dbClient } = req.globalContext;
      try {
        // Uniqueness Check
        if (uniqueField && req.body[uniqueField] !== undefined) {
          let whereClause;
          if (uniqueFieldType === 'numeric') {
            whereClause = sql`${table[uniqueField]} = ${req.body[uniqueField]}`;
          } else {
            whereClause = sql`lower(${table[uniqueField]}::text) = ${String(req.body[uniqueField]).toLowerCase()}`;
          }

          const existing = await dbClient
            .select()
            .from(table)
            .where(whereClause);

          if (existing.length > 0) {
            return res.status(409).json({ error: `${entityName} with this ${uniqueField} already exists` });
          }
        }

        const result = await dbClient
          .insert(table)
          .values(req.body)
          .returning();

        // Audit Log
        void AuditService.log(req, 'CREATE', 'MASTER_DATA', result[0].id, {
          entity: entityName,
          data: result[0]
        });

        // Invalidate Cache
        await deleteKey(`${RedisKeys.MASTER_DATA}:${cacheKey}`);

        res.json(result[0]);
      } catch (error) {
        console.error('Master Data Create Error:', error);
        res.status(500).json({ error: 'Failed to create item' });
      }
    },

    // 3. UPDATE (PUT /:id)
    update: async (req: any, res: any) => {
      const { dbClient } = req.globalContext;
      const { id } = req.params;
      try {
        // Uniqueness Check on Update (excluding current item)
        if (uniqueField && req.body[uniqueField] !== undefined) {
          let whereClause;
          if (uniqueFieldType === 'numeric') {
            whereClause = sql`${table[uniqueField]} = ${req.body[uniqueField]} AND ${table.id} != ${id}`;
          } else {
            whereClause = sql`lower(${table[uniqueField]}::text) = ${String(req.body[uniqueField]).toLowerCase()} AND ${table.id} != ${id}`;
          }

          const existing = await dbClient
            .select()
            .from(table)
            .where(whereClause);

          if (existing.length > 0) {
            return res.status(409).json({ error: `${entityName} with this ${uniqueField} already exists` });
          }
        }

        const result = await dbClient
          .update(table)
          .set(req.body)
          .where(eq(table.id, id))
          .returning();

        // Audit Log
        void AuditService.log(req, 'UPDATE', 'MASTER_DATA', id, {
          entity: entityName,
          updates: req.body
        });

        // Invalidate Cache
        await deleteKey(`${RedisKeys.MASTER_DATA}:${cacheKey}`);

        res.json(result[0]);
      } catch (error) {
        console.error('Master Data Update Error:', error);
        res.status(500).json({ error: 'Failed to update item' });
      }
    },

    // 4. DELETE (DELETE /:id)
    delete: async (req: any, res: any) => {
      const { dbClient } = req.globalContext;
      const { id } = req.params;
      try {
        await dbClient
          .delete(table)
          .where(eq(table.id, id));

        // Audit Log
        void AuditService.log(req, 'DELETE', 'MASTER_DATA', id, {
          entity: entityName
        });

        // Invalidate Cache
        await deleteKey(`${RedisKeys.MASTER_DATA}:${cacheKey}`);

        res.json({ success: true });
      } catch (error) {
        console.error('Master Data Delete Error:', error);
        res.status(500).json({ error: 'Failed to delete item' });
      }
    }
  };
};

// --- Helper to Register Routes ---
const registerRoutes = (path: string, table: any, orderByField: any, entityName: string, cacheKey: string, uniqueField?: string, uniqueFieldType: 'text' | 'numeric' = 'text') => {
  const handlers = createCrudHandlers(table, orderByField, entityName, cacheKey, uniqueField, uniqueFieldType);
  router.get(path, handlers.list);
  router.post(path, blockManagerWrite, handlers.create);
  router.put(`${path}/:id`, blockManagerWrite, handlers.update);
  router.delete(`${path}/:id`, blockManagerWrite, handlers.delete);
};

// --- Register All Master Data Entities ---

// 1. Bill Categories
registerRoutes('/bill-categories', schema.billCategories, schema.billCategories.createdAt, 'Bill Category', 'bill_categories');



// 2. Milestones
router.get('/milestones', milestoneHandlers.list);
router.post('/milestones', blockManagerWrite, milestoneHandlers.create);
router.put('/milestones/:id', blockManagerWrite, milestoneHandlers.update);
router.delete('/milestones/:id', blockManagerWrite, milestoneHandlers.delete);

// 3. Invoice Statuses
registerRoutes('/invoice-statuses', schema.invoiceStatuses, schema.invoiceStatuses.createdAt, 'Invoice Status', 'invoice_statuses');

// 4. GST Percentages (Ordered by Value)
registerRoutes('/gst-percentages', schema.gstPercentages, schema.gstPercentages.value, 'GST Percentage', 'gst_percentages', 'value', 'numeric');

// 5. States (Locations)
registerRoutes('/states', schema.states, schema.states.createdAt, 'State', 'states');

// 6. Project Modes
registerRoutes('/project-modes', schema.projectModes, schema.projectModes.name, 'Project Mode', 'project_modes', 'name');

export { router as masterDataRouter };
