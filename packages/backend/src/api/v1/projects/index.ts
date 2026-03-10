import { Router } from 'express';
import {
  listProjects,
  getProject,
  createProject,
  updateProject,
  deleteProject
} from './handlers';
import { blockManagerWrite } from '../middleware';

const router = Router();

// GET
router.get('/', listProjects);
router.get('/:id', getProject);

// POST (Admin)
router.post('/', blockManagerWrite, createProject);

// PUT (Admin) - Corrected from PATCH to PUT
router.put('/:id', blockManagerWrite, updateProject);

// DELETE (Admin)
router.delete('/:id', blockManagerWrite, deleteProject);

export { router as projectsRouter };