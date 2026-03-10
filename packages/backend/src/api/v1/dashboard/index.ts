import { Router, Request, Response } from 'express';
import { DashboardService, DashboardFilter } from './dashboard.service';

const router = Router();

const parseFilters = (query: any): DashboardFilter => {
    return {
        startDate: query.startDate as string,
        endDate: query.endDate as string,
        projectId: query.projectId as string,
        stateId: query.stateId as string,
        statusId: query.statusId as string,
        billCategoryId: query.billCategoryId as string,
    };
};

/**
 * GET /stats
 * Returns aggregated KPIs, Deductions, and Chart Data
 */
router.get('/stats', async (req: Request, res: Response) => {
    try {
        const filters = parseFilters(req.query);
        const context = req.globalContext;

        const [stats, charts] = await Promise.all([
            DashboardService.getStats(context, filters),
            DashboardService.getChartData(context, filters)
        ]);

        res.json({
            ...stats,
            charts
        });
    } catch (error) {
        console.error('Error fetching dashboard stats:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

/**
 * GET /report-stats
 * Returns detailed stats for PDF Report (Project & Category Breakdown)
 */
router.get('/report-stats', async (req: Request, res: Response) => {
    try {
        const filters = parseFilters(req.query);
        const context = req.globalContext;

        const stats = await DashboardService.getReportStats(context, filters);
        res.json(stats);
    } catch (error) {
        console.error('Error fetching report stats:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

/**
 * GET /recent
 * Returns latest invoices (default 10)
 */
router.get('/recent', async (req: Request, res: Response) => {
    try {
        const filters = parseFilters(req.query);
        const context = req.globalContext;

        // Safety limit
        const limit = Math.min(Number(req.query.limit) || 10, 50);

        const invoices = await DashboardService.getRecentInvoices(context, filters, limit);
        res.json(invoices);
    } catch (error) {
        console.error('Error fetching recent invoices:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

export { router as dashboardRouter };
