import { Request, Response } from 'express';
import { eq, desc, inArray, ilike, and, ne } from 'drizzle-orm';
import { schema } from '@invoice-management-system/db';
import { CreateProjectSchema, UpdateProjectSchema } from './dtos';
import { AuditService } from '../../../services/audit.service';

import { getOrSet, deleteKey, RedisKeys } from '../../../utils/redis';

/**
 * GET /api/v1/projects
 * List projects with flattened Mode and State data for the frontend.
 */
export const listProjects = async (req: Request, res: Response) => {
  const { dbClient } = req.globalContext;
  const { role, projectId } = req.context;

  try {
    const fetchProjects = async () => {
      // 1. Fetch Projects & Modes
      const projectsQuery = dbClient
        .select({
          id: schema.projects.id,
          name: schema.projects.name,
          modeOfProjectId: schema.projects.modeOfProjectId,
          createdAt: schema.projects.createdAt,
          updatedAt: schema.projects.updatedAt,
          modeName: schema.projectModes.name, // Flattened for Table
        })
        .from(schema.projects)
        .leftJoin(
          schema.projectModes,
          eq(schema.projects.modeOfProjectId, schema.projectModes.id)
        )
        .orderBy(desc(schema.projects.createdAt));

      const projects = await projectsQuery;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const projectIds = projects.map((p: any) => p.id);

      // 2. Fetch Helper
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const fetchRelations = async (table: any, joinTable: any, projectIdField: any, relatedIdField: any) => {
        if (projectIds.length === 0) return {};
        const data = await dbClient
          .select({
            projectId: projectIdField,
            relatedId: table.id,
            name: typeof table.name === 'object' ? table.name : table.name || table.value, // Handle different name fields if any
          })
          .from(joinTable)
          .innerJoin(table, eq(relatedIdField, table.id))
          .where(inArray(projectIdField, projectIds));

        const map: Record<string, { id: string; name: string }[]> = {};
        for (const row of data) {
          if (row.projectId) {
            if (!map[row.projectId]) map[row.projectId] = [];
            map[row.projectId].push({ id: row.relatedId, name: row.name }); // Fix: use row.name not row.stateName
          }
        }
        return map;
      };

      const [stateMap, billCategoryMap, milestoneMap, gstPercentagesMap] = await Promise.all([
        fetchRelations(schema.states, schema.projectStates, schema.projectStates.projectId, schema.projectStates.stateId),
        fetchRelations(schema.billCategories, schema.projectBillCategories, schema.projectBillCategories.projectId, schema.projectBillCategories.billCategoryId),
        fetchRelations(schema.milestones, schema.projectMilestones, schema.projectMilestones.projectId, schema.projectMilestones.milestoneId),
        fetchRelations(schema.gstPercentages, schema.projectGstPercentages, schema.projectGstPercentages.projectId, schema.projectGstPercentages.gstPercentageId),
      ]);

      // 3. Merge Data
      const results = projects.map((p: any) => {
        const states = stateMap[p.id] || [];
        const billCategories = billCategoryMap[p.id] || [];
        const milestones = milestoneMap[p.id] || [];
        const gstPercentages = gstPercentagesMap[p.id] || []; // FIX: Use correct index logic below

        return {
          ...p,
          // For Table Display
          stateNames: states.map((s) => s.name).join(', '),
          billCategoryNames: billCategories.map((s) => s.name).join(', '),
          milestoneNames: milestones.map((s) => s.name).join(', '),
          gstPercentageNames: gstPercentages.map((s) => s.name).join(', '), // Assuming name=value here or need handling

          // For Edit Form
          stateIds: states.map((s) => s.id),
          billCategoryIds: billCategories.map((s) => s.id),
          milestoneIds: milestones.map((s) => s.id),
          gstPercentageIds: gstPercentages.map((s) => s.id),
        };
      });

      return results;
    };

    // Cache the FULL list for 24 hours (invalidated on mutation)
    const allProjects = await getOrSet(RedisKeys.PROJECTS, fetchProjects, 86400);

    // Apply Scoping In-Memory
    let filteredProjects = allProjects;
    if (role === 'staff') {
      if (!projectId) {
        res.json({ data: [] });
        return;
      }
      filteredProjects = allProjects.filter((p: any) => p.id === projectId);
    }

    res.json({ data: filteredProjects });
  } catch (error) {
    console.error('List Projects Error:', error);
    res.status(500).json({ error: 'Failed to fetch projects' });
  }
};

/**
 * GET /api/v1/projects/:id
 */
