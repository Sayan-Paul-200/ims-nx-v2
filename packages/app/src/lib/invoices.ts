export interface Invoice {
  id?: string;
  slNo?: number;
  project: string;
  modeOfProject: string;
  state: string;
  billCategory: string;
  milestone: string;
  invoiceNumber: string;
  invoiceDate: string;
  submissionDate: string;
  basicAmount: number;
  gstPercentageApplicable: string;
  gstAmount: number;
  totalAmount: number;
  passedAmountByClient: number;
  retention: number;
  gstWithheld: number;
  tds: number;
  gstTds: number;
  bocw: number;
  lowDepthDeduction: number;
  ld: number;
  slaPenalty: number;
  penalty: number;
  otherDeduction: number;
  totalDeduction: number;
  netPayable: number;
  status: string;
  amountPaidByClient: number;
  paymentDate: string;
  balancePendingAmount: number;
  remarks: string;
  accountantStatus?: 'waiting for approval' | 'Approved' | 'Decline' | null;
  accountantActionAt?: string | null;
  accountantActionBy?: string | null;
  accountantActionByName?: string | null;
  accountantActionByAvatar?: string | null;
  rejectionReason?: string | null;

  // API/DB Fields
  projectId?: string;
  projectName?: string;
  statusId?: string;
  stateId?: string;
  billCategoryId?: string;
  milestoneId?: string;
  gstPercentageId?: string;
  createdById?: string;
  createdAt?: string;
  updatedAt?: string;
  invoiceCopyUrl?: string; // URL path from storage
  proofOfSubmissionUrl?: string; // URL path from storage
  supportingDocuments?: string; // URL path from storage
  modeId?: string; // Mode of project ID (from API)
  otherDeductionDescription?: string; // Description for other deductions
}

export const DUMMY_INVOICES: Invoice[] = [
  // ... (You can keep existing dummy data, just ensure code handles missing ID)
  {
    slNo: 1,
    id: 'dummy-1',
    project: 'NFS',
    // ... rest of fields
    modeOfProject: 'Back To Back',
    state: 'West Bengal',
    billCategory: 'Service',
    milestone: '60%',
    invoiceNumber: '12355',
    invoiceDate: '30 Jun 25',
    submissionDate: '1 Jul 25',
    basicAmount: 999999,
    gstPercentageApplicable: '18%',
    gstAmount: 179999.82,
    totalAmount: 1179998.82,
    passedAmountByClient: 1179998.82,
    retention: 50000,
    gstWithheld: 179999.82,
    tds: 19999.98,
    gstTds: 3599.9964,
    bocw: 11799.9882,
    lowDepthDeduction: 5685,
    ld: 149999.85,
    slaPenalty: 0,
    penalty: 0,
    otherDeduction: 0,
    totalDeduction: 241084.8146,
    netPayable: 938914.0054,
    status: 'Paid',
    amountPaidByClient: 938914.0054,
    paymentDate: '10 Jul 25',
    balancePendingAmount: 0,
    remarks: '',
  },
];
