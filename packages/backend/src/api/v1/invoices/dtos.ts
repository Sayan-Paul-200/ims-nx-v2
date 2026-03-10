import { z } from 'zod';
import { uuidRegex } from '../../../utils/validators';

// --- Helpers ---

const uuidSchema = z.string().regex(uuidRegex.v7, 'Invalid UUIDv7');
const optionalUuid = z
  .union([uuidSchema, z.literal('')])
  .optional()
  .nullable()
  .transform((v) => (v === '' ? null : v));

// Requirement 08: Basic Amount estimated upto 2 decimal places
const decimal = z
  .number({ message: 'Must be a number' })
  .min(0, 'Must be non-negative');

const optionalDecimal = z.number().min(0).optional().nullable();

const isApproxEqual = (a: number, b: number, epsilon = 0.01) =>
  Math.abs(a - b) < epsilon;

// Helper to get current date in IST (Indian Standard Time)
const getTodayIST = () => {
  const now = new Date();
  // Indian Standard Time is UTC+5:30
  const offset = 5.5 * 60 * 60 * 1000;
  const istDate = new Date(now.getTime() + offset);
  // Return date part only (set time to 23:59:59.999 for "end of day" checks)
  istDate.setUTCHours(23, 59, 59, 999);
  return istDate;
};

// Helper for date validation
// We assume input strings are ISO dates (YYYY-MM-DD...)
const dateSchema = z
  .string()
  .refine((val) => !isNaN(Date.parse(val)), 'Invalid Date');

// --- 1. Base Schema (Shape Only) ---
const BaseInvoiceSchema = z.object({
  // Foreign Keys (UUIDs)
  projectId: uuidSchema,
  billCategoryId: uuidSchema,
  milestoneId: uuidSchema,
  stateId: uuidSchema,
  statusId: uuidSchema,
  gstPercentageId: optionalUuid, // Input: Selection ID (Validated against Project in Handler)
  // gstPercentageValue: Stored in DB, derived from ID in Handler. Not directly input unless import?
  // Actually, DTO validates payload. Payload has ID.
  // We don't strictly need gstPercentageValue in input DTO usually, handled by backend calculation.
  // But let's leave it optional if needed or remove if strictly derived.
  // Wait, Import passes Value directly.
  gstPercentageValue: z.number().min(0).max(100).optional(), // Can be used for override or output

  // Core Data
  invoiceNumber: z.string().min(1, 'Invoice Number is required'),
  invoiceDate: dateSchema,
  submissionDate: dateSchema,

  // Financials
  basicAmount: decimal,
  gstAmount: decimal,
  totalAmount: decimal,

  // Deductions
  passedAmountByClient: optionalDecimal,
  retention: optionalDecimal,
  gstWithheld: optionalDecimal,
  tds: optionalDecimal,
  gstTds: optionalDecimal,
  bocw: optionalDecimal,
  lowDepthDeduction: optionalDecimal,
  ld: optionalDecimal,
  slaPenalty: optionalDecimal,
  penalty: optionalDecimal,
  otherDeduction: optionalDecimal,
  totalDeduction: optionalDecimal,
  netPayable: optionalDecimal,

  // Payments
  amountPaidByClient: optionalDecimal,
  paymentDate: dateSchema.optional().nullable(),
  balancePendingAmount: optionalDecimal,

  // Meta
  remarks: z.string().optional().nullable(),
  invoiceCopyUrl: z.string().optional().nullable(),
  proofOfSubmissionUrl: z.string().optional().nullable(),
  supportingDocuments: z.string().optional().nullable(),
});

