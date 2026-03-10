import { Router } from 'express';
import { listUsers, createUser, assignProject, updateUserStatus, updateUser, deleteUser, getMe, updateProfile, changePassword } from './handlers';

const router = Router();

const adminOnly = (req: any, res: any, next: any) => {
  if (req.context.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
};

const adminOrManager = (req: any, res: any, next: any) => {
  if (req.context.role !== 'admin' && req.context.role !== 'manager') {
    return res.status(403).json({ error: 'Admin or Manager access required' });
  }
  next();
};

// Public/Self Routes (Authenticated but not Admin restricted)
router.get('/me', getMe);
router.put('/me/profile', updateProfile);
router.put('/me/password', changePassword);

// Routes for Admins & Managers
router.get('/', adminOrManager, listUsers);

// Routes for Admins Only (Write Operations)
router.use(adminOnly);
router.post('/', createUser);
router.put('/:id', updateUser);
router.patch('/:id/assign-project', assignProject);
router.patch('/:id/status', updateUserStatus);
router.delete('/:id', deleteUser);

export { router as usersRouter };
