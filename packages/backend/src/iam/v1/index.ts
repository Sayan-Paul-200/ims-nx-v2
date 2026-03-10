import { Router } from 'express';
import { authenticateRouter } from './authenticate';
import { resetPasswordRouter } from './reset-password';

const router = Router();

router.use('/authenticate', authenticateRouter);
router.use('/', resetPasswordRouter);

export { router as IAMv1Router };