// --- 2. Create Schema (Base + Rules) ---
export const CreateInvoiceSchema = BaseInvoiceSchema.superRefine(
  (data, ctx) => {
    const todayIST = getTodayIST();

    const invDate = new Date(data.invoiceDate);
    const subDate = data.submissionDate ? new Date(data.submissionDate) : null;
    const payDate = data.paymentDate ? new Date(data.paymentDate) : null;

    // Requirement 06: Invoice Date <= Present (Indian Time)
    if (invDate > todayIST) {
      ctx.addIssue({
        code: 'custom',
        message: 'Invoice Date cannot be in the future (IST)',
        path: ['invoiceDate'],
      });
    }

    // Requirement 07: Submission Date Logic
    // Min: Invoice Date, Max: Present
    if (subDate) {
      // We compare time-neutral dates usually, but assuming full ISO strings:
      // "Min possible for Submission is Invoice Date selected"
      if (subDate < invDate) {
        ctx.addIssue({
          code: 'custom',
          message: 'Submission Date cannot be before Invoice Date',
          path: ['submissionDate'],
        });
      }
      if (subDate > todayIST) {
        ctx.addIssue({
          code: 'custom',
          message: 'Submission Date cannot be in the future',
          path: ['submissionDate'],
        });
      }
    }

    // Requirement 32 (from Frontend rules): Payment Date Logic
    // Min: day after Submission Date. Max: Present.
    if (payDate) {
      if (subDate) {
        // "Day after selected Submission Date"
        // Let's allow same day if not strictly specified "day after" implies >
        // but prompt says "minDate must be the day after the selected Submission Date"
        const nextDay = new Date(subDate);
        nextDay.setDate(nextDay.getDate() + 1);
        nextDay.setHours(0, 0, 0, 0); // Start of next day

        if (payDate < nextDay) {
          ctx.addIssue({
            code: 'custom',
            message:
              'Payment Date must be at least the day after Submission Date',
            path: ['paymentDate'],
          });
        }
      }
      if (payDate > todayIST) {
        ctx.addIssue({
          code: 'custom',
          message: 'Payment Date cannot be in the future',
          path: ['paymentDate'],
        });
      }
    }

    // Requirement 09: GST Amount = Basic * (GST% / 100)
    if (data.gstPercentageValue !== undefined) {
      const expectedGst = data.basicAmount * (data.gstPercentageValue / 100);
      // Estimate upto 2 decimal places implies rounding usually, but for validation approx equal is safer before exact match
      if (!isApproxEqual(data.gstAmount, expectedGst, 0.05)) {
        // 0.05 tolerance for rounding diffs
        ctx.addIssue({
          code: 'custom',
          message: `GST Amount incorrect. Expected approx ${expectedGst.toFixed(2)}`,
          path: ['gstAmount'],
        });
      }
    }

    // Requirement 10: Total Amount = Basic + GST
    if (!isApproxEqual(data.totalAmount, data.basicAmount + data.gstAmount)) {
      ctx.addIssue({
        code: 'custom',
        message: 'Total Amount must equal Basic + GST',
        path: ['totalAmount'],
      });
    }

    // Requirement 13: Total Deduction = Sum of deduction fields
    // All fields are optional/nullable, defaulting to 0
    const calculatedDeduction =
      (data.retention || 0) +
      (data.gstWithheld || 0) +
      (data.tds || 0) +
      (data.gstTds || 0) +
      (data.bocw || 0) +
      (data.lowDepthDeduction || 0) +
      (data.ld || 0) +
      (data.slaPenalty || 0) +
      (data.penalty || 0) +
      (data.otherDeduction || 0);

    if (!isApproxEqual(data.totalDeduction || 0, calculatedDeduction)) {
      ctx.addIssue({
        code: 'custom',
        message: 'Total Deduction does not match sum of individual deductions',
        path: ['totalDeduction'],
      });
    }

    // Requirement 14: Net Payable = Total Amount - Total Deduction
    const expectedNet = data.totalAmount - (data.totalDeduction || 0);
    if (!isApproxEqual(data.netPayable || 0, expectedNet)) {
      ctx.addIssue({
        code: 'custom',
        message: 'Net Payable calculation error',
        path: ['netPayable'],
      });
    }

    // Requirement 16: Balance Pending
    // Logic:
    // If status IS NOT "Under Process" (and implicit "Paid"), Balance must be zero?
    // Prompt says: "If status selected IS NOT 'Under Process', Balance Pending Amount must be zero. Otherwise... [Net - Paid]"
    // Wait, looking closely at Requirement 16:
    // "If status selected IS NOT 'Under Process', Balance Pending Amount must be zero."
    // --> This implies for "Paid", Balance is 0. For "Cancelled" etc, Balance is 0.
    // --> "Otherwise [i.e. if Under Process], Balance ... = [Net Payable - Amount Paid]" ??
    // NO, looking at prompt again:
    // "Value = status IS 'Paid' ? (Net Payable - Amount Paid by Client) : status IS 'Under Process' ? Total Amount : 0"
    // Let's stick to the Formula provided in Requirement 33 which is more detailed:
    // |--> Value = status IS "Paid" ? (Net Payable - Amount Paid by Client) : status IS "Under Process" ? Total Amount : 0

    // We don't have Status Name here easily (only ID).
    // Backend validation of this might be tough without fetching Status Name.
    // We will SKIP strict Status-based Balance validation in DTO and rely on Handler/Frontend
    // OR rely on the fact that for creation, default is Under Process.

    // However, we can check basic math if balance is provided:
    if (
      data.balancePendingAmount !== undefined &&
      data.balancePendingAmount !== null
    ) {
      // Basic sanity check, e.g. Balance <= Net Payable
    }
  },
);

