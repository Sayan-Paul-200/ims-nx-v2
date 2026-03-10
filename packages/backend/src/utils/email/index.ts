import nodemailer from 'nodemailer';
import mustache from 'mustache';
import { z } from 'zod';
import { readFileSync } from 'fs';
import { join } from 'path';

// --- 1. Constants & Config ---
const ASSETS_PATH = join(__dirname, '../../assets/email');
const FROM_EMAIL = process.env.SMTP_FROM || 'no-reply@invoice-system.local';

// BullMQ/Redis removed for local execution
// const redisConfig = {
//   host: process.env.REDIS_HOST || 'localhost',
//   port: parseInt(process.env.REDIS_PORT || '6379', 10),
//   password: process.env.REDIS_PASSWORD || undefined,
//   maxRetriesPerRequest: null, // Required by BullMQ
// };

// --- 2. Template Definitions ---
type EmailTemplateData = {
  html: string;
  text: string;
  validator: z.ZodType;
};

export const emailTemplates = {
  userCredentials: {
    html: readFileSync(join(ASSETS_PATH, 'user-credentials.html'), 'utf-8'),
    text: readFileSync(join(ASSETS_PATH, 'user-credentials.txt'), 'utf-8'),
    validator: z.object({
      recipientName: z.string().min(1),
      emailTo: z.string().email(),
      password: z.string().min(1),
      loginLink: z.string().url(),
    }),
  } satisfies EmailTemplateData,

  paidInvoiceAccountant: {
    html: readFileSync(
      join(ASSETS_PATH, 'paid-invoice-accountant.html'),
      'utf-8',
    ),
    text: readFileSync(
      join(ASSETS_PATH, 'paid-invoice-accountant.txt'),
      'utf-8',
    ),
    validator: z.object({
      recipientName: z.string(),
      actionByUserName: z.string(),
      actionByUserEmail: z.string(),
      invoiceNumber: z.string(),
      projectName: z.string(),
      invoiceDate: z.string(),
      totalAmount: z.string(),
      actionDate: z.string(),
      invoiceId: z.string(),
    }),
  } satisfies EmailTemplateData,

  bulkImportReport: {
    html: readFileSync(join(ASSETS_PATH, 'bulk-import-report.html'), 'utf-8'),
    text: readFileSync(join(ASSETS_PATH, 'bulk-import-report.txt'), 'utf-8'),
    validator: z.object({
      recipientName: z.string(),
      actionByUserName: z.string(),
      actionByUserEmail: z.string(),
      totalPaidInvoices: z.number(),
      actionDate: z.string(),
    }),
  } satisfies EmailTemplateData,

  resetPassword: {
    html: readFileSync(join(ASSETS_PATH, 'reset-password.html'), 'utf-8'),
    text: readFileSync(join(ASSETS_PATH, 'reset-password.txt'), 'utf-8'),
    validator: z.object({
      recipientName: z.string(),
      resetLink: z.string(),
    }),
  } satisfies EmailTemplateData,

  accountantApproved: {
    html: readFileSync(join(ASSETS_PATH, 'accountant-approved.html'), 'utf-8'),
    text: readFileSync(join(ASSETS_PATH, 'accountant-approved.txt'), 'utf-8'),
    validator: z.object({
      recipientName: z.string(),
      invoiceNumber: z.string(),
      projectName: z.string(),
      totalAmount: z.string(),
      actionByUserName: z.string(),
      actionDate: z.string(),
    }),
  } satisfies EmailTemplateData,

  accountantDeclined: {
    html: readFileSync(join(ASSETS_PATH, 'accountant-declined.html'), 'utf-8'),
    text: readFileSync(join(ASSETS_PATH, 'accountant-declined.txt'), 'utf-8'),
    validator: z.object({
      recipientName: z.string(),
      invoiceNumber: z.string(),
      projectName: z.string(),
      totalAmount: z.string(),
      actionByUserName: z.string(),
      actionDate: z.string(),
      rejectionReason: z.string().optional(),
    }),
  } satisfies EmailTemplateData,
};

export type EmailTemplateKey = keyof typeof emailTemplates;

