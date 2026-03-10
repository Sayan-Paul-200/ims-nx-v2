import { Router } from 'express';
import { AuditService } from '../../../services/audit.service';

const router = Router();

/**
 * GET /api/v1/audit-logs
 * Fetch audit logs with pagination and filtering.
 */
router.get('/', async (req, res) => {
    const { page, limit, entity, action, userId, startDate, endDate } = req.query;

    try {
        const pageNum = parseInt(page as string) || 1;
        const limitNum = parseInt(limit as string) || 20;

        const filters: any = {};
        if (entity) filters.entity = entity;
        if (action) filters.action = action;
        if (userId) filters.userId = userId;
        if (startDate) filters.startDate = startDate;
        if (endDate) filters.endDate = endDate;

        const { dbClient } = req.globalContext;
        const { logs, total } = await AuditService.getLogs(dbClient, pageNum, limitNum, filters);

        res.json({
            data: logs,
            meta: {
                page: pageNum,
                limit: limitNum,
                total
            }
        });
    } catch (error) {
        console.error('Get Audit Logs Error:', error);
        res.status(500).json({ error: 'Failed to fetch audit logs' });
    }
});

/**
 * DELETE /api/v1/audit-logs
 * Delete audit logs based on time range.
 */
router.delete('/', async (req, res) => {
    const { timeRange } = req.query;

    try {
        if (!timeRange || typeof timeRange !== 'string') {
            res.status(400).json({ error: 'timeRange query parameter is required' });
            return;
        }

        const validRanges = ['24h', '7d', '15d', '1m', 'all'];
        if (!validRanges.includes(timeRange)) {
            res.status(400).json({ error: 'Invalid timeRange. Must be one of: 24h, 7d, 15d, 1m, all' });
            return;
        }

        const { dbClient } = req.globalContext;
        const deletedCount = await AuditService.deleteLogs(dbClient, timeRange);

        res.json({
            message: 'Audit logs deleted successfully',
            deletedCount
        });
    } catch (error) {
        console.error('Delete Audit Logs Error:', error);
        res.status(500).json({ error: 'Failed to delete audit logs' });
    }
});

export { router as auditLogsRouter };
