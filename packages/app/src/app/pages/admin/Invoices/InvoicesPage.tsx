import { useMemo, useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom'; // Added
import { Stack, Paper, Group, Button, LoadingOverlay, FileButton, Modal, Text, Pagination, Progress, ScrollArea, List, ThemeIcon, Box, TextInput, ActionIcon } from '@mantine/core'; // Added Modal, Text, Pagination, Progress, ScrollArea
import { useDisclosure, useMediaQuery, useDebouncedValue } from '@mantine/hooks';
import { UseFormReturnType } from '@mantine/form';
import { IconPlus, IconTrash, IconCheck, IconX, IconDownload, IconSearch, IconFolderSymlink, IconExternalLink } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { utils, writeFile, read } from 'xlsx';
import { formatDateToDisplay } from '@lib/date';

import { axios, isCancel } from '@lib/axios';
import { Invoice } from '@lib/invoices';
import { InvoiceTable } from '@components/default/InvoiceTable';
import { DashboardFilters, FilterState } from '@components/dashboard/DashboardFilters';
import { InvoiceFormModal, FormField, FormValue } from '@components/FormComponents/InvoiceFormModal';
import { InvoicePopup } from '@components/default/InvoicePopup';
import { useInvoiceCalculations } from './useInvoiceCalculations';
import { useAppState } from '@lib/appState';
import { getFileUrl } from '../../../utils/urlUtils';
import { useMasterData } from '../../../context/MasterDataContext';

// --- Types ---


const InvoicesPage = () => {
  // --- Data State ---
  const [allInvoices, setAllInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedRows, setSelectedRows] = useState<string[]>([]);
  const isMobile = useMediaQuery('(max-width: 768px)');

  // --- Filter State (Moved up for initialization dependence) ---
  const [searchParams, setSearchParams] = useSearchParams();

  // Pagination State - Initialize from URL
  const [activePage, setPage] = useState(() => {
    const pageParam = searchParams.get('page');
    return pageParam ? parseInt(pageParam, 10) : 1;
  });
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);

  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);
  const [viewingInvoice, setViewingInvoice] = useState<Invoice | null>(null);
  const [viewModalOpened, { open: openViewModal, close: closeViewModal }] = useDisclosure(false);

  // --- Delete Modal State ---
  const [deleteModalOpened, { open: openDeleteModal, close: closeDeleteModal }] = useDisclosure(false);
  const [invoiceToDelete, setInvoiceToDelete] = useState<Invoice | null>(null);

  // --- Master Data Options ---
  const {
    projects,
    states,
    statuses,
    billCategories: categories,
    milestones,
    gstPercentages: gstPercs,
    projectModes
  } = useMasterData();

  // --- Modal & Logic ---
  const [modalOpened, { open: openModal, close: closeModal }] = useDisclosure(false);
  const [submitting, setSubmitting] = useState(false);
  const { calculateInvoiceValues } = useInvoiceCalculations();

  const [filters, setFilters] = useState<FilterState>({
    project: null, state: null, status: null, billCategory: null, dateRange: [null, null], dateType: 'invoiceDate'
  });

  // --- Search State ---
  const [searchValue, setSearchValue] = useState('');
  const [debouncedSearch] = useDebouncedValue(searchValue, 500);

  // --- Import State ---
  const [importModalOpened, { open: openImportModal, close: closeImportModal }] = useDisclosure(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState({ current: 0, total: 0, success: 0, failed: 0 });
  const [importLogs, setImportLogs] = useState<{ type: 'success' | 'error', message: string, row?: number }[]>([]);
  const cancelImportRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  // --- Export State ---
  const [exportModalOpened, { open: openExportModal, close: closeExportModal }] = useDisclosure(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState({ current: 0, total: 0 });
  const cancelExportRef = useRef(false);

  // --- Bulk Delete State ---
  const [bulkDeleteModalOpened, { open: openBulkDeleteModal, close: closeBulkDeleteModal }] = useDisclosure(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [deleteProgress, setDeleteProgress] = useState({ current: 0, total: 0, success: 0, failed: 0 });
  const [deleteLogs, setDeleteLogs] = useState<{ type: 'success' | 'error', message: string, id?: string, invoiceNumber?: string }[]>([]);
  const cancelDeleteRef = useRef(false);

  // --- Confirmation Modal State ---
  const [confirmModalOpened, { open: openConfirmModal, close: closeConfirmModal }] = useDisclosure(false);
  const [confirmDeleteMode, setConfirmDeleteMode] = useState<'selected' | 'all'>('selected');

  // --- Parse URL Params ---
  const [isInit, setIsInit] = useState(false);

  // --- User Role & Read-Only Logic ---
  const { role } = useAppState();
  const isManager = role === 'manager';
  const readOnly = isManager;

  // --- Parse URL Params & Fetch Data ---
  useEffect(() => {
    const newFilters: FilterState = {
      project: searchParams.get('project') || null,
      state: searchParams.get('state') || null,
      status: searchParams.get('status') || null,
      billCategory: searchParams.get('category') || null,
      dateRange: [
        searchParams.get('start') ? new Date(searchParams.get('start') as string) : null,
        searchParams.get('end') ? new Date(searchParams.get('end') as string) : null
      ],
      dateType: (searchParams.get('dateType') as FilterState['dateType']) || 'invoiceDate'
    };

    // Check if ACTUAL filters changed (ignoring page)
    const filtersChanged =
      newFilters.project !== filters.project ||
      newFilters.state !== filters.state ||
      newFilters.status !== filters.status ||
      newFilters.billCategory !== filters.billCategory ||
      newFilters.dateType !== filters.dateType ||
      newFilters.dateRange[0]?.getTime() !== filters.dateRange[0]?.getTime() ||
      newFilters.dateRange[1]?.getTime() !== filters.dateRange[1]?.getTime();

    const pageParam = searchParams.get('page');
    const newPage = pageParam ? parseInt(pageParam, 10) : 1;

    if (filtersChanged) {
      setFilters(prev => ({ ...prev, ...newFilters }));
      setPage(1);
      fetchData(1); // Fetch Page 1 on Filter Change
    } else if (newPage !== activePage) {
      setPage(newPage);
      fetchData(newPage); // Fetch New Page on Navigation
    } else if (debouncedSearch !== searchParams.get('search') && (debouncedSearch.length >= 3 || debouncedSearch.length === 0)) {
      // Trigger search if changed and meets criteria (>=3 chars or cleared)
      // Note: We don't fetch here directly because we want to update URL first, which triggers this effect again?
      // Actually, let's just fetch. Or better, update URL params to keep state in sync.
      // But adding search to URL params might be noisy. Let's keep it simple and just fetch.
      fetchData(1);
    } else if (!isInit) {
      // Initial Load: Fetch current page if filters match default/current
      fetchData(newPage);
      setIsInit(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, debouncedSearch]);

  const urlSortBy = (searchParams.get('sort-by') || null) as keyof Invoice | null;

  // --- 1. Fetch Master Data & Invoices ---
  // --- 1. Fetch Master Data & Invoices ---
  const fetchData = async (pageOverride?: number) => {
    setLoading(true);
    const pageToFetch = typeof pageOverride === 'number' ? pageOverride : activePage;

    try {
      // Master Data is now handled by Context

      // 2. Build Query Params
      const params: Record<string, unknown> = {
        page: pageToFetch,
        limit: 20,
      };

      if (searchParams.get('project')) params.projectId = projects.find(p => p.label === searchParams.get('project'))?.value;
      if (searchParams.get('status')) params.statusId = statuses.find(s => s.label === searchParams.get('status'))?.value;
      if (searchParams.get('state')) params.stateId = states.find(s => s.label === searchParams.get('state'))?.value;
      if (searchParams.get('category')) params.billCategoryId = categories.find(c => c.label === searchParams.get('category'))?.value;
      if (searchParams.get('start')) params.from = searchParams.get('start');
      if (searchParams.get('end')) params.to = searchParams.get('end');
      if (searchParams.get('dateType')) params.dateType = searchParams.get('dateType');

      // Search Param
      if (debouncedSearch && debouncedSearch.length >= 3) {
        params.search = debouncedSearch;
      }

      // 3. Fetch Invoices
      const invRes = await axios.get('/api/v1/invoices', { params });

      // Set Invoices & Pagination
      setAllInvoices(invRes.data.data || []);
      if (invRes.data.meta) {
        setTotalPages(invRes.data.meta.totalPages);
        setTotalRecords(invRes.data.meta.total || 0);
      }

      return true; // Success

    } catch (error) {
      console.error(error);
      notifications.show({ title: 'Error', message: 'Failed to load data. Please check your connection.', color: 'red' });
      return false; // Failed
    } finally {
      setLoading(false);
    }
  };

  // New Handler: Updates URL instead of direct state
  const handleFilterUpdate = (newFilters: FilterState) => {
    setSearchParams(prev => {
      if (newFilters.project) prev.set('project', newFilters.project); else prev.delete('project');
      if (newFilters.state) prev.set('state', newFilters.state); else prev.delete('state');
      if (newFilters.status) prev.set('status', newFilters.status); else prev.delete('status');
      if (newFilters.billCategory) prev.set('category', newFilters.billCategory); else prev.delete('category');

      if (newFilters.dateRange[0]) prev.set('start', newFilters.dateRange[0].toISOString()); else prev.delete('start');
      if (newFilters.dateRange[1]) prev.set('end', newFilters.dateRange[1].toISOString()); else prev.delete('end');

      if (newFilters.dateType) prev.set('dateType', newFilters.dateType); else prev.delete('dateType');

      prev.set('page', '1'); // Always reset to page 1 on filter change
      return prev;
    });
  };

  // New Handler for Pagination
  const handlePageChange = (newPage: number) => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setSearchParams(prev => {
      prev.set('page', newPage.toString());
      return prev;
    });
  };

  // --- 2. Form Submission ---
  const handleSaveInvoice = async (values: Record<string, FormValue>) => {
    setSubmitting(true);
    try {
      const processedValues = { ...values };
      const fileKeys = ['invoiceCopy', 'proofOfSubmission'];

      // Upload Files first
      for (const key of fileKeys) {
        if (processedValues[key] instanceof File) {
          const formData = new FormData();
          formData.append('file', processedValues[key]);
          const uploadRes = await axios.post('/api/v1/storage/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } });

          const urlKey = key === 'invoiceCopy' ? 'invoiceCopyUrl' : 'proofOfSubmissionUrl';

          processedValues[urlKey] = uploadRes.data.url;
        }
      }

      // Handle Supporting Documents Table
      if (processedValues.supportingDocuments) {
          const docs: unknown[] = Array.isArray(processedValues.supportingDocuments) ? (processedValues.supportingDocuments as unknown[]) : [];
          const finalDocs: { documentType: string; url: string; name: string }[] = [];

          for (const rawItem of docs) {
              const item = rawItem as Record<string, unknown>;
              let fileUrl = '';
              if (item?.file instanceof File) {
                  const formData = new FormData();
                  formData.append('file', item.file);
                  const uploadRes = await axios.post('/api/v1/storage/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
                  fileUrl = uploadRes.data.url;
              } else if (typeof item?.url === 'string' && item.url) {
                  fileUrl = item.url;
              } else if (typeof rawItem === 'string') {
                  fileUrl = rawItem; // Fallback
              } else if (typeof item?.file === 'string') {
                  fileUrl = item.file;
              }
              if (fileUrl) {
                  finalDocs.push({ documentType: (item?.type as string) || 'Other', url: fileUrl, name: (item?.name as string) || 'Document' });
              }
          }
          processedValues.supportingDocuments = JSON.stringify(finalDocs);
      }

      // Prepare Payload
      const payload = {
        ...processedValues,
        gstPercentageValue: parseFloat(gstPercs.find(g => g.value === values.gstPercentageApplicable)?.raw || '0'),
        gstPercentageId: values.gstPercentageApplicable,
        invoiceCopyUrl: processedValues.invoiceCopyUrl || (editingInvoice?.invoiceCopyUrl),
        proofOfSubmissionUrl: processedValues.proofOfSubmissionUrl || (editingInvoice?.proofOfSubmissionUrl),
      };

      if (editingInvoice) {
        await axios.patch(`/api/v1/invoices/${editingInvoice.id}`, payload);
        notifications.show({ title: 'Success', message: 'Invoice updated', color: 'green' });
      } else {
        await axios.post('/api/v1/invoices', payload);
        notifications.show({ title: 'Success', message: 'Invoice created', color: 'green' });
      }

      fetchData();
      closeModal();
    } catch (error: unknown) {
      console.error(error);
      const axiosError = error as { response?: { data?: { errors?: { message: string }[]; error?: string } } };
      const errors = axiosError.response?.data?.errors;
      const message = Array.isArray(errors) ? (
        <ul style={{ paddingLeft: '1rem', margin: 0 }}>
          {errors.map((err: { message: string }, idx: number) => (
            <li key={idx}>{err.message}</li>
          ))}
        </ul>
      ) : (
        axiosError.response?.data?.error || 'Operation failed'
      );

      notifications.show({ title: 'Error', message: message, color: 'red', autoClose: 5000 });
    } finally {
      setSubmitting(false);
    }
  };

  // --- 3. Excel Import Logic ---
  // Refs instantiated above

  const handleDownloadTemplate = () => {
    // Columns MUST exactly match import expectations
    const dummyRows = [
      {
        "Project": "NFS",
        "Mode of Project": "Direct",
        "State": "Assam",
        "Bill Category": "Supply",
        "Milestone": "100%",
        "Invoice Number": "INV-129",
        "Invoice Date": "15/01/2026",
        "Submission Date": "18/01/2026",
        "Invoice Basic Amount": 10000000,
        "GST Percentage": "18%",
        "Invoice GST Amount": 1800002.36,
        "Total Amount": 11800002.36,
        "Passed Amount By Client": 0,
        "Retention": 0,
        "GST Withheld": 0,
        "TDS": 0,
        "GST TDS": 0,
        "BOCW": 0,
        "Low Depth Deduction": 0,
        "LD": 0,
        "SLA Penalty": 0,
        "Penalty": 0,
        "Other Deduction": 0,
        "Total Deduction": 0,
        "Net Payable": 11800002.36,
        "Status": "Under Process",
        "Amount Paid By Client": 0,
        "Payment Date": "",
        "Balance": 11800002.36,
        "Remarks": "Hello 129",

      },
      {
        "Project": "STP",
        "Mode of Project": "Direct",
        "State": "Gujarat",
        "Bill Category": "Restoration Service",
        "Milestone": "100%",
        "Invoice Number": "INV-245",
        "Invoice Date": "05/02/2026",
        "Submission Date": "07/02/2026",
        "Invoice Basic Amount": 5000000,
        "GST Percentage": "18%",
        "Invoice GST Amount": 900000,
        "Total Amount": 5900000,
        "Passed Amount By Client": 5900000,
        "Retention": 200000,
        "GST Withheld": 90000,
        "TDS": 50000,
        "GST TDS": 90000,
        "BOCW": 59000,
        "Low Depth Deduction": 0,
        "LD": 0,
        "SLA Penalty": 0,
        "Penalty": 0,
        "Other Deduction": 0,
        "Total Deduction": 489000,
        "Net Payable": 5411000,
        "Status": "Paid",
        "Amount Paid By Client": 5411000,
        "Payment Date": "01/03/2026",
        "Balance": 0,
        "Remarks": "Service invoice",

      }
    ];

    const worksheet = utils.json_to_sheet(dummyRows);

    // Column width for readability
    worksheet["!cols"] = Object.keys(dummyRows[0]).map(() => ({ wch: 22 }));

    const workbook = utils.book_new();
    utils.book_append_sheet(workbook, worksheet, "Invoice Import Template");

    writeFile(workbook, "Invoice_Import_Template.xlsx");
  };

  const handleCancelImport = () => {
    cancelImportRef.current = true;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    notifications.show({ title: 'Cancelling...', message: 'Import operation aborted.', color: 'orange' });
  };

  const handleImportExcel = async (file: File | null) => {
    if (!file) return;

    // Reset State
    setImportLogs([]);
    setImportProgress({ current: 0, total: 0, success: 0, failed: 0 });
    setIsImporting(true);
    cancelImportRef.current = false; // Reset cancel flag
    openImportModal();

    try {
      const data = await file.arrayBuffer();
      const workbook = read(data, { cellDates: true });
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];
      const rawData = utils.sheet_to_json(worksheet, { defval: null });

      if (rawData.length === 0) {
        setImportLogs([{ type: 'error', message: 'The Excel file is empty.' }]);
        setIsImporting(false);
        return;
      }

      setImportProgress(prev => ({ ...prev, total: rawData.length }));

      // Helper: Parse DD/MM/YYYY strings manually
      const parseExcelDate = (val: unknown): unknown => {
        if (typeof val === 'string' && /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(val)) {
          const [day, month, year] = val.split('/').map(Number);
          return new Date(Date.UTC(year, month - 1, day));
        }
        return val;
      };

      // Process Data Mapping
      const mappedData = (rawData as Record<string, unknown>[]).map((row: Record<string, unknown>, index: number) => {
        const newRow: Record<string, unknown> = { ...row };
        // Map "Passed Amount By Client" -> "Passed Amount by Client"
        if (newRow['Passed Amount By Client'] !== undefined) {
          newRow['Passed Amount by Client'] = newRow['Passed Amount By Client'];
          delete newRow['Passed Amount By Client'];
        }
        // Map "Amount Paid By Client" -> "Amount Paid by Client"
        if (newRow['Amount Paid By Client'] !== undefined) {
          newRow['Amount Paid by Client'] = newRow['Amount Paid By Client'];
          delete newRow['Amount Paid By Client'];
        }
        // Standardize Dates
        if (newRow['Invoice Date']) newRow['Invoice Date'] = parseExcelDate(newRow['Invoice Date']);
        if (newRow['Submission Date']) newRow['Submission Date'] = parseExcelDate(newRow['Submission Date']);
        if (newRow['Payment Date']) newRow['Payment Date'] = parseExcelDate(newRow['Payment Date']);

        if (newRow['Accountant Status'] === 'Wait for Approval') {
          newRow['Accountant Status'] = 'waiting for approval';
        }

        // Attach original row number for logging (Excel is 1-indexed, header is row 1, so data starts row 2. index 0 is row 2)
        newRow._excelRowNum = index + 2;

        // Recalculate Total Deduction (Ignore Excel value)
        const deductionFields = [
          'Retention', 'GST Withheld', 'TDS', 'GST TDS', 'BOCW',
          'Low Depth Deduction', 'LD', 'SLA Penalty', 'Penalty', 'Other Deduction'
        ];

        const totalDeduction = deductionFields.reduce((sum, field) => {
          return sum + (Number(newRow[field]) || 0);
        }, 0);

        newRow['Total Deduction'] = totalDeduction;

        // Recalculate derived fields (Total Amount, Net Payable, Balance)
        // 1. Total Amount = Basic + GST
        const basicAmount = Number(newRow['Invoice Basic Amount']) || 0;
        const gstAmount = Number(newRow['Invoice GST Amount']) || 0;
        const totalAmount = basicAmount + gstAmount;
        newRow['Total Amount'] = totalAmount;

        // 2. Net Payable = Total Amount - Total Deduction
        const netPayable = totalAmount - totalDeduction;
        newRow['Net Payable'] = netPayable;

        // 3. Balance = Net Payable - Amount Paid by Client
        const amountPaid = Number(newRow['Amount Paid by Client']) || 0;
        const balance = netPayable - amountPaid;
        newRow['Balance'] = balance;

        return newRow;
      });

      // Validations (e.g. Mandatory Fields before sending - optional but good for immediate feedback)
      // For now we rely on Backend Bulk Import Validation

      // Process in Chunks for Progress Bar
      const CHUNK_SIZE = 50;
      const chunks = [];
      for (let i = 0; i < mappedData.length; i += CHUNK_SIZE) {
        chunks.push(mappedData.slice(i, i + CHUNK_SIZE));
      }

      let totalPaidCount = 0;
      const controller = new AbortController();
      abortControllerRef.current = controller;

      for (const chunk of chunks) {
        if (cancelImportRef.current) break; // Check cancel flag

        try {
          // Pass skipNotification=true to prevent per-chunk emails
          const res = await axios.post('/api/v1/invoices/bulk-import', chunk, {
            params: { skipNotification: true },
            signal: controller.signal
          });

          const { success, failed, errors, paidCount } = res.data;

          // Accumulate paid count for final report
          if (typeof paidCount === 'number') {
            totalPaidCount += paidCount;
          }

          // Update Progress
          setImportProgress(prev => ({
            ...prev,
            current: Math.min(prev.current + chunk.length, prev.total), // Ensure not over 100%
            success: prev.success + success,
            failed: prev.failed + failed
          }));

          if (errors && errors.length > 0) {
            setImportLogs(prev => [...prev, ...(errors as { row: number; error: string; details?: string }[]).map((e) => ({
              type: 'error' as const,
              message: `Row ${e.row}: ${e.error} ${e.details ? `(${e.details})` : ''}`,
              row: e.row
            }))]);
          }

        } catch (err: unknown) {
          if (isCancel(err)) {
            // NEW: Send notification on cancellation if any paid invoices were processed
            if (totalPaidCount > 0) {
              try {
                await axios.post('/api/v1/invoices/bulk-import-notification', {
                  paidCount: totalPaidCount,
                  status: 'Cancelled' // Optional context if backend supports it
                });
                setImportLogs(prev => [...prev, { type: 'success', message: 'Cancellation report sent to accountant.' }]);
              } catch (notifyErr) {
                console.error("Failed to send cancellation notification:", notifyErr);
              }
            }
            throw new Error('Import Cancelled');
          }
          const chunkErr = err as { message?: string };
          console.error("Chunk Error:", chunkErr);
          setImportLogs(prev => [...prev, { type: 'error', message: `Chunk Error: ${chunkErr.message ?? 'Unknown error'}` }]);
          // Continue to next chunk even if one fails? usually yes for bulk import partial success
        }
      }

      // Final Email Notification
      if (totalPaidCount > 0 && !cancelImportRef.current) {
        try {
          await axios.post('/api/v1/invoices/bulk-import-notification', { paidCount: totalPaidCount });
          setImportLogs(prev => [...prev, { type: 'success', message: 'Email report sent to accountant.' }]);
        } catch (notifyErr) {
          console.error("Failed to send final notification:", notifyErr);
          setImportLogs(prev => [...prev, { type: 'error', message: 'Import finished, but failed to send email report.' }]);
        }
      }

      notifications.show({ title: 'Import Complete', message: `Processed ${mappedData.length} records.`, color: 'blue' });

      fetchData(); // Refresh Grid

    } catch (error: unknown) {
      console.error(error);
      const fatalErr = error as { message?: string };
      setImportLogs(prev => [...prev, { type: 'error', message: `Fatal Error: ${fatalErr.message ?? 'Unknown error'}` }]);
    } finally {
      setIsImporting(false);
    }
  };

  // --- 4. Filter Logic (Client-side REMOVED -> Now Server-side) ---
  // We point directly to allInvoices as it is now pre-filtered and paginated from server
  const filteredInvoices = allInvoices;


  const formatCurrencyForExcel = (amount: number | string | undefined | null) => {
    const val = Number(amount || 0);
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(val);
  };

  const handleCancelExport = () => {
    cancelExportRef.current = true;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
  };

  const handleExport = async () => {
    if (selectedRows.length > 0) {
      // Logic 1: Selected Rows (Client-side from current page)
      // Export only selected
      const rowsToExport = filteredInvoices.filter(inv => inv.id && selectedRows.includes(inv.id));
      generateAndDownloadExcel(rowsToExport);
      return;
    }

    // Logic 2: Export All (Chunked Backend Fetch)
    try {
      setIsExporting(true);
      openExportModal();
      setExportProgress({ current: 0, total: 0 });
      cancelExportRef.current = false;
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const CHUNK_SIZE = 500;
      let allExportRows: Invoice[] = [];
      const currentPage = 1;
      let totalPagesToFetch = 1;

      // Initial Fetch to get Total and First Page
      const initialParams = buildFilterParams(currentPage, CHUNK_SIZE);
      const initialRes = await axios.get('/api/v1/invoices', { params: initialParams, signal: controller.signal });

      const { data, meta } = initialRes.data;
      allExportRows = [...data];
      totalPagesToFetch = meta.totalPages;
      setExportProgress({ current: data.length, total: meta.total });

      // Loop for remaining pages
      for (let page = 2; page <= totalPagesToFetch; page++) {
        if (cancelExportRef.current) throw new Error('Export Cancelled');

        const params = buildFilterParams(page, CHUNK_SIZE);
        const res = await axios.get('/api/v1/invoices', { params, signal: controller.signal });

        allExportRows = [...allExportRows, ...res.data.data];
        const currentExportCount = allExportRows.length;
        setExportProgress(prev => ({ ...prev, current: currentExportCount }));
      }

      generateAndDownloadExcel(allExportRows);
      closeExportModal();

    } catch (error: unknown) {
      const exportErr = error as { message?: string };
      if (isCancel(error) || exportErr.message === 'Export Cancelled') {
        notifications.show({ title: 'Cancelled', message: 'Export process cancelled', color: 'yellow' });
      } else {
        console.error('Export Error:', error);
        notifications.show({ title: 'Error', message: 'Failed to export data', color: 'red' });
      }
    } finally {
      setIsExporting(false);
      // Don't auto-close modal on error to show progress? No, usually close or show error.
      // logic above closes on success.
    }
  };

  const buildFilterParams = (page: number, limit: number) => {
    const params: Record<string, unknown> = {
      page,
      limit,
      sortBy: 'created_at',
      sortOrder: 'desc',
      projectId: projects.find(p => p.label === filters.project)?.value,
      statusId: statuses.find(s => s.label === filters.status)?.value,
      stateId: states.find(s => s.label === filters.state)?.value,
      billCategoryId: categories.find(c => c.label === filters.billCategory)?.value,
      dateType: filters.dateType || 'invoiceDate', // Ensure string
      search: (debouncedSearch && debouncedSearch.length >= 3) ? debouncedSearch : undefined,
    };
    if (filters.dateRange[0]) params.from = filters.dateRange[0].toISOString();
    if (filters.dateRange[1]) params.to = filters.dateRange[1].toISOString();
    return params;
  };

  const generateAndDownloadExcel = (rows: Invoice[]) => {
    if (rows.length === 0) {
      notifications.show({ title: 'Info', message: 'No data to export', color: 'blue' });
      return;
    }

    const exportData = rows.map(inv => {
      // Lookups
      const project = projects.find(p => p.value === inv.projectId);
      const mode = projectModes.find(m => m.value === project?.modeId);
      const state = states.find(s => s.value === inv.stateId);
      const category = categories.find(c => c.value === inv.billCategoryId);
      const milestone = milestones.find(m => m.value === inv.milestoneId);
      const gst = gstPercs.find(g => g.value === inv.gstPercentageId);
      const statusLabel = statuses.find(s => s.value === inv.statusId)?.label || inv.status;

      return {
        "Project": project?.label || inv.projectName || '',
        "Mode of Project": mode?.label || '',
        "State": state?.label || '',
        "Bill Category": category?.label || '',
        "Milestone": milestone?.label || '',
        "Invoice Number": inv.invoiceNumber || '',
        "Invoice Date": formatDateToDisplay(inv.invoiceDate),
        "Submission Date": formatDateToDisplay(inv.submissionDate),
        "Invoice Basic Amount": formatCurrencyForExcel(inv.basicAmount),
        "GST Percentage": gst?.label || '',
        "Invoice GST Amount": formatCurrencyForExcel(inv.gstAmount),
        "Total Amount": formatCurrencyForExcel(inv.totalAmount),
        "Passed Amount By Client": formatCurrencyForExcel(inv.passedAmountByClient),
        "Retention": formatCurrencyForExcel(inv.retention),
        "GST Withheld": formatCurrencyForExcel(inv.gstWithheld),
        "TDS": formatCurrencyForExcel(inv.tds),
        "GST TDS": formatCurrencyForExcel(inv.gstTds),
        "BOCW": formatCurrencyForExcel(inv.bocw),
        "Low Depth Deduction": formatCurrencyForExcel(inv.lowDepthDeduction),
        "LD": formatCurrencyForExcel(inv.ld),
        "SLA Penalty": formatCurrencyForExcel(inv.slaPenalty),
        "Penalty": formatCurrencyForExcel(inv.penalty),
        "Other Deduction": formatCurrencyForExcel(inv.otherDeduction),
        "Total Deduction": formatCurrencyForExcel(inv.totalDeduction),
        "Net Payable": formatCurrencyForExcel(inv.netPayable),
        "Status": statusLabel || '',
        "Amount Paid By Client": formatCurrencyForExcel(inv.amountPaidByClient),
        "Payment Date": formatDateToDisplay(inv.paymentDate),
        "Balance": formatCurrencyForExcel(inv.balancePendingAmount),
        "Remarks": inv.remarks || '',
        "Invoice Copy Path": getFileUrl(inv.invoiceCopyUrl),
        "Proof Of Submission Path": getFileUrl(inv.proofOfSubmissionUrl),
        "Supporting Docs Path": getFileUrl(inv.supportingDocuments)
      };
    });

    const worksheet = utils.json_to_sheet(exportData);
    const wscols = Object.keys(exportData[0] || {}).map(() => ({ wch: 20 }));
    worksheet['!cols'] = wscols;
    const workbook = utils.book_new();
    utils.book_append_sheet(workbook, worksheet, 'Invoices');
    writeFile(workbook, `Invoices_Export_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const handleDeleteClick = () => {
    if (selectedRows.length > 0) {
      setConfirmDeleteMode('selected');
    } else {
      if (allInvoices.length === 0) return; // Nothing to delete
      setConfirmDeleteMode('all');
    }
    openConfirmModal();
  };

  const executeDelete = async () => {
    closeConfirmModal();

    let itemsToDelete: { id: string; invoiceNumber: string }[] = [];

    if (confirmDeleteMode === 'selected') {
      // Map selected IDs to objects with invoice numbers
      itemsToDelete = selectedRows.map(id => {
        const inv = allInvoices.find(i => i.id === id);
        return { id, invoiceNumber: inv?.invoiceNumber || 'Unknown' };
      });
    } else {
      // Delete All (Global Filtered)
      try {
        const params: Record<string, unknown> = {
          fetchAllIds: 'true',
          projectId: projects.find(p => p.label === filters.project)?.value,
          statusId: statuses.find(s => s.label === filters.status)?.value,
          stateId: states.find(s => s.label === filters.state)?.value,
          billCategoryId: categories.find(c => c.label === filters.billCategory)?.value,
          dateType: filters.dateType,
        };
        if (filters.dateRange[0]) params.from = filters.dateRange[0].toISOString();
        if (filters.dateRange[1]) params.to = filters.dateRange[1].toISOString();

        const res = await axios.get('/api/v1/invoices', { params });
        // Backend returns { id, invoiceNumber }
        itemsToDelete = res.data.data.map((i: { id: string; invoiceNumber?: string }) => ({
          id: i.id,
          invoiceNumber: i.invoiceNumber || 'Unknown'
        }));

      } catch (error) {
        console.error('Failed to fetch IDs for bulk delete', error);
        notifications.show({ title: 'Error', message: 'Failed to prepare deletion list', color: 'red' });
        return;
      }
    }

    if (itemsToDelete.length === 0) {
      notifications.show({ title: 'Info', message: 'No invoices to delete', color: 'blue' });
      return;
    }

    await handleBulkDelete(itemsToDelete);
  };

  const handleBulkDelete = async (items: { id: string; invoiceNumber: string }[]) => {
    // Reset State
    setDeleteLogs([]);
    setDeleteProgress({ current: 0, total: items.length, success: 0, failed: 0 });
    setIsBulkDeleting(true);
    openBulkDeleteModal();

    const chunkSize = 50;

    try {
      for (let i = 0; i < items.length; i += chunkSize) {
        if (cancelDeleteRef.current) {
          notifications.show({ title: 'Cancelled', message: 'Deletion stopped by user.', color: 'orange' });
          break;
        }

        const chunk = items.slice(i, i + chunkSize);
        const chunkIds = chunk.map(c => c.id);

        try {
          // Optimized Bulk Delete Endpoint
          await axios.post('/api/v1/invoices/bulk-delete', { ids: chunkIds });

          // Update Progress & Logs for Validation
          setDeleteProgress(prev => ({
            ...prev,
            current: prev.current + chunk.length,
            success: prev.success + chunk.length
          }));

          const newLogs = chunk.map(c => ({
            type: 'success' as const,
            message: 'Deleted successfully',
            id: c.id,
            invoiceNumber: c.invoiceNumber
          }));

          setDeleteLogs(prev => [...prev, ...newLogs]);

        } catch (error: unknown) {
          // Fallback: If bulk fails, mark chunk as failed (or try individual? No, fail fast for now)
          setDeleteProgress(prev => ({
            ...prev,
            current: prev.current + chunk.length,
            failed: prev.failed + chunk.length
          }));

          const deleteErr = error as { response?: { data?: { error?: string } } };
          const errorLogs = chunk.map(c => ({
            type: 'error' as const,
            message: deleteErr.response?.data?.error || 'Batch deletion failed',
            id: c.id,
            invoiceNumber: c.invoiceNumber
          }));

          setDeleteLogs(prev => [...prev, ...errorLogs]);
          console.error(`Batch delete failed for chunk starting at ${i}`, error);
        }
      }
      notifications.show({ title: 'Deletion Complete', message: 'Check logs for details.', color: 'blue' });

      // If we deleted everything, or page is empty, refresh
      setSelectedRows([]);
      fetchData();
    } catch {
      notifications.show({ title: 'Error', message: 'Process interrupted', color: 'red' });
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleCancelDelete = () => {
    cancelDeleteRef.current = true;
  };


  const confirmDelete = async () => {
    if (!invoiceToDelete) return;
    try {
      await axios.delete(`/api/v1/invoices/${invoiceToDelete.id}`);
      notifications.show({ title: 'Success', message: 'Invoice deleted', color: 'green' });
      fetchData();
      closeDeleteModal();
      setInvoiceToDelete(null);
    } catch {
      notifications.show({ title: 'Error', message: 'Failed to delete invoice', color: 'red' });
    }
  };

  // --- 5. Form Configuration ---
  const formFields = useMemo<FormField[]>(() => {
    const isEdit = !!editingInvoice;
    const getStatusName = (id: FormValue) => statuses.find(s => s.value === id)?.label || 'Under Process';
    const toDate = (val: string | undefined | null) => val ? new Date(val) : null;

    return [
      { fieldType: 'Select', formKey: 'projectId', label: 'Project', required: true, options: projects, disabled: isEdit, defaultSelectedOption: editingInvoice?.projectId, span: 6 },
      { fieldType: 'Select', formKey: 'modeId', label: 'Mode of Project', required: true, options: projectModes, disabled: true, placeholder: 'Auto-fetched', span: 6 },

      {
        fieldType: 'Select',
        formKey: 'stateId',
        label: 'State',
        required: true,
        // Dynamic Disabled: No Project Selected
        disabled: (values) => !values.projectId,
        // Dynamic Options: Filter based on Project
        options: (values) => {
          if (!values.projectId) return [];
          const proj = projects.find(p => p.value === values.projectId);
          if (!proj || !proj.stateIds) return [];
          return states.filter(s => proj.stateIds?.includes(s.value));
        },
        defaultSelectedOption: editingInvoice?.stateId,
        span: 6
      },

      {
        fieldType: 'Select',
        formKey: 'billCategoryId',
        label: 'Bill Category',
        required: true,
        disabled: (values) => !values.projectId,
        options: (values) => {
          if (!values.projectId) return [];
          const proj = projects.find(p => p.value === values.projectId);
          if (!proj || !proj.billCategoryIds) return [];
          if (proj.billCategoryIds.length === 0) return categories;
          return categories.filter(c => proj.billCategoryIds?.includes(c.value));
        },
        defaultSelectedOption: editingInvoice?.billCategoryId,
        span: 6
      },
      {
        fieldType: 'Select',
        formKey: 'milestoneId',
        label: 'Milestone',
        required: true,
        disabled: (values) => !values.projectId,
        options: (values) => {
          if (!values.projectId) return [];
          const proj = projects.find(p => p.value === values.projectId);
          if (!proj || !proj.milestoneIds) return [];
          if (proj.milestoneIds.length === 0) return milestones;
          return milestones.filter(m => proj.milestoneIds?.includes(m.value));
        },
        defaultSelectedOption: editingInvoice?.milestoneId,
        span: 6
      },

      { fieldType: 'Text', formKey: 'invoiceNumber', label: 'Invoice Number', required: true, defaultTextValue: editingInvoice?.invoiceNumber, span: 6 },

      { fieldType: 'Date', formKey: 'invoiceDate', label: 'Invoice Date', required: true, maxDate: new Date(), defaultDateValue: toDate(editingInvoice?.invoiceDate), span: 6 },

      {
        fieldType: 'Date', formKey: 'submissionDate', label: 'Submission Date',
        required: true,
        maxDate: new Date(),
        minDate: (v) => v.invoiceDate ? new Date(v.invoiceDate as string) : undefined,
        disabled: (v) => !v.invoiceDate,
        defaultDateValue: toDate(editingInvoice?.submissionDate),
        span: 6
      },

      { fieldType: 'Number', formKey: 'basicAmount', label: 'Basic Amount (₹)', required: true, defaultNumberValue: Number(editingInvoice?.basicAmount || 0), span: 6 },
      { fieldType: 'Select', formKey: 'gstPercentageApplicable', label: 'GST Percentage', required: false, options: gstPercs, defaultSelectedOption: editingInvoice?.gstPercentageId, span: 6 },

      { fieldType: 'Number', formKey: 'gstAmount', label: 'GST Amount (₹)', required: true, disabled: true, defaultNumberValue: Number(editingInvoice?.gstAmount || 0), span: 6 },
      { fieldType: 'Number', formKey: 'totalAmount', label: 'Total Amount (₹)', required: true, disabled: true, defaultNumberValue: Number(editingInvoice?.totalAmount || 0), span: 6 },

      { fieldType: 'Select', formKey: 'statusId', label: 'Status', required: true, options: statuses, defaultSelectedOption: editingInvoice?.statusId || statuses.find(s => s.label === 'Under Process')?.value, span: 12 },


      { fieldType: 'File', formKey: 'invoiceCopy', label: 'Invoice Copy (PDF)', description: 'Upload primary invoice documentation.', required: !isEdit, accept: 'application/pdf', defaultFileValue: editingInvoice?.invoiceCopyUrl, span: 12 },
      { fieldType: 'File', formKey: 'proofOfSubmission', label: 'Proof of Submission (PDF)', description: 'Attach proof of mailing or portal submission.', required: !isEdit, accept: 'application/pdf', defaultFileValue: editingInvoice?.proofOfSubmissionUrl, span: 12 },
      { fieldType: 'SupportingDocumentsTable', formKey: 'supportingDocuments', label: 'Supporting Documents', description: 'Add relevant documents like receipts or contracts.', required: false, accept: 'application/pdf', defaultFileValue: editingInvoice?.supportingDocuments, span: 12 },


      // Payment Fields (Hidden unless Paid)
      { fieldType: 'Number', formKey: 'passedAmountByClient', label: 'Passed Amount (₹)', hidden: (v) => getStatusName(v.statusId) !== 'Paid', defaultNumberValue: Number(editingInvoice?.passedAmountByClient || 0), span: 6 },
      { fieldType: 'Number', formKey: 'retention', label: 'Retention', hidden: (v) => getStatusName(v.statusId) !== 'Paid', defaultNumberValue: Number(editingInvoice?.retention || 0), span: 6 },
      { fieldType: 'Number', formKey: 'gstWithheld', label: 'GST Withheld', hidden: (v) => getStatusName(v.statusId) !== 'Paid', defaultNumberValue: Number(editingInvoice?.gstWithheld || 0), span: 6 },
      { fieldType: 'Number', formKey: 'tds', label: 'TDS', hidden: (v) => getStatusName(v.statusId) !== 'Paid', defaultNumberValue: Number(editingInvoice?.tds || 0), span: 6 },
      { fieldType: 'Number', formKey: 'gstTds', label: 'GST TDS', hidden: (v) => getStatusName(v.statusId) !== 'Paid', defaultNumberValue: Number(editingInvoice?.gstTds || 0), span: 6 },
      { fieldType: 'Number', formKey: 'bocw', label: 'BOCW', hidden: (v) => getStatusName(v.statusId) !== 'Paid', defaultNumberValue: Number(editingInvoice?.bocw || 0), span: 6 },
      { fieldType: 'Number', formKey: 'lowDepthDeduction', label: 'Low Depth', hidden: (v) => getStatusName(v.statusId) !== 'Paid', defaultNumberValue: Number(editingInvoice?.lowDepthDeduction || 0), span: 6 },
      { fieldType: 'Number', formKey: 'ld', label: 'LD', hidden: (v) => getStatusName(v.statusId) !== 'Paid', defaultNumberValue: Number(editingInvoice?.ld || 0), span: 6 },
      { fieldType: 'Number', formKey: 'slaPenalty', label: 'SLA Penalty', hidden: (v) => getStatusName(v.statusId) !== 'Paid', defaultNumberValue: Number(editingInvoice?.slaPenalty || 0), span: 6 },
      { fieldType: 'Number', formKey: 'penalty', label: 'Penalty', hidden: (v) => getStatusName(v.statusId) !== 'Paid', defaultNumberValue: Number(editingInvoice?.penalty || 0), span: 6 },
      { fieldType: 'Number', formKey: 'otherDeduction', label: 'Other Deduction', hidden: (v) => getStatusName(v.statusId) !== 'Paid', defaultNumberValue: Number(editingInvoice?.otherDeduction || 0), span: 6 },

      { fieldType: 'Number', formKey: 'totalDeduction', label: 'Total Deduction', disabled: true, hidden: (v) => getStatusName(v.statusId) !== 'Paid', defaultNumberValue: Number(editingInvoice?.totalDeduction || 0), span: 6 },
      { fieldType: 'Number', formKey: 'netPayable', label: 'Net Payable', disabled: true, hidden: (v) => getStatusName(v.statusId) !== 'Paid', defaultNumberValue: Number(editingInvoice?.netPayable || 0), span: 6 },

      { fieldType: 'Number', formKey: 'amountPaidByClient', label: 'Amount Paid by Client', required: (v) => getStatusName(v.statusId) === 'Paid', hidden: (v) => getStatusName(v.statusId) !== 'Paid', defaultNumberValue: Number(editingInvoice?.amountPaidByClient || 0), span: 6 },

      {
        fieldType: 'Date', formKey: 'paymentDate', label: 'Payment Date', required: (v) => getStatusName(v.statusId) === 'Paid',
        hidden: (v) => getStatusName(v.statusId) !== 'Paid',
        disabled: (v) => !v.submissionDate,
        maxDate: new Date(),
        minDate: (v) => {
          if (!v.submissionDate) return undefined;
          const d = new Date(v.submissionDate as string);
          d.setDate(d.getDate() + 1);
          return d;
        },
        defaultDateValue: toDate(editingInvoice?.paymentDate),
        span: 12
      },
      {
        fieldType: 'Number',
        formKey: 'balancePendingAmount',
        label: 'Balance',
        disabled: true,
        defaultNumberValue: Number(editingInvoice?.balancePendingAmount || 0),
        span: 12,
        validate: (value, values) => {
          const status = getStatusName(values.statusId);
          if (status === 'Paid' && Math.abs(Number(value)) > 0.005) {
            return 'Balance must be 0 for Paid status';
          }
          return null;
        },
        styles: (values: Record<string, FormValue>) => {
          const status = getStatusName(values.statusId);
          if (status === 'Paid' && Math.abs(Number(values.balancePendingAmount)) > 0.005) {
            return { input: { color: 'red', fontWeight: 'bold' } };
          }
          return {};
        }
      },
      { fieldType: 'Textarea', formKey: 'remarks', label: 'Remarks', required: false, defaultTextValue: editingInvoice?.remarks, span: 12 }
    ];
  }, [projects, states, categories, milestones, statuses, gstPercs, projectModes, editingInvoice]);

  // --- Hook Integration & Side Effects ---
  const handleValuesChange = (values: Record<string, FormValue>, form: UseFormReturnType<Record<string, FormValue>>) => {
    // 1. Calculations
    const gstRateStr = gstPercs.find(g => g.value === values.gstPercentageApplicable)?.raw || '0';
    const statusLabel = statuses.find(s => s.value === values.statusId)?.label || 'Under Process';

    // Pass label to hook for logic
    const hookValues = { ...values, gstPercentageApplicable: gstRateStr, status: statusLabel };
    calculateInvoiceValues(hookValues, form);

    // 2. Auto-Select Mode based on Project
    if (values.projectId) {
      // Find selected project
      const selectedProj = projects.find(p => p.value === values.projectId);
      const modeId = selectedProj?.modeId as string | undefined;

      if (modeId && values.modeId !== modeId) {
        form.setFieldValue('modeId', modeId);
      }
    } else {
      // Reset Mode if Project is cleared
      if (values.modeId) {
        form.setFieldValue('modeId', null);
      }
    }
  };



  return (
    <Stack gap="lg" pb="lg" pos="relative">
      {/* Whole Page Loader */}
      <LoadingOverlay visible={loading} zIndex={1000} overlayProps={{ radius: "sm", blur: 2 }} />

      <Box
        pos="sticky"
        top={0}
        bg="light-dark(var(--mantine-color-gray-0), var(--mantine-color-dark-8))"
        style={{ zIndex: 99 }}
        pb="sm"
        pt="xs"
      >
        <DashboardFilters
          projects={projects.map(p => p.label)}
          states={states.map(s => s.label)}
          statuses={statuses.map(s => s.label)}
          billCategories={categories.map(c => c.label)}
          filters={filters}
          onFilterChange={handleFilterUpdate}
        />
      </Box>

      <Paper style={{ background: "transparent" }}>
        {/* Removed inner LoadingOverlay */}
        <Group justify="space-between" mb="md" gap="md">
          {/* Search Bar */}
          <TextInput
            placeholder="Search by Invoice Number..."
            leftSection={<IconSearch size={16} />}
            rightSection={
              searchValue ? (
                <ActionIcon variant="transparent" onClick={() => setSearchValue('')}>
                  <IconX size={16} />
                </ActionIcon>
              ) : null
            }
            value={searchValue}
            onChange={(event) => setSearchValue(event.currentTarget.value)}
            style={{ width: 300 }}
          />

          <Group gap={5} wrap={isMobile ? "nowrap" : "wrap"} style={{ flex: isMobile ? '1 1 100%' : undefined, justifyContent: 'flex-start', overflowX: isMobile ? 'auto' : undefined, overflowY: 'hidden' }}>
            {!isManager && (
              <>
                <Button leftSection={<IconDownload size={18} stroke={1.5} />} variant="outline" onClick={handleDownloadTemplate} size="sm" px={{ base: '10px', sm: 'md' }} h={{ base: 34, sm: 38 }} fz={{ base: 13, sm: 14 }} style={{ flexShrink: 0, borderColor: '#3B82F6', color: '#3B82F6', fontWeight: 500, backgroundColor: 'transparent' }} radius="md">
                  <Box component="span" visibleFrom="sm">Download Template</Box>
                  <Box component="span" hiddenFrom="sm">Tpl</Box>
                </Button>
                <FileButton onChange={handleImportExcel} accept="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel">
                  {(props) => (
                    <Button {...props} leftSection={<IconFolderSymlink size={18} stroke={1.5} />} variant="outline" size="sm" px={{ base: '10px', sm: 'md' }} h={{ base: 34, sm: 38 }} fz={{ base: 13, sm: 14 }} style={{ flexShrink: 0, borderColor: '#3B82F6', color: '#3B82F6', fontWeight: 500, backgroundColor: 'transparent' }} radius="md">
                      <Box component="span" visibleFrom="sm">import Excel</Box>
                      <Box component="span" hiddenFrom="sm">Imp</Box>
                    </Button>
                  )}
                </FileButton>
              </>
            )}

            <Button leftSection={<IconExternalLink size={18} stroke={1.5} />} size="sm" variant="outline" onClick={handleExport} px={{ base: '10px', sm: 'md' }} h={{ base: 34, sm: 38 }} fz={{ base: 13, sm: 14 }} style={{ flexShrink: 0, borderColor: '#3B82F6', color: '#3B82F6', fontWeight: 500, backgroundColor: 'transparent' }} radius="md">
              <Box component="span" visibleFrom="sm">Export in Excel</Box>
              <Box component="span" hiddenFrom="sm">Exp</Box>
            </Button>

            {!isManager && (
              <>
                <Button leftSection={<IconPlus size={18} stroke={1.5} />} size="sm" onClick={() => { setEditingInvoice(null); openModal(); }} px={{ base: '10px', sm: 'md' }} h={{ base: 34, sm: 38 }} fz={{ base: 13, sm: 14 }} style={{ flexShrink: 0, backgroundColor: '#3B82F6', color: 'white', fontWeight: 500, border: 'none' }} radius="md">
                  <Box component="span" visibleFrom="sm">Create Invoice</Box>
                  <Box component="span" hiddenFrom="sm">New</Box>
                </Button>

                {/* Delete Toggle Button */}
                <Button
                  leftSection={<IconTrash size={18} stroke={1.5} />}
                  size="sm"
                  onClick={handleDeleteClick}
                  disabled={allInvoices.length === 0}
                  px={{ base: '10px', sm: 'md' }}
                  h={{ base: 34, sm: 38 }}
                  fz={{ base: 13, sm: 14 }}
                  style={{ flexShrink: 0, backgroundColor: '#EF4444', color: 'white', fontWeight: 500, border: 'none' }}
                  radius="md"
                >
                  <Box component="span" visibleFrom="sm">
                    {selectedRows.length > 0 ? `Delete Selected (${selectedRows.length})` : 'Delete all'}
                  </Box>
                  <Box component="span" hiddenFrom="sm">
                    {selectedRows.length > 0 ? `(${selectedRows.length})` : 'Del'}
                  </Box>
                </Button>
              </>
            )}
          </Group>
        </Group>

        <InvoiceTable
          data={filteredInvoices}
          dashboardTable={false}
          columns={readOnly ?
            ['invoiceNumber', 'invoiceDate', 'projectName', 'totalAmount', 'status'] :
            undefined}
          detailPathPrefix={role === 'manager' ? '/manager/invoices' : '/admin/invoices'}
          sort={true}
          actions={!readOnly}
          multiSelection={true}
          selection={selectedRows}
          onSelectionChange={setSelectedRows}
          onEdit={(inv) => { setEditingInvoice(inv); openModal(); }}
          onView={(inv) => { setViewingInvoice(inv); openViewModal(); }}
          onDelete={(inv) => { setInvoiceToDelete(inv); openDeleteModal(); }}
          // onApprove={role === 'accountant' ? (inv) => { /* Implement approve logic if needed */ } : undefined}
          // onReject={role === 'accountant' ? (inv) => { /* Implement reject logic if needed */ } : undefined}
          externalSortBy={urlSortBy}
        />

        {/* Pagination Control */}
        <Group justify={isMobile ? 'center' : 'flex-end'} mt="md">
          <Text size="sm" c="dimmed">
            Showing {filteredInvoices.length} of {totalRecords} records
          </Text>
          <Pagination
            total={totalPages}
            value={activePage}
            onChange={handlePageChange}
            color="indigo"
            siblings={isMobile ? 0 : 1}
            boundaries={1}
            size={isMobile ? "sm" : "md"}
          />
        </Group>
      </Paper>

      <InvoiceFormModal
        title={editingInvoice ? "Edit Invoice" : "Create New Invoice"}
        opened={modalOpened}
        onClose={closeModal}
        submitButtonText={editingInvoice ? "Update" : "Create"}
        loading={submitting}
        setLoading={setSubmitting}
        formFields={formFields}
        onSubmit={handleSaveInvoice}
        onValuesChange={handleValuesChange}
      />

      <InvoicePopup
        opened={viewModalOpened}
        onClose={closeViewModal}
        invoice={viewingInvoice}
      />

      {/* Delete Confirmation Modal */}
      <Modal opened={deleteModalOpened} onClose={closeDeleteModal} title="Confirm Deletion" centered>
        <Text size="sm">
          Are you sure you want to delete invoice <Text span fw={700}>{invoiceToDelete?.invoiceNumber}</Text>?
          This action cannot be undone.
        </Text>
        <Group justify="flex-end" mt="md">
          <Button variant="default" onClick={closeDeleteModal}>Cancel</Button>
          <Button color="red" onClick={confirmDelete}>Delete</Button>
        </Group>
      </Modal>

      {/* Bulk Delete Warning Modal */}
      <Modal
        opened={confirmModalOpened}
        onClose={closeConfirmModal}
        title={<Text c="red" fw={700}>Warning: Irreversible Action</Text>}
        centered
        withCloseButton={false}
      >
        <Stack gap="md">
          <Text size="sm">
            You are about to delete <Text span fw={700} c="red">
              {confirmDeleteMode === 'selected' ? selectedRows.length : totalRecords}
            </Text> invoices.
          </Text>
          <Text size="sm" c="dimmed">
            This action cannot be undone. All selected data will be permanently removed.
          </Text>
          <Group justify="flex-end" mt="md">
            <Button variant="default" onClick={closeConfirmModal}>Cancel</Button>
            <Button color="red" onClick={executeDelete}>Yes, Delete</Button>
          </Group>
        </Stack>
      </Modal>

      {/* Import Progress Modal */}
      <Modal
        opened={importModalOpened}
        onClose={() => !isImporting && closeImportModal()}
        title="Importing Invoices"
        centered
        closeOnClickOutside={!isImporting}
        withCloseButton={!isImporting}
        zIndex={2000}
      >
        <Stack>
          <Text size="sm">Processing Excel file...</Text>

          <Progress
            value={(importProgress.total > 0) ? (importProgress.current / importProgress.total) * 100 : 0}
            animated={isImporting}
            color={isImporting ? 'blue' : 'green'}
            size="xl"
          />

          <Group grow>
            <Paper withBorder p="xs" ta="center" bg="gray.1">
              <Text size="xs" c="dimmed">Total</Text>
              <Text fw={700}>{importProgress.total}</Text>
            </Paper>
            <Paper withBorder p="xs" ta="center" bg="green.1">
              <Text size="xs" c="dimmed">Success</Text>
              <Text fw={700} c="green">{importProgress.success}</Text>
            </Paper>
            <Paper withBorder p="xs" ta="center" bg="red.1">
              <Text size="xs" c="dimmed">Failed</Text>
              <Text fw={700} c="red">{importProgress.failed}</Text>
            </Paper>
          </Group>

          <Text size="sm" fw={500} mt="sm">Logs:</Text>
          <ScrollArea h={200} type="always" offsetScrollbars>
            <List spacing="xs" size="sm" center>
              {importLogs.map((log, i) => (
                <List.Item
                  key={i}
                  icon={
                    log.type === 'success' ? (
                      <ThemeIcon color="teal" size={24} radius="xl">
                        <IconCheck size={16} />
                      </ThemeIcon>
                    ) : (
                      <ThemeIcon color="red" size={24} radius="xl">
                        <IconX size={16} />
                      </ThemeIcon>
                    )
                  }
                >
                  {log.row ? <Text span fw={700} mr={5}>Row {log.row}:</Text> : null}
                  {log.message}
                </List.Item>
              ))}
              {importLogs.length === 0 && <Text c="dimmed" size="sm" ta="center" py="xl">No logs yet...</Text>}
            </List>
          </ScrollArea>

          {!isImporting ? (
            <Button fullWidth onClick={closeImportModal} mt="md">Done</Button>
          ) : (
            <Button fullWidth color="red" variant="outline" onClick={handleCancelImport} mt="md">Cancel Import</Button>
          )}
        </Stack>
      </Modal>

      {/* Export Progress Modal */}
      <Modal
        opened={exportModalOpened}
        onClose={() => !isExporting && closeExportModal()}
        title="Exporting Invoices"
        centered
        closeOnClickOutside={!isExporting}
        withCloseButton={!isExporting}
        zIndex={2000}
      >
        <Stack>
          <Text size="sm">Fetching data from server...</Text>
          <Progress
            value={(exportProgress.total > 0) ? (exportProgress.current / exportProgress.total) * 100 : 0}
            animated={isExporting}
            color={isExporting ? 'blue' : 'green'}
            size="xl"
          />
          <Group grow>
            <Paper withBorder p="xs" ta="center" bg="gray.1">
              <Text size="xs" c="dimmed">Total Records</Text>
              <Text fw={700}>{exportProgress.total}</Text>
            </Paper>
            <Paper withBorder p="xs" ta="center" bg="blue.1">
              <Text size="xs" c="dimmed">Fetched</Text>
              <Text fw={700} c="blue">{exportProgress.current}</Text>
            </Paper>
          </Group>

          {isExporting && (
            <Button fullWidth color="red" variant="outline" onClick={handleCancelExport} mt="md">
              Cancel Export
            </Button>
          )}
        </Stack>
      </Modal>

      {/* Bulk Delete Progress Modal */}
      <Modal
        opened={bulkDeleteModalOpened}
        onClose={() => !isBulkDeleting && closeBulkDeleteModal()}
        title="Deleting Invoices"
        centered
        closeOnClickOutside={!isBulkDeleting}
        withCloseButton={!isBulkDeleting}
        zIndex={2000}
      >
        <Stack>
          <Text size="sm">Processing deletions...</Text>

          <Progress
            value={(deleteProgress.total > 0) ? (deleteProgress.current / deleteProgress.total) * 100 : 0}
            animated={isBulkDeleting}
            color={isBulkDeleting ? 'red' : 'green'}
            size="xl"
          />

          <Group grow>
            <Paper withBorder p="xs" ta="center" bg="gray.1">
              <Text size="xs" c="dimmed">Total</Text>
              <Text fw={700}>{deleteProgress.total}</Text>
            </Paper>
            <Paper withBorder p="xs" ta="center" bg="green.1">
              <Text size="xs" c="dimmed">Success</Text>
              <Text fw={700} c="green">{deleteProgress.success}</Text>
            </Paper>
            <Paper withBorder p="xs" ta="center" bg="red.1">
              <Text size="xs" c="dimmed">Failed</Text>
              <Text fw={700} c="red">{deleteProgress.failed}</Text>
            </Paper>
          </Group>

          {isBulkDeleting && (
            <Button fullWidth color="gray" variant="outline" onClick={handleCancelDelete} mt="md">
              Cancel
            </Button>
          )}

          <Text size="sm" fw={500} mt="sm">Logs:</Text>
          <ScrollArea h={200} type="always" offsetScrollbars>
            <List spacing="xs" size="sm" center>
              {deleteLogs.map((log, i) => (
                <List.Item
                  key={i}
                  icon={
                    log.type === 'success' ? (
                      <ThemeIcon color="teal" size={24} radius="xl">
                        <IconCheck size={16} />
                      </ThemeIcon>
                    ) : (
                      <ThemeIcon color="red" size={24} radius="xl">
                        <IconX size={16} />
                      </ThemeIcon>
                    )
                  }
                >
                  {log.invoiceNumber ? <Text span fw={700} size="xs" mr={5}>[{log.invoiceNumber}]</Text> : (log.id ? <Text span c="dimmed" size="xs" mr={5}>[{log.id.slice(0, 8)}]</Text> : null)}
                  {log.message}
                </List.Item>
              ))}
              {deleteLogs.length === 0 && <Text c="dimmed" size="sm" ta="center" py="xl">No logs yet...</Text>}
            </List>
          </ScrollArea>

          {!isBulkDeleting && (
            <Button fullWidth onClick={closeBulkDeleteModal} mt="md">Done</Button>
          )}
        </Stack>
      </Modal>
    </Stack >
  );
};

export default InvoicesPage;