// --- 3. Transporter Setup ---
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const smtpConfig: any = {
  host: process.env.SMTP_HOST || 'localhost',
  port: parseInt(process.env.SMTP_PORT || '2525'),
  secure: process.env.SMTP_SECURE === 'true',
  tls: {
    rejectUnauthorized: false,
    minVersion: 'TLSv1.2',
  },
  family: 4, // Force IPv4
  // Timeout settings to prevent indefinite hangs
  connectionTimeout: 10000,
  greetingTimeout: 10000,
  socketTimeout: 10000,
  // Ensure we don't try to use IPv6 if IPv4 is available
  dnsTimeout: 5000,
};

if (process.env.SMTP_USER) {
  smtpConfig.auth = {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS || '',
  };
}

const transporter = nodemailer.createTransport(smtpConfig);

// --- 4. Queue Setup (Mocked) ---
// export const emailQueue = new Queue('email-queue', { connection: redisConfig });

// --- 5. Internal Sender (Processor) ---
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const processEmailJob = async (job: { id: string; data: any }) => {
  const { recipient, subject, template, data } = job.data;

  try {
    const emailTemplate = emailTemplates[template as EmailTemplateKey];
    if (!emailTemplate) throw new Error(`Template ${template} not found`);

    // Validate Data (Double check, though sender validates too)
    const validation = emailTemplate.validator.safeParse(data);
    if (!validation.success) {
      console.error(`[Job ${job.id}] Validation Failed:`, validation.error);
      return; // Fail silently or throw? Throwing retries.
    }
    const validatedData = validation.data;

    // Common Data
    const view = {
      ...validatedData,
      year: new Date().getFullYear(),
    };

    // Render
    const html = mustache.render(emailTemplate.html, view);
    const text = mustache.render(emailTemplate.text, view);

    // [DEBUG] Log Configuration (Masking Password)
    console.log(
      `[Email Debug] ------------------------------------------------`,
    );
    console.log(`[Email Debug] Preparing to send to: ${recipient}`);
    console.log(
      `[Email Debug] SMTP Config: Host=${process.env.SMTP_HOST}, Port=${process.env.SMTP_PORT}, Secure=${process.env.SMTP_SECURE}`,
    );
    console.log(`[Email Debug] Auth User: ${process.env.SMTP_USER || 'None'}`);

    // Send
    console.time(`Email-Send-${recipient}`);
    const info = await transporter.sendMail({
      from: FROM_EMAIL,
      to: recipient,
      subject,
      html,
      text,
    });
    console.timeEnd(`Email-Send-${recipient}`);

    console.log(
      `📧 [Job ${job.id}] Email sent to ${recipient}: ${info.messageId}`,
    );
    return info;
  } catch (error) {
    console.error(`❌ [Job ${job.id}] Failed to send email:`, error);
    throw error; // Trigger retry
  }
};

// --- 6. Worker Setup (Removed) ---
/*
const worker = new Worker('email-queue', processEmailJob, {
  connection: redisConfig,
  concurrency: 5, // Process 5 emails concurrently
});

worker.on('completed', (job) => {
  console.log(`✅ Job ${job.id} completed`);
});

worker.on('failed', (job, err) => {
  console.error(`❌ Job ${job?.id} failed:`, err);
});
*/

console.log('📬 Email Worker Started (Direct Async Mode)');

// --- 7. Public API (Enqueue) ---
export const sendEmail = async <T extends EmailTemplateKey>(
  recipient: string,
  subject: string,
  template: T,
  data: z.infer<(typeof emailTemplates)[T]['validator']>,
) => {
  try {
    const emailTemplate = emailTemplates[template];
    if (!emailTemplate) throw new Error(`Template ${template} not found`);

    // Validate Data before Enqueue
    const validation = emailTemplate.validator.safeParse(data);
    if (!validation.success) {
      console.error('Email Data Validation Failed (Active):', validation.error);
      return false;
    }

    // Direct async execution instead of enqueuing to Redis
    processEmailJob({
      id: `local-${Date.now()}`,
      data: {
        recipient,
        subject,
        template,
        data: validation.data,
      },
    }).catch((e) =>
      console.error('❌ Failed to process email job asynchronously:', e),
    );

    return true;
  } catch (error) {
    console.error('❌ Failed to enqueue email:', error);
    return false;
  }
};
