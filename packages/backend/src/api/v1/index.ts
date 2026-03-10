import { Router } from 'express';
import { addContext } from '../../utils/middlewares';

// Import domain routers here
import { invoicesRouter } from './invoices';
import { masterDataRouter } from './master-data';
import { projectsRouter } from './projects';
import { storageRouter } from './storage';
import { usersRouter } from './users';
import { dashboardRouter } from './dashboard';
import { auditLogsRouter } from './audit-logs';

const router = Router();

router.get('/health', (req, res) => {
  res.json({ status: 'API v1 Online', context: req.context });
});

// 1. Storage Router (Partially Public)
router.use('/storage', storageRouter);

// 2. Domain Routes (Fully Protected)
router.use('/invoices', addContext, invoicesRouter);
router.use('/master-data', addContext, masterDataRouter);
router.use('/projects', addContext, projectsRouter);
router.use('/users', addContext, usersRouter);
router.use('/dashboard', addContext, dashboardRouter);
router.use('/audit-logs', addContext, auditLogsRouter);

export { router as APIv1Router };