export const getProject = async (req: Request, res: Response) => {
  const { dbClient } = req.globalContext;
  const { id } = req.params;
  const { role, projectId } = req.context;

  if (role === 'staff' && projectId !== id) {
    res.status(403).json({ error: 'Access denied to this project' });
    return;
  }

  try {
    const projectResult = await dbClient
      .select({
        id: schema.projects.id,
        name: schema.projects.name,
        modeOfProjectId: schema.projects.modeOfProjectId,
        createdAt: schema.projects.createdAt,
        updatedAt: schema.projects.updatedAt,
        mode: {
          id: schema.projectModes.id,
          name: schema.projectModes.name,
        },
      })
      .from(schema.projects)
      .leftJoin(
        schema.projectModes,
        eq(schema.projects.modeOfProjectId, schema.projectModes.id)
      )
      .where(eq(schema.projects.id, id))
      .limit(1);

    if (projectResult.length === 0) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    const project = projectResult[0];

    // Helper to fetch joined data
    const fetchLinkedData = async (table: any, joinTable: any, projectIdField: any, relatedIdField: any) => {
      const data = await dbClient
        .select({
          id: table.id,
          name: table.name || table.value, // Handle potential 'value' field if 'name' missing, though standard is 'name'
        })
        .from(joinTable)
        .innerJoin(table, eq(relatedIdField, table.id))
        .where(eq(projectIdField, id));
      return data;
    };

    const [statesResult, billCategoriesResult, milestonesResult, gstPercentagesResult] = await Promise.all([
      dbClient
        .select({
          id: schema.states.id,
          name: schema.states.name,
        })
        .from(schema.projectStates)
        .innerJoin(schema.states, eq(schema.projectStates.stateId, schema.states.id))
        .where(eq(schema.projectStates.projectId, id)),

      fetchLinkedData(schema.billCategories, schema.projectBillCategories, schema.projectBillCategories.projectId, schema.projectBillCategories.billCategoryId),
      fetchLinkedData(schema.milestones, schema.projectMilestones, schema.projectMilestones.projectId, schema.projectMilestones.milestoneId),
      fetchLinkedData(schema.gstPercentages, schema.projectGstPercentages, schema.projectGstPercentages.projectId, schema.projectGstPercentages.gstPercentageId),
    ]);

    const response = {
      ...project,
      stateIds: statesResult.map((r: any) => r.id),
      states: statesResult,

      billCategoryIds: billCategoriesResult.map((r: any) => r.id),
      billCategories: billCategoriesResult,

      milestoneIds: milestonesResult.map((r: any) => r.id),
      milestones: milestonesResult,

      gstPercentageIds: gstPercentagesResult.map((r: any) => r.id),
      gstPercentages: gstPercentagesResult,
    };

    res.json(response);
  } catch (error) {
    console.error('Get Project Error:', error);
    res.status(500).json({ error: 'Failed to fetch project' });
  }
};

/**
 * POST /api/v1/projects
 * Admin Only.
 */
export const createProject = async (req: Request, res: Response) => {
  const { dbClient } = req.globalContext;
  const { role } = req.context;

  if (role !== 'admin') {
    res.status(403).json({ error: 'Only Admins can create projects' });
    return;
  }

  const validated = CreateProjectSchema.safeParse(req.body);
  if (!validated.success) {
    res.status(400).json({ errors: validated.error.issues });
    return;
  }
  const input = validated.data;

  try {
    // Check for duplicate project name
    const existingProject = await dbClient
      .select({ id: schema.projects.id })
      .from(schema.projects)
      .where(ilike(schema.projects.name, input.name))
      .limit(1);

    if (existingProject.length > 0) {
      res.status(400).json({ error: 'A project with this name already exists' });
      return;
    }

    const result = await dbClient.transaction(async (tx: any) => {
      const [newProject] = await tx
        .insert(schema.projects)
        .values({
          name: input.name,
          modeOfProjectId: input.modeOfProjectId,
        })
        .returning();

      if (input.stateIds && input.stateIds.length > 0) {
        await tx.insert(schema.projectStates).values(
          input.stateIds.map((id) => ({ projectId: newProject.id, stateId: id }))
        );
      }
      if (input.billCategoryIds && input.billCategoryIds.length > 0) {
        await tx.insert(schema.projectBillCategories).values(
          input.billCategoryIds.map((id) => ({ projectId: newProject.id, billCategoryId: id }))
        );
      }
      if (input.milestoneIds && input.milestoneIds.length > 0) {
        await tx.insert(schema.projectMilestones).values(
          input.milestoneIds.map((id) => ({ projectId: newProject.id, milestoneId: id }))
        );
      }
      if (input.gstPercentageIds && input.gstPercentageIds.length > 0) {
        await tx.insert(schema.projectGstPercentages).values(
          input.gstPercentageIds.map((id) => ({ projectId: newProject.id, gstPercentageId: id }))
        );
      }

      return newProject;
    });

    // Fetch mode name for audit log
    let modeName = null;
    if (result.modeOfProjectId) {
      const [modeData] = await dbClient
        .select({ name: schema.projectModes.name })
        .from(schema.projectModes)
        .where(eq(schema.projectModes.id, result.modeOfProjectId))
        .limit(1);
      modeName = modeData?.name || null;
    }

    // Audit Log
    void AuditService.log(req, 'CREATE', 'PROJECT', result.id, {
      name: result.name,
      mode: modeName
    });

    // Invalidate Cache
    await deleteKey(RedisKeys.PROJECTS);

    res.status(201).json(result);
  } catch (error) {
    console.error('Create Project Error:', error);
    res.status(500).json({ error: 'Failed to create project' });
  }
};

