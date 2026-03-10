import { Request, Response } from 'express';
import { eq, sql } from 'drizzle-orm';
import { schema } from '@invoice-management-system/db';
import { AuditService } from '../../../services/audit.service';

export const milestoneHandlers = {
  // 1. CREATE
  create: async (req: Request, res: Response) => {
    const { dbClient } = req.globalContext;
    const { name } = req.body;

    // Ensure name is treated as a string (frontend sends number)
    let nameStr = name !== undefined && name !== null ? String(name) : '';

    if (!nameStr) {
      return res.status(400).json({ error: 'Milestone name is required' });
    }

    // Append % suffix if not present
    if (!nameStr.endsWith('%')) {
      nameStr += '%';
    }

    try {
      // Check for duplicate name (case-insensitive)
      const existing = await dbClient.query.milestones.findFirst({
        where: sql`lower(${schema.milestones.name}) = ${nameStr.toLowerCase()}`
      });

      if (existing) {
        return res.status(409).json({ error: `Milestone "${nameStr}" already exists, not able to create again.` });
      }

      const result = await dbClient
        .insert(schema.milestones)
        .values({
          name: nameStr,
        })
        .returning();

      void AuditService.log(req, 'CREATE', 'MASTER_DATA', result[0].id, {
        entity: 'Milestone',
        data: result[0]
      });

      return res.json(result[0]);
    } catch (error) {
      console.error('Create Milestone Error:', error);
      return res.status(500).json({ error: 'Failed to create milestone' });
    }
  },

  // 2. UPDATE
  update: async (req: Request, res: Response) => {
    const { dbClient } = req.globalContext;
    const { id } = req.params;
    const { name } = req.body;

    try {
      let nameStr: string | undefined;
      
      // If name is changing, check for duplicates
      if (name !== undefined && name !== null) {
        nameStr = String(name);
        
        // Append % suffix if not present
        if (!nameStr.endsWith('%')) {
          nameStr += '%';
        }

        const existing = await dbClient.query.milestones.findFirst({
          where: sql`lower(${schema.milestones.name}) = ${nameStr.toLowerCase()} AND ${schema.milestones.id} != ${id}`
        });

        if (existing) {
          return res.status(409).json({ error: `Milestone "${nameStr}" already exists, not able to update.` });
        }
      }

      const updates: any = {};
      if (nameStr !== undefined) updates.name = nameStr;
      updates.updatedAt = new Date();

      const result = await dbClient
        .update(schema.milestones)
        .set(updates)
        .where(eq(schema.milestones.id, id))
        .returning();

      if (!result.length) {
        return res.status(404).json({ error: 'Milestone not found' });
      }

      void AuditService.log(req, 'UPDATE', 'MASTER_DATA', id, {
        entity: 'Milestone',
        updates
      });

      return res.json(result[0]);
    } catch (error) {
      console.error('Update Milestone Error:', error);
      return res.status(500).json({ error: 'Failed to update milestone' });
    }
  },

  // 3. DELETE (Using generic logic or custom if needed, here custom for consistency)
  delete: async (req: Request, res: Response) => {
      const { dbClient } = req.globalContext;
      const { id } = req.params;
      try {
        await dbClient.delete(schema.milestones).where(eq(schema.milestones.id, id));
        
        void AuditService.log(req, 'DELETE', 'MASTER_DATA', id, {
          entity: 'Milestone'
        });

        res.json({ success: true });
      } catch (error) {
        console.error('Delete Milestone Error:', error);
        res.status(500).json({ error: 'Failed to delete milestone' });
      }
  },

  // 4. LIST (Generic is fine, but including for completeness)
  list: async (req: Request, res: Response) => {
      const { dbClient } = req.globalContext;
      try {
          const results = await dbClient.select().from(schema.milestones).orderBy(schema.milestones.createdAt);
          res.json({ data: results });
      } catch (error) {
          console.error('List Milestone Error:', error);
          res.status(500).json({ error: 'Failed to list milestones' });
      }
  }
};
