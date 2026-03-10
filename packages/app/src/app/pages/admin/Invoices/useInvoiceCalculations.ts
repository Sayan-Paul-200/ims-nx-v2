import { useCallback } from 'react';
import { UseFormReturnType } from '@mantine/form';
import { FormValue } from '@components/FormComponents/FormModal';

// --- Helpers ---
const toFloat = (value: FormValue): number => {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') return parseFloat(value) || 0;
  return 0;
};

// Strict 2 decimal place rounding
const toFixed2 = (num: number): number => {
  return Math.round((num + Number.EPSILON) * 100) / 100;
};

const parseGst = (value: FormValue): number => {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    // Handle "18%", "18", "0.18"
    const cleaned = value.replace(/[%]/g, '').trim();
    const num = parseFloat(cleaned);

    // If we receive "18.00" (string) from dropdown, treat as percentage (18/100)
    // If we receive "0.18" (less common in UI selection but possible), handle it.
    // Usually GST is > 1 in UI labels (5, 12, 18, 28).
    return isNaN(num) ? 0 : num > 1 ? num / 100 : num;
  }
  return 0;
};

export const useInvoiceCalculations = () => {
  const calculateInvoiceValues = useCallback(
    (
      values: Record<string, FormValue>,
      form: UseFormReturnType<Record<string, FormValue>>,
    ) => {
      const statusLabel = values.status as string; // Label: 'Paid', 'Under Process', etc.

      // --- Auto-Clear Logic ---
      // Rule: If status is changed from 'Paid' to anything else, clear deductions & payment info
      if (statusLabel !== 'Paid') {
        const paidOnlyFields = [
          'passedAmountByClient',
          'retention',
          'gstWithheld',
          'tds',
          'gstTds',
          'bocw',
          'lowDepthDeduction',
          'ld',
          'slaPenalty',
          'penalty',
          'otherDeduction',
          'otherDeductionDescription',
          'amountPaidByClient',
          'paymentDate',
        ];

        paidOnlyFields.forEach((field) => {
          const currentVal = values[field];
          if (field === 'otherDeductionDescription') {
            if (currentVal && currentVal !== '') form.setFieldValue(field, '');
          } else if (field === 'paymentDate') {
            if (currentVal !== null) form.setFieldValue(field, null);
          } else {
            // Numbers
            if (currentVal !== 0 && currentVal !== '0' && currentVal !== 0.0) {
              form.setFieldValue(field, 0);
            }
          }
        });
      }

      // 1. Basic & GST
      const basicAmount = toFloat(values.basicAmount); // Updated key from invoiceBasicAmount to basicAmount to match DTO
      const gstRate = parseGst(values.gstPercentageApplicable);

      // Rule 09: GST Amount = Basic * (GST% / 100)
      const gstAmount = toFixed2(basicAmount * gstRate);

      // Rule 10: Total Amount = Basic + GST
      const totalAmount = toFixed2(basicAmount + gstAmount);

      // Update Form if changed (Prevent Loops)
      if (toFloat(values.gstAmount) !== gstAmount)
        form.setFieldValue('gstAmount', gstAmount);
      if (toFloat(values.totalAmount) !== totalAmount)
        form.setFieldValue('totalAmount', totalAmount);

      // 2. Deductions (Rule 13)
      // Rule 29: Total Deduction = Sum of all fields
      const deductionFields = [
        'retention',
        'gstWithheld',
        'tds',
        'gstTds',
        'bocw',
        'lowDepthDeduction',
        'ld',
        'slaPenalty',
        'penalty',
        'otherDeduction',
      ];

      const totalDeduction = toFixed2(
        deductionFields.reduce((sum, field) => sum + toFloat(values[field]), 0),
      );

      if (toFloat(values.totalDeduction) !== totalDeduction) {
        form.setFieldValue('totalDeduction', totalDeduction);
      }

      // 3. Net Payable (Rule 14)
      // Net Payable = Total Amount - Total Deduction
      const netPayable = toFixed2(totalAmount - totalDeduction);

      if (toFloat(values.netPayable) !== netPayable) {
        form.setFieldValue('netPayable', netPayable);
      }

      // 4. Balance Pending (Rule 16 & 33)
      const amountPaid = toFloat(values.amountPaidByClient);

      // Balance = Net Payable - Amount Paid by Client
      let balance = toFixed2(netPayable - amountPaid);

      if (statusLabel === 'Credit Note Issued' || statusLabel === 'Cancelled') {
        balance = 0;
      }

      if (toFloat(values.balancePendingAmount) !== balance) {
        form.setFieldValue('balancePendingAmount', balance);
      }
    },
    [],
  );

  return { calculateInvoiceValues };
};
