import { Request } from 'express';
import { desc, eq, and, gte, lte, sql } from 'drizzle-orm';
import { schema } from '@invoice-management-system/db';

export class AuditService {
    /**
     * Logs an action to the audit_logs table.
     * @param req The Express Request object (to extract user and IP)
     * @param action The action performed (e.g., 'CREATE', 'UPDATE')
     * @param entity The entity affected (e.g., 'INVOICE', 'USER')
     * @param entityId The ID of the affected entity
     * @param details Additional details (JSON)
     */
    static async log(
        req: Request | any, // Use any to allow non-express contexts if needed, but primarily Request
        action: string,
        entity: string,
        entityId?: string | null,
        details?: any
    ) {
        try {
            const dbClient = req.globalContext?.dbClient;
            if (!dbClient) {
                console.error('No database client found in the request context');
                return;
            }


            const user = (req as any).user || (req as any).context;
            const userId = user?.id || user?.userId || null;
            const userName = user?.name || user?.fullName || 'System';


            // Get IP Address
            let ipAddress: string | undefined = '';

            const xForwardedFor = req.headers?.['x-forwarded-for'];
            if (Array.isArray(xForwardedFor)) {
                ipAddress = xForwardedFor[0];
            } else if (typeof xForwardedFor === 'string') {
                ipAddress = xForwardedFor.split(',')[0].trim();
            }

            if (!ipAddress) {
                // Try multiple fallback options
                ipAddress = req.ip
                    || (req as any).connection?.remoteAddress
                    || req.socket?.remoteAddress
                    || (req as any)._remoteAddress
                    || '127.0.0.1'; // Default to localhost for local development
            }

            // Normalize ::1 to 127.0.0.1 for clarity if needed, or keeping it is fine.
            if (ipAddress === '::1') ipAddress = '127.0.0.1';

            const userAgent = req.headers?.['user-agent'] || '';

            await dbClient.insert(schema.auditLogs).values({
                action,
                entity,
                entityId,
                details: details ? details : null,
                userId,
                userName,
                ipAddress,
                userAgent,
            });
        } catch (error) {
            console.error('Failed to create audit log:', error);
        }
    }

    static async getLogs(dbClient: any, page = 1, limit = 20, filters: any = {}) {
        if (!dbClient) throw new Error('dbClient is required for getLogs');

        const conditions = [];

        if (filters.entity) conditions.push(eq(schema.auditLogs.entity, filters.entity));
        if (filters.action) conditions.push(eq(schema.auditLogs.action, filters.action));
        if (filters.userId) conditions.push(eq(schema.auditLogs.userId, filters.userId));
        if (filters.startDate) conditions.push(gte(schema.auditLogs.createdAt, new Date(filters.startDate)));
        if (filters.endDate) conditions.push(lte(schema.auditLogs.createdAt, new Date(filters.endDate)));


        const logs = await dbClient
            .select({
                id: schema.auditLogs.id,
                action: schema.auditLogs.action,
                entity: schema.auditLogs.entity,
                entityId: schema.auditLogs.entityId,
                userId: schema.auditLogs.userId,
                userEmail: schema.userEmails.email,
                userName: schema.auditLogs.userName,
                ipAddress: schema.auditLogs.ipAddress,
                userAgent: schema.auditLogs.userAgent,
                details: schema.auditLogs.details,
                createdAt: schema.auditLogs.createdAt,
            })
            .from(schema.auditLogs)
            .leftJoin(schema.userEmails, eq(schema.auditLogs.userId, schema.userEmails.userId))
            .where(and(...conditions))
            .orderBy(desc(schema.auditLogs.createdAt))
            .limit(limit)
            .offset((page - 1) * limit);

        const [{ count }] = await dbClient
            .select({ count: sql<number>`count(*)` })
            .from(schema.auditLogs)
            .where(and(...conditions));

        return { logs, total: Number(count) };
    }

    /**
     * Delete audit logs based on time range
     */
    static async deleteLogs(dbClient: any, timeRange: string): Promise<number> {
        let cutoffDate: Date | null = null;
        const now = new Date();

        switch (timeRange) {
            case '24h':
                cutoffDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
                break;
            case '7d':
                cutoffDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
                break;
            case '15d':
                cutoffDate = new Date(now.getTime() - 15 * 24 * 60 * 60 * 1000);
                break;
            case '1m':
                cutoffDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
                break;
            case 'all':
                // Delete all logs
                cutoffDate = null;
                break;
            default:
                throw new Error(`Invalid time range: ${timeRange}`);
        }

        if (cutoffDate) {
            // Delete logs from the specified time range (newer than or equal to cutoff)
            const result = await dbClient
                .delete(schema.auditLogs)
                .where(gte(schema.auditLogs.createdAt, cutoffDate));

            return result.rowCount || 0;
        } else {
            // Delete all logs
            const result = await dbClient.delete(schema.auditLogs);
            return result.rowCount || 0;
        }
    }
}
