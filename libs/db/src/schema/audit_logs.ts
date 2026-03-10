import { pgTable, uuid, text, timestamp, jsonb } from 'drizzle-orm/pg-core';
import { users } from './users'; // Assuming auth.ts exports users table

export const auditLogs = pgTable('audit_logs', {
    id: uuid('id').defaultRandom().primaryKey(),
    action: text('action').notNull(), // CREATE, UPDATE, DELETE, LOGIN, etc.
    entity: text('entity').notNull(), // INVOICE, USER, PROJECT, etc.
    entityId: text('entity_id'), // ID of the affected entity (can be null for general actions)
    details: jsonb('details'), // JSON storage for changes or extra info
    userId: uuid('user_id').references(() => users.id), // Link to user if available
    userEmail: text('user_email'), // Snapshot incase user is deleted
    userName: text('user_name'), // Snapshot
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
});
