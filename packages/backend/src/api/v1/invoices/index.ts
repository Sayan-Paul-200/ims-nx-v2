import { Router } from 'express';
import {
  listInvoices,
  getInvoice,
  createInvoice,
  updateInvoice,
  deleteInvoice,
  bulkImportInvoices,
  getStaffDashboardStats,
  listInvoicesWithDeductions,
  bulkDeleteInvoices,
  sendBulkImportNotification // Added
} from './handlers';
import { blockManagerWrite } from '../middleware';

const router = Router();

router.get('/dashboard/stats', getStaffDashboardStats); // Specific route first
router.get('/', listInvoices);
router.get('/deductions', listInvoicesWithDeductions);
router.post('/bulk-import', blockManagerWrite, bulkImportInvoices);
router.post('/bulk-import-notification', blockManagerWrite, sendBulkImportNotification); // Added
router.post('/bulk-delete', blockManagerWrite, bulkDeleteInvoices); // Added Bulk Delete
router.get('/:id', getInvoice);
router.post('/', blockManagerWrite, createInvoice);
router.patch('/:id', blockManagerWrite, updateInvoice);
router.delete('/:id', blockManagerWrite, deleteInvoice);

export { router as invoicesRouter };
