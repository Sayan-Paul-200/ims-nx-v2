import { pgTable, uuid, varchar, timestamp } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './users';

export const passwordResetTokens = pgTable('password_reset_tokens', {
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    userId: uuid('user_id')
        .references(() => users.id, { onDelete: 'cascade' })
        .notNull(),
    token: varchar('token', { length: 255 }).notNull().unique(), // Using varchar for flexibility if we change token format
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
