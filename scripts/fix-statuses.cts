import { drizzle } from 'drizzle-orm/postgres-js';
import { eq, inArray } from 'drizzle-orm';
import postgres from 'postgres';
import * as schema from '../libs/db/src/index';
import { join } from 'path';
import dotenv from 'dotenv';

// 1. Load Env
dotenv.config({ path: join(__dirname, '../config/.env.development') });

if (!process.env.POSTGRES_USER) {
    throw new Error('❌ Environment variables not loaded.');
}

const connectionString = `postgres://${process.env.POSTGRES_USER}:${process.env.POSTGRES_PASSWORD}@${process.env.POSTGRES_HOST}:${process.env.POSTGRES_PORT}/${process.env.POSTGRES_DATABASE}`;
const queryClient = postgres(connectionString, { max: 1 });
const db = drizzle(queryClient, { schema });

async function fixStatuses() {
    console.log('🔧 Starting Status Cleanup...');

    try {
        // 1. Get IDs of Valid Statuses
        const validNames = ["Paid", "Cancelled", "Under Process", "Credit Note Issued"];
        const validStatuses = await db.select().from(schema.invoiceStatuses).where(inArray(schema.invoiceStatuses.name, validNames));

        const paidStatus = validStatuses.find(s => s.name === 'Paid');
        const cancelledStatus = validStatuses.find(s => s.name === 'Cancelled');
        const underProcessStatus = validStatuses.find(s => s.name === 'Under Process');

        if (!paidStatus || !cancelledStatus || !underProcessStatus) {
            throw new Error("❌ Critical statuses (Paid, Cancelled, Under Process) missing in DB. Run seed first?");
        }

        console.log(`✅ Found Valid Statuses: Paid(${paidStatus.id}), Cancelled(${cancelledStatus.id}), Under Process(${underProcessStatus.id})`);

        // 2. Get IDs of Invalid Statuses
        const allStatuses = await db.select().from(schema.invoiceStatuses);
        const invalidStatuses = allStatuses.filter(s => !validNames.includes(s.name));

        if (invalidStatuses.length === 0) {
            console.log('✨ No invalid statuses found.');
            return;
        }

        console.log(`⚠️  Found ${invalidStatuses.length} invalid statuses:`, invalidStatuses.map(s => s.name));

        // 3. Migrate Invoices
        for (const invalid of invalidStatuses) {
            const name = invalid.name.toLowerCase();
            let targetStatusId = underProcessStatus.id;
            let targetAccountantStatus: "waiting for approval" | "Approved" | "Decline" | null = null;

            if (name === 'approved') {
                targetStatusId = paidStatus.id;
                targetAccountantStatus = 'Approved';
            } else if (name === 'decline' || name === 'declined') {
                targetStatusId = paidStatus.id; // Or Cancelled? User said "both ... coming under Paid" implies Paid + Decline?? 
                // Logic check: "Approved,Decline coming under Paid" -> yes, user wants them to be Paid status but with accountant flag.
                targetAccountantStatus = 'Decline';
            } else if (name === 'waiting for approval') {
                targetStatusId = paidStatus.id;
                targetAccountantStatus = 'waiting for approval';
            } else {
                // Unknown? Default to Under Process
                console.warn(`❓ Unknown status '${invalid.name}', defaulting to Under Process.`);
                targetStatusId = underProcessStatus.id;
            }

            console.log(`🔄 Migrating '${invalid.name}' -> Status: Paid (or UP), Accountant: ${targetAccountantStatus || 'null'}`);

            const result = await db.update(schema.invoices)
                .set({
                    statusId: targetStatusId,
                    accountantStatus: targetAccountantStatus
                })
                .where(eq(schema.invoices.statusId, invalid.id))
                .returning({ id: schema.invoices.id });

            console.log(`   -> Updated ${result.length} invoices.`);
        }

        // 4. Delete Invalid Statuses
        // Check if any invoices still point to them (safety)
        for (const invalid of invalidStatuses) {
            const remaining = await db.select().from(schema.invoices).where(eq(schema.invoices.statusId, invalid.id));
            if (remaining.length === 0) {
                await db.delete(schema.invoiceStatuses).where(eq(schema.invoiceStatuses.id, invalid.id));
                console.log(`🗑️  Deleted status: ${invalid.name}`);
            } else {
                console.error(`❌ Failed to migrate all invoices for ${invalid.name}. Skipping delete.`);
            }
        }

        console.log('✅ Cleanup Complete!');

    } catch (error) {
        console.error('❌ Error:', error);
    } finally {
        await queryClient.end();
    }
}

fixStatuses();