/**
 * PUT /api/v1/projects/:id
 * Admin Only.
 */
export const updateProject = async (req: Request, res: Response) => {
  const { dbClient } = req.globalContext;
  const { id } = req.params;
  const { role } = req.context;

  if (role !== 'admin') {
    res.status(403).json({ error: 'Only Admins can update projects' });
    return;
  }

  const validated = UpdateProjectSchema.safeParse(req.body);
  if (!validated.success) {
    res.status(400).json({ errors: validated.error.issues });
    return;
  }
  const input = validated.data;

  try {
    // Check for duplicate project name if name is being updated
    if (input.name) {
      const existingProject = await dbClient
        .select({ id: schema.projects.id })
        .from(schema.projects)
        .where(
          and(
            ilike(schema.projects.name, input.name),
            ne(schema.projects.id, id)
          )
        )
        .limit(1);

      if (existingProject.length > 0) {
        res.status(400).json({ error: 'A project with this name already exists' });
        return;
      }
    }

    const updatedProject = await dbClient.transaction(async (tx: any) => {
      // 1. Update Core
      const [project] = await tx
        .update(schema.projects)
        .set({
          ...input,
          updatedAt: new Date(),
        })
        .where(eq(schema.projects.id, id))
        .returning();

      if (!project) return null;

      // 2. Update Relations
      // Using explicit blocks for clarity and safety with Drizzle schema keys.

      if (input.stateIds !== undefined) {
        await tx.delete(schema.projectStates).where(eq(schema.projectStates.projectId, id));
        if (input.stateIds.length > 0) {
          await tx.insert(schema.projectStates).values(
            input.stateIds.map((sid) => ({ projectId: id, stateId: sid }))
          );
        }
      }

      if (input.billCategoryIds !== undefined) {
        await tx.delete(schema.projectBillCategories).where(eq(schema.projectBillCategories.projectId, id));
        if (input.billCategoryIds.length > 0) {
          await tx.insert(schema.projectBillCategories).values(
            input.billCategoryIds.map((bid) => ({ projectId: id, billCategoryId: bid }))
          );
        }
      }

      if (input.milestoneIds && input.milestoneIds.length > 0) {
        await tx.insert(schema.projectMilestones).values(
          input.milestoneIds.map((mid) => ({ projectId: id, milestoneId: mid }))
        );
      }

      if (input.gstPercentageIds !== undefined) {
        await tx.delete(schema.projectGstPercentages).where(eq(schema.projectGstPercentages.projectId, id));
        if (input.gstPercentageIds.length > 0) {
          await tx.insert(schema.projectGstPercentages).values(
            input.gstPercentageIds.map((gid) => ({ projectId: id, gstPercentageId: gid }))
          );
        }
      }

      return project;
    });

    if (!updatedProject) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    // Fetch mode name for audit log if mode was updated
    const auditDetails: any = { ...input };
    if (input.modeOfProjectId) {
      const [modeData] = await dbClient
        .select({ name: schema.projectModes.name })
        .from(schema.projectModes)
        .where(eq(schema.projectModes.id, input.modeOfProjectId))
        .limit(1);
      if (modeData) {
        auditDetails.mode = modeData.name;
        delete auditDetails.modeOfProjectId;
      }
    }

    // Audit Log
    void AuditService.log(req, 'UPDATE', 'PROJECT', id, {
      updates: auditDetails
    });

    // Invalidate Cache
    await deleteKey(RedisKeys.PROJECTS);

    res.json(updatedProject);
  } catch (error) {
    console.error('Update Project Error:', error);
    res.status(500).json({ error: 'Failed to update project' });
  }
};

/**
 * DELETE /api/v1/projects/:id
 * Admin Only.
 */
export const deleteProject = async (req: Request, res: Response) => {
  const { dbClient } = req.globalContext;
  const { id } = req.params;
  const { role } = req.context;

  if (role !== 'admin') {
    res.status(403).json({ error: 'Only Admins can delete projects' });
    return;
  }

  try {
    await dbClient.transaction(async (tx: any) => {
      await tx.delete(schema.projectStates).where(eq(schema.projectStates.projectId, id));
      await tx.delete(schema.projectBillCategories).where(eq(schema.projectBillCategories.projectId, id));
      await tx.delete(schema.projectMilestones).where(eq(schema.projectMilestones.projectId, id));
      await tx.delete(schema.projectGstPercentages).where(eq(schema.projectGstPercentages.projectId, id));

      const [deleted] = await tx
        .delete(schema.projects)
        .where(eq(schema.projects.id, id))
        .returning();

      if (!deleted) throw new Error('Project not found');
    });

    // Audit Log
    void AuditService.log(req, 'DELETE', 'PROJECT', id, {
      id: id
    });

    // Invalidate Cache
    await deleteKey(RedisKeys.PROJECTS);

    res.json({ message: 'Project deleted successfully', id });
  } catch (error) {
    console.error('Delete Project Error:', error);
    if (error instanceof Error && error.message === 'Project not found') {
      res.status(404).json({ error: 'Project not found' });
    } else {
      res.status(500).json({ error: 'Failed to delete project' });
    }
  }
};