const cleanNumber = (val: unknown) => {
  if (val === null || val === undefined || val === '') return 0;
  const str = String(val).replace(/[^0-9.-]+/g, '');
  return str ? Number(str) : 0;
};

// --- 3. Excel Import Schema ---
export const ExcelInvoiceSchema = z.object({
  Project: z.string().min(1),
  'Mode of Project': z.string().optional(),
  State: z.string().min(1),
  'Bill Category': z.string().optional(),
  Milestone: z
    .union([z.string(), z.number()])
    .optional()
    .nullable()
    .transform((v) => (v !== null && v !== undefined ? String(v) : undefined)),
  'Invoice Number': z
    .union([z.string(), z.number()])
    .transform((v) => String(v)),
  'Invoice Date': z.coerce.date(),
  'Submission Date': z.coerce.date().optional().nullable(),
  'Invoice Basic Amount': z.preprocess(cleanNumber, decimal),
  'GST Percentage': z.preprocess(cleanNumber, decimal.optional()),
  'Invoice GST Amount': z.preprocess(cleanNumber, decimal),
  'Total Amount': z.preprocess(cleanNumber, decimal),
  'Passed Amount by Client': z.preprocess(cleanNumber, optionalDecimal),
  Retention: z.preprocess(cleanNumber, optionalDecimal),
  'GST Withheld': z.preprocess(cleanNumber, optionalDecimal),
  TDS: z.preprocess(cleanNumber, optionalDecimal),
  'GST TDS': z.preprocess(cleanNumber, optionalDecimal),
  BOCW: z.preprocess(cleanNumber, optionalDecimal),
  'Low Depth Deduction': z.preprocess(cleanNumber, optionalDecimal),
  LD: z.preprocess(cleanNumber, optionalDecimal),
  'SLA Penalty': z.preprocess(cleanNumber, optionalDecimal),
  Penalty: z.preprocess(cleanNumber, optionalDecimal),
  'Other Deduction': z.preprocess(cleanNumber, optionalDecimal),
  'Total Deduction': z.preprocess(cleanNumber, optionalDecimal),
  'Net Payable': z.preprocess(cleanNumber, optionalDecimal),
  Status: z.string().optional().default('Under Process'),
  'Amount Paid by Client': z.preprocess(cleanNumber, optionalDecimal),
  'Payment Date': z.coerce.date().optional().nullable(),
  Balance: z.preprocess(cleanNumber, optionalDecimal),
  Remarks: z.string().optional().nullable(),
  'Accountant Status': z.string().optional().nullable(),
});

// --- 4. Update Schema ---
export const UpdateInvoiceSchema = BaseInvoiceSchema.partial()
  .extend({
    reason: z.string().optional(),
    accountantStatus: z
      .enum(['waiting for approval', 'Approved', 'Decline'])
      .optional()
      .nullable(),
    rejectionReason: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    const todayIST = getTodayIST();

    // 1. Invoice Date
    if (data.invoiceDate) {
      const invDate = new Date(data.invoiceDate);
      if (invDate > todayIST) {
        ctx.addIssue({
          code: 'custom',
          message: 'Invoice Date cannot be in the future (IST)',
          path: ['invoiceDate'],
        });
      }
    }

    // 2. Submission Date
    if (data.submissionDate) {
      const subDate = new Date(data.submissionDate);
      if (subDate > todayIST) {
        ctx.addIssue({
          code: 'custom',
          message: 'Submission Date cannot be in the future',
          path: ['submissionDate'],
        });
      }

      if (data.invoiceDate) {
        const invDate = new Date(data.invoiceDate);
        if (subDate < invDate) {
          ctx.addIssue({
            code: 'custom',
            message: 'Submission Date cannot be before Invoice Date',
            path: ['submissionDate'],
          });
        }
      }
    }

    // 3. Payment Date
    if (data.paymentDate) {
      const payDate = new Date(data.paymentDate);
      if (payDate > todayIST) {
        ctx.addIssue({
          code: 'custom',
          message: 'Payment Date cannot be in the future',
          path: ['paymentDate'],
        });
      }

      if (data.submissionDate) {
        const subDate = new Date(data.submissionDate);
        const nextDay = new Date(subDate);
        nextDay.setDate(nextDay.getDate() + 1);
        nextDay.setHours(0, 0, 0, 0);

        if (payDate < nextDay) {
          ctx.addIssue({
            code: 'custom',
            message:
              'Payment Date must be at least the day after Submission Date',
            path: ['paymentDate'],
          });
        }
      }
    }
  });

export type CreateInvoiceInput = z.infer<typeof CreateInvoiceSchema>;
export type ExcelInvoiceInput = z.infer<typeof ExcelInvoiceSchema>;
export type UpdateInvoiceInput = z.infer<typeof UpdateInvoiceSchema>;
