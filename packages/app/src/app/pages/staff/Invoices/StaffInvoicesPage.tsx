import { useMemo, useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Stack, Paper, Group, Button, LoadingOverlay, FileButton, Text, Modal, Box, Pagination, Center, Progress, ScrollArea, List, ThemeIcon, TextInput, ActionIcon } from '@mantine/core'; // Added Modal, Box, Pagination, Center, Progress, ScrollArea, List, ThemeIcon, TextInput
import { IconPlus, IconFileTypeXls, IconTrash, IconUpload, IconCheck, IconX, IconDownload, IconSearch } from '@tabler/icons-react';
import { useDisclosure, useMediaQuery, useDebouncedValue } from '@mantine/hooks';
import { UseFormReturnType } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { utils, writeFile, read } from 'xlsx';
import { formatDateToDisplay } from '@lib/date';

import { axios, isCancel } from '@lib/axios';
import { Invoice } from '@lib/invoices';
import { InvoiceTable } from '@components/default/InvoiceTable';
import { DashboardFilters, FilterState } from '@components/dashboard/DashboardFilters';
import { InvoiceFormModal, FormField, FormValue } from '@components/FormComponents/InvoiceFormModal';
import { InvoicePopup } from '@components/default/InvoicePopup';
import { useInvoiceCalculations } from '../../admin/Invoices/useInvoiceCalculations';
import { appStateManager } from '@lib/appState';
import { getFileUrl } from '../../../utils/urlUtils';
import { useMasterData } from '../../../context/MasterDataContext';

const StaffInvoicesPage = () => {
    const isMobile = useMediaQuery('(max-width: 768px)');
    // --- Data State ---
    const [allInvoices, setAllInvoices] = useState<Invoice[]>([]);
    const [loading, setLoading] = useState(false);
    const [selectedRows, setSelectedRows] = useState<string[]>([]);
    const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);
    const [viewingInvoice, setViewingInvoice] = useState<Invoice | null>(null);
    const [viewModalOpened, { open: openViewModal, close: closeViewModal }] = useDisclosure(false);

    // --- Pagination State ---
    const [activePage, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);

    // --- Master Data Options (Context) ---
    const {
        projects,
        states,
        billCategories: categories,
        milestones,
        statuses,
        gstPercentages: gstPercs,
        projectModes
    } = useMasterData();

    // Staff Specific: Assigned Project
    const assignedProjectId = appStateManager.getState().projectId;

    // --- Modal & Logic ---
    const [modalOpened, { open: openModal, close: closeModal }] = useDisclosure(false);
    const [deleteModalOpened, { open: openDeleteModal, close: closeDeleteModal }] = useDisclosure(false);
    const [bulkDeleteModalOpened, { open: openBulkDeleteModal, close: closeBulkDeleteModal }] = useDisclosure(false);
    const [invoiceToDelete, setInvoiceToDelete] = useState<Invoice | null>(null);
    const [formAlert, setFormAlert] = useState<{ title: string; message: string; color: string } | undefined>(undefined);

    // --- Import State ---
    const [importModalOpened, { open: openImportModal, close: closeImportModal }] = useDisclosure(false);
    const [isImporting, setIsImporting] = useState(false);
    const [importProgress, setImportProgress] = useState({ current: 0, total: 0, success: 0, failed: 0 });
    const [importLogs, setImportLogs] = useState<{ type: 'success' | 'error', message: string, row?: number }[]>([]);
    const cancelImportRef = useRef(false);
    const abortControllerRef = useRef<AbortController | null>(null);

    const [submitting, setSubmitting] = useState(false);
    const { calculateInvoiceValues } = useInvoiceCalculations();

    // --- Filter State ---
    const [searchParams] = useSearchParams();
    const initialAssignedProjectLabel = projects.find(p => p.value === assignedProjectId)?.label || null;

    const [filters, setFilters] = useState<FilterState>({
        project: initialAssignedProjectLabel, state: null, status: null, billCategory: null, dateRange: [null, null]
    });

    // --- Search State ---
    const [searchValue, setSearchValue] = useState('');
    const [debouncedSearch] = useDebouncedValue(searchValue, 500);

    // --- Parse URL Params ---
    useEffect(() => {
        // Logic from Admin...
        const newFilters: FilterState = {
            project: searchParams.get('project') || null,
            state: searchParams.get('state') || null,
            status: searchParams.get('status') || null,
            billCategory: searchParams.get('category') || null,
            dateRange: [
                searchParams.get('start') ? new Date(searchParams.get('start') as string) : null,
                searchParams.get('end') ? new Date(searchParams.get('end') as string) : null
            ]
        };
        setFilters(prev => ({ ...prev, ...newFilters }));
    }, [searchParams]);

    const urlSortBy = (searchParams.get('sort-by') || null) as keyof Invoice | null;

    // --- Sync Assigned Project to Filter ---
    useEffect(() => {
        if (assignedProjectId && projects.length > 0) {
            const assignedProj = projects.find(p => p.value === assignedProjectId);
            // If the filter project is somehow cleared (e.g. by 'Clear Filters' button), re-apply it because staff *must* stay in their project
            if (assignedProj && filters.project !== assignedProj.label) {
                setFilters(prev => ({ ...prev, project: assignedProj.label }));
            }
        }
    }, [assignedProjectId, projects, filters.project]);

    // --- 1. Fetch Data ---
    const fetchData = async () => {
        setLoading(true);
        try {
            const myProjectId = appStateManager.getState().projectId;

            // Build Params
            const params: Record<string, unknown> = {
                page: activePage,
                limit: 20,
                sortBy: urlSortBy || 'created_at',
                sortOrder: 'desc'
            };

            // Search Param
            if (debouncedSearch && debouncedSearch.length >= 3) {
                params.search = debouncedSearch;
            }

            // Always filter by Assigned Project if set
            if (myProjectId) {
                params.projectId = myProjectId;
                // Ensure filter reflects this for UI even if we used params
            } else if (filters.project) {
                params.projectId = projects.find(p => p.label === filters.project)?.value;
            }

            if (filters.state) params.stateId = states.find(s => s.label === filters.state)?.value;
            if (filters.billCategory) params.billCategoryId = categories.find(c => c.label === filters.billCategory)?.value;
            if (filters.status) params.statusId = statuses.find(s => s.label === filters.status)?.value;

            // Date Range
            const [start, end] = filters.dateRange;
            if (start) params.from = start.toISOString();
            if (end) params.to = end.toISOString();

            // Fetch Invoices
            const invRes = await axios.get('/api/v1/invoices', { params });
            setAllInvoices(invRes.data.data || []);

            if (invRes.data.meta) {
                setTotalPages(invRes.data.meta.totalPages);
            }

        } catch (error) {
            console.error(error);
            notifications.show({ title: 'Error', message: 'Failed to load data', color: 'red' });
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
        window.scrollTo({ top: 0, behavior: 'smooth' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filters, activePage, debouncedSearch]);

    // --- 2. Save Invoice ---
    const handleSaveInvoice = async (values: Record<string, FormValue>) => {
        setSubmitting(true);
        setFormAlert(undefined);
        try {
            // Check Validation: Balance Must Be 0 if Status is Paid
            const statusLabel = statuses.find(s => s.value === values.statusId)?.label || 'Under Process';
            if (statusLabel === 'Paid') {
                const balance = Number(values.balancePendingAmount || 0);
                // Allow small floating point difference
                if (Math.abs(balance) > 1) {
                    const msg = `Balance Pending (₹${balance}) must be 0 when status is Paid. Please ensure 'Amount Paid by Client' matches 'Net Payable'.`;
                    notifications.show({
                        title: 'Validation Error',
                        message: msg,
                        color: 'red',
                        autoClose: 5000
                    });
                    setFormAlert({ title: 'Validation Error', message: msg, color: 'red' });
                    setSubmitting(false);
                    return;
                }
            }

            const processedValues = { ...values };
            const singleFileKeys = ['invoiceCopy', 'proofOfSubmission'];

            for (const key of singleFileKeys) {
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
                        fileUrl = rawItem; // Fallback for simple string array
                    } else if (typeof item?.file === 'string') {
                        fileUrl = item.file;
                    }
                    if (fileUrl) {
                        finalDocs.push({ documentType: (item?.type as string) || 'Other', url: fileUrl, name: (item?.name as string) || 'Document' });
                    }
                }
                processedValues.supportingDocuments = JSON.stringify(finalDocs);
            }

            const payload = {
                ...processedValues,
                gstPercentageValue: parseFloat(gstPercs.find(g => g.value === values.gstPercentageApplicable)?.raw || '0'),
                gstPercentageId: values.gstPercentageApplicable,
                invoiceCopyUrl: processedValues.invoiceCopyUrl || (editingInvoice?.invoiceCopyUrl),
                proofOfSubmissionUrl: processedValues.proofOfSubmissionUrl || (editingInvoice?.proofOfSubmissionUrl),
                // FORCE ASSIGNED PROJECT
                projectId: assignedProjectId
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
            const axiosErr = error as { response?: { data?: { error?: string } } };
            const errMsg = axiosErr.response?.data?.error || 'Operation failed';
            notifications.show({ title: 'Error', message: errMsg, color: 'red' });
            setFormAlert({ title: 'Error', message: errMsg, color: 'red' });
        } finally {
            setSubmitting(false);
        }
    };

    // --- 3. Excel Import Logic (Updated with Chunking & Progress) ---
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

    // --- 3. Excel Import Logic (Updated with Chunking & Progress) ---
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
        cancelImportRef.current = false;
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

            // Identify Date format...
            const parseExcelDate = (val: unknown): unknown => {
                if (typeof val === 'string' && /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(val)) {
                    const [day, month, year] = val.split('/').map(Number);
                    return new Date(Date.UTC(year, month - 1, day));
                }
                return val;
            };

            const assignedProjectLabel = projects.find(p => p.value === assignedProjectId)?.label;
            const validRows: Record<string, unknown>[] = [];
            let skippedCount = 0;

            // Pre-process and Validate Rows
            (rawData as Record<string, unknown>[]).forEach((row: Record<string, unknown>, index: number) => {
                const rowNum = index + 2; // Excel row number

                // Validate Project
                const rowProject = row['Project'];
                if (!rowProject || rowProject !== assignedProjectLabel) {
                    skippedCount++;
                    // Optional: Log skipped rows? Maybe too noisy if many.
                    // setImportLogs(prev => [...prev, { type: 'error', message: `Row ${rowNum}: Skipped (Project mismatch)`, row: rowNum }]);
                    return;
                }

                const newRow: Record<string, unknown> = { ...row };

                // Mapping logic
                if (newRow['Passed Amount By Client'] !== undefined) {
                    newRow['Passed Amount by Client'] = newRow['Passed Amount By Client'];
                    delete newRow['Passed Amount By Client'];
                }
                if (newRow['Amount Paid By Client'] !== undefined) {
                    newRow['Amount Paid by Client'] = newRow['Amount Paid By Client'];
                    delete newRow['Amount Paid By Client'];
                }

                if (newRow['Invoice Date']) newRow['Invoice Date'] = parseExcelDate(newRow['Invoice Date']);
                if (newRow['Submission Date']) newRow['Submission Date'] = parseExcelDate(newRow['Submission Date']);
                if (newRow['Payment Date']) newRow['Payment Date'] = parseExcelDate(newRow['Payment Date']);

                // Default Accountant Status for Paid Invoices
                if (newRow['Status'] === 'Paid' && !newRow['Accountant Status']) {
                    newRow['Accountant Status'] = 'waiting for approval';
                }

                newRow['Project'] = assignedProjectLabel;
                newRow._excelRowNum = rowNum; // Track original row

                validRows.push(newRow);
            });

            if (skippedCount > 0) {
                setImportLogs(prev => [...prev, { type: 'error', message: `Skipped ${skippedCount} rows due to Project mismatch (Expected: ${assignedProjectLabel})` }]);
            }

            if (validRows.length === 0) {
                setImportLogs(prev => [...prev, { type: 'error', message: 'No valid rows found for your assigned project.' }]);
                setIsImporting(false);
                return;
            }

            setImportProgress(prev => ({ ...prev, total: validRows.length }));

            // Process in Chunks
            const CHUNK_SIZE = 20;
            const chunks = [];
            for (let i = 0; i < validRows.length; i += CHUNK_SIZE) {
                chunks.push(validRows.slice(i, i + CHUNK_SIZE));
            }

            let totalPaidCount = 0;
            const controller = new AbortController();
            abortControllerRef.current = controller;

            for (const chunk of chunks) {
                if (cancelImportRef.current) break;

                try {
                    const res = await axios.post('/api/v1/invoices/bulk-import', chunk, {
                        params: { skipNotification: true },
                        signal: controller.signal
                    });

                    const { success, failed, errors, paidCount } = res.data;

                    if (typeof paidCount === 'number') {
                        totalPaidCount += paidCount;
                    }

                    setImportProgress(prev => ({
                        ...prev,
                        current: Math.min(prev.current + chunk.length, prev.total),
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
                        if (totalPaidCount > 0) {
                            axios.post('/api/v1/invoices/bulk-import-notification', {
                                paidCount: totalPaidCount,
                                status: 'Cancelled'
                            }).catch(console.error);
                        }
                        throw new Error('Import Cancelled');
                    }
                    const chunkErr = err as { message?: string };
                    console.error("Chunk Error:", chunkErr);
                    setImportLogs(prev => [...prev, { type: 'error', message: `Chunk Error: ${chunkErr.message ?? 'Unknown error'}` }]);
                }
            }

            // Final Notification
            if (totalPaidCount > 0 && !cancelImportRef.current) {
                try {
                    await axios.post('/api/v1/invoices/bulk-import-notification', { paidCount: totalPaidCount });
                    setImportLogs(prev => [...prev, { type: 'success', message: 'Email report sent to accountant.' }]);
                } catch (notifyErr) {
                    console.error("Failed to send final notification:", notifyErr);
                }
            }

            notifications.show({ title: 'Import Complete', message: `Processed ${validRows.length} records.`, color: 'blue' });
            fetchData();

        } catch (error: unknown) {
            console.error(error);
            const fatalErr = error as { message?: string };
            setImportLogs(prev => [...prev, { type: 'error', message: `Fatal Error: ${fatalErr.message ?? 'Unknown error'}` }]);
        } finally {
            setIsImporting(false);
        }
    };

    // --- 4. Filter Logic ---
    const filteredInvoices = allInvoices;


    // Helper for Export
    const formatCurrencyForExcel = (amount: number | string | undefined | null) => {
        const val = Number(amount || 0);
        return new Intl.NumberFormat('en-IN', {
            style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2
        }).format(val);
    };

    const handleExport = () => {
        const rowsToExport = selectedRows.length > 0
            ? filteredInvoices.filter(inv => selectedRows.includes(inv.id ?? ''))
            : filteredInvoices;

        const exportData = rowsToExport.map(inv => {
            const project = projects.find(p => p.value === inv.projectId);
            const mode = projectModes.find(m => m.value === (project?.modeId as string | undefined));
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
                // ... (Include all fields from Admin Export)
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
                "Supporting Docs Path": Array.isArray(inv.supportingDocuments) ? inv.supportingDocuments.map((d: string) => getFileUrl(d)).join(', ') : getFileUrl(inv.supportingDocuments)
            };
        });

        const worksheet = utils.json_to_sheet(exportData);
        const wscols = Object.keys(exportData[0] || {}).map(() => ({ wch: 20 }));
        worksheet['!cols'] = wscols;

        const workbook = utils.book_new();
        utils.book_append_sheet(workbook, worksheet, 'Invoices');
        writeFile(workbook, `Invoices_Export_${new Date().toISOString().split('T')[0]}.xlsx`);
    };

    const handleDeleteInvoices = () => {
        if (selectedRows.length === 0) return;

        // Filter out Paid invoices (EXCEPT if Accountant Status is 'Decline')
        const invoicesToDelete = allInvoices.filter(inv => selectedRows.includes(inv.id ?? ''));

        // Allowed to delete: Not Paid OR (Paid AND Declined)
        const actionableInvoices = invoicesToDelete.filter(inv => inv.status !== 'Paid' || inv.accountantStatus === 'Decline');

        // Blocked: Paid AND Not Declined
        const blockedInvoices = invoicesToDelete.filter(inv => inv.status === 'Paid' && inv.accountantStatus !== 'Decline');

        if (blockedInvoices.length > 0) {
            notifications.show({
                title: 'Restricted Action',
                message: `Skipping ${blockedInvoices.length} Paid invoice(s) that are not declined.`,
                color: 'orange',
                autoClose: 5000
            });
        }

        if (actionableInvoices.length === 0) return;

        // Open Modal instead of Alert
        openBulkDeleteModal();
    };

    const confirmBulkDelete = async () => {
        // Re-calculate actionable invoices to be safe (or rely on selectedRows)
        const invoicesToDelete = allInvoices.filter(inv => selectedRows.includes(inv.id ?? ''));
        const actionableInvoices = invoicesToDelete.filter(inv => inv.status !== 'Paid' || inv.accountantStatus === 'Decline');

        if (actionableInvoices.length === 0) {
            closeBulkDeleteModal();
            return;
        }

        setLoading(true);
        try {
            for (const inv of actionableInvoices) {
                await axios.delete(`/api/v1/invoices/${inv.id}`);
            }
            notifications.show({ title: 'Success', message: 'Invoices deleted', color: 'green' });
            setSelectedRows([]);
            fetchData();
        } catch {
            notifications.show({ title: 'Error', message: 'Failed to delete some invoices', color: 'red' });
        } finally {
            setLoading(false);
            closeBulkDeleteModal();
        }
    };

    const handleSingleDelete = (invoice: Invoice) => {
        setInvoiceToDelete(invoice);
        openDeleteModal();
    };

    const confirmDeleteSingle = async () => {
        if (!invoiceToDelete) return;
        setLoading(true);
        try {
            await axios.delete(`/api/v1/invoices/${invoiceToDelete.id}`);
            notifications.show({ title: 'Success', message: 'Invoice deleted successfully', color: 'green' });
            await fetchData();
        } catch (error: unknown) {
            console.error(error);
            const delErr = error as { response?: { data?: { error?: string } } };
            notifications.show({ title: 'Error', message: delErr.response?.data?.error || 'Failed to delete invoice', color: 'red' });
        } finally {
            setLoading(false);
            setInvoiceToDelete(null);
            closeDeleteModal();
        }
    };


    // --- 5. Form Fields ---
    const formFields = useMemo<FormField[]>(() => {
        const isEdit = !!editingInvoice;
        const getStatusName = (id: FormValue) => statuses.find(s => s.value === id)?.label || 'Under Process';
        const toDate = (val: string | undefined | null) => val ? new Date(val) : null;

        // Only show assigned project options
        const projectOptions = projects.filter(p => p.value === assignedProjectId);

        return [
            { fieldType: 'Select', formKey: 'projectId', label: 'Project', required: true, options: projectOptions, disabled: true, defaultSelectedOption: editingInvoice?.projectId || assignedProjectId, span: 6 },
            {
                fieldType: 'Select',
                formKey: 'modeId',
                label: 'Mode of Project',
                required: true,
                options: projectModes,
                disabled: true,
                placeholder: 'Auto-fetched',
                defaultSelectedOption: editingInvoice?.modeId || (assignedProjectId ? projects.find(p => p.value === assignedProjectId)?.modeId : undefined),
                span: 6
            },

            {
                fieldType: 'Select',
                formKey: 'stateId',
                label: 'State',
                required: true,
                options: (values) => {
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
                options: (values) => {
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
                options: (values) => {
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
                required: (v) => getStatusName(v.statusId) === 'Paid',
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


            { fieldType: 'Number', formKey: 'passedAmountByClient', label: 'Passed Amount by Client', hidden: (v) => getStatusName(v.statusId) !== 'Paid', defaultNumberValue: Number(editingInvoice?.passedAmountByClient || 0), span: 6 },
            { fieldType: 'Number', formKey: 'retention', label: 'Retention', hidden: (v) => getStatusName(v.statusId) !== 'Paid', defaultNumberValue: Number(editingInvoice?.retention || 0), span: 6 },
            { fieldType: 'Number', formKey: 'gstWithheld', label: 'GST Withheld', hidden: (v) => getStatusName(v.statusId) !== 'Paid', defaultNumberValue: Number(editingInvoice?.gstWithheld || 0), span: 6 },
            { fieldType: 'Number', formKey: 'tds', label: 'TDS', hidden: (v) => getStatusName(v.statusId) !== 'Paid', defaultNumberValue: Number(editingInvoice?.tds || 0), span: 6 },
            { fieldType: 'Number', formKey: 'gstTds', label: 'GST TDS', hidden: (v) => getStatusName(v.statusId) !== 'Paid', defaultNumberValue: Number(editingInvoice?.gstTds || 0), span: 6 },
            { fieldType: 'Number', formKey: 'bocw', label: 'BOCW', hidden: (v) => getStatusName(v.statusId) !== 'Paid', defaultNumberValue: Number(editingInvoice?.bocw || 0), span: 6 },
            { fieldType: 'Number', formKey: 'lowDepthDeduction', label: 'Low Depth Deduction', hidden: (v) => getStatusName(v.statusId) !== 'Paid', defaultNumberValue: Number(editingInvoice?.lowDepthDeduction || 0), span: 6 },
            { fieldType: 'Number', formKey: 'ld', label: 'LD', hidden: (v) => getStatusName(v.statusId) !== 'Paid', defaultNumberValue: Number(editingInvoice?.ld || 0), span: 6 },
            { fieldType: 'Number', formKey: 'slaPenalty', label: 'SLA Penalty', hidden: (v) => getStatusName(v.statusId) !== 'Paid', defaultNumberValue: Number(editingInvoice?.slaPenalty || 0), span: 6 },
            { fieldType: 'Number', formKey: 'penalty', label: 'Penalty', hidden: (v) => getStatusName(v.statusId) !== 'Paid', defaultNumberValue: Number(editingInvoice?.penalty || 0), span: 6 },
            { fieldType: 'Number', formKey: 'otherDeduction', label: 'Other Deduction', hidden: (v) => getStatusName(v.statusId) !== 'Paid', defaultNumberValue: Number(editingInvoice?.otherDeduction || 0), span: 6 },
            { fieldType: 'Number', formKey: 'totalDeduction', label: 'Total Deduction', disabled: true, hidden: (v) => getStatusName(v.statusId) !== 'Paid', defaultNumberValue: Number(editingInvoice?.totalDeduction || 0), span: 6 },
            { fieldType: 'Number', formKey: 'netPayable', label: 'Net Payable', disabled: true, hidden: (v) => getStatusName(v.statusId) !== 'Paid', defaultNumberValue: Number(editingInvoice?.netPayable || 0), span: 6 },

            { fieldType: 'Number', formKey: 'amountPaidByClient', label: 'Amount Paid by Client', required: (v) => getStatusName(v.statusId) === 'Paid', hidden: (v) => getStatusName(v.statusId) !== 'Paid', defaultNumberValue: Number(editingInvoice?.amountPaidByClient || 0), span: 6 },

            {
                fieldType: 'Date',
                formKey: 'paymentDate',
                label: 'Payment Date',
                required: (v) => getStatusName(v.statusId) === 'Paid',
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
                fieldType: 'Number', formKey: 'balancePendingAmount', label: 'Balance', disabled: true, defaultNumberValue: Number(editingInvoice?.balancePendingAmount || 0),
                span: 12,
                styles: (values: Record<string, FormValue>) => {
                    const status = getStatusName(values.statusId);
                    if (status === 'Paid' && Math.abs(Number(values.balancePendingAmount)) > 0.005) {
                        return { input: { color: 'red', fontWeight: 'bold' } };
                    }
                    return {};
                },
                validate: (value, values) => {
                    const status = getStatusName(values.statusId);
                    if (status === 'Paid' && Math.abs(Number(value)) > 0.005) {
                        return 'Balance must be 0 for Paid status';
                    }
                    return null;
                }
            },
            { fieldType: 'Textarea', formKey: 'remarks', label: 'Remarks', required: false, defaultTextValue: editingInvoice?.remarks, span: 12 }
        ];
    }, [projects, states, categories, milestones, statuses, gstPercs, projectModes, editingInvoice, assignedProjectId]);


    const handleValuesChange = (values: Record<string, FormValue>, form: UseFormReturnType<Record<string, FormValue>>) => {
        const gstRateStr = gstPercs.find(g => g.value === values.gstPercentageApplicable)?.raw || '0';
        const statusLabel = statuses.find(s => s.value === values.statusId)?.label || 'Under Process';
        const hookValues = { ...values, gstPercentageApplicable: gstRateStr, status: statusLabel };
        calculateInvoiceValues(hookValues, form);
    };

    return (
        <Stack gap="lg" pb="lg">
            <Box pos="sticky" top={0} bg="light-dark(var(--mantine-color-gray-0), var(--mantine-color-dark-8))" style={{ zIndex: 99 }} pb="sm" pt="xs">
                <DashboardFilters
                    projects={projects.filter(p => !assignedProjectId || p.value === assignedProjectId).map(p => p.label)}
                    states={states.map(s => s.label)}
                    statuses={statuses.map(s => s.label)}
                    billCategories={categories.map(c => c.label)}
                    filters={filters}
                    onFilterChange={(newFilters) => {
                        setPage(1);
                        setFilters(newFilters);
                    }}
                    projectDisabled={!!assignedProjectId}
                />
            </Box>

            <Paper style={{ background: "transparent" }} pos="relative">
                <LoadingOverlay visible={loading} zIndex={1000} overlayProps={{ radius: "sm", blur: 2 }} />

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
                        style={{ flex: isMobile ? '1 1 100%' : undefined, width: isMobile ? '100%' : '300px' }}
                    />
                    <Group gap={5} wrap={isMobile ? "nowrap" : "wrap"} style={{ flex: isMobile ? '1 1 100%' : undefined, justifyContent: 'flex-start', overflowX: isMobile ? 'auto' : undefined, overflowY: 'hidden' }}>
                        <Button leftSection={<IconDownload size={16} />} variant="default" onClick={handleDownloadTemplate} size="sm" px={{ base: '4px', sm: 'md' }} h={{ base: 30, sm: 36 }} fz={{ base: 12, sm: 14 }} style={{ flexShrink: 0 }}>
                            <Box component="span" visibleFrom="sm">Download Template</Box>
                            <Box component="span" hiddenFrom="sm">Tpl</Box>
                        </Button>
                        <FileButton onChange={handleImportExcel} accept="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel">
                            {(props) => (
                                <Button {...props} leftSection={<IconUpload size={16} />} variant="default" size="sm" px={{ base: '4px', sm: 'md' }} h={{ base: 30, sm: 36 }} fz={{ base: 12, sm: 14 }} style={{ flexShrink: 0 }}>
                                    <Box component="span" visibleFrom="sm">Import Excel</Box>
                                    <Box component="span" hiddenFrom="sm">Imp</Box>
                                </Button>
                            )}
                        </FileButton>

                        <Button leftSection={<IconFileTypeXls size={16} />} size="sm" variant="default" onClick={handleExport} px={{ base: '4px', sm: 'md' }} h={{ base: 30, sm: 36 }} fz={{ base: 12, sm: 14 }} style={{ flexShrink: 0 }}>
                            <Box component="span" visibleFrom="sm">Export in Excel</Box>
                            <Box component="span" hiddenFrom="sm">Exp</Box>
                        </Button>

                        {assignedProjectId ? (
                            <Button leftSection={<IconPlus size={16} />} size="sm" onClick={() => { setEditingInvoice(null); openModal(); }} px={{ base: '4px', sm: 'md' }} h={{ base: 30, sm: 36 }} fz={{ base: 12, sm: 14 }} style={{ flexShrink: 0 }}>
                                <Box component="span" visibleFrom="sm">Create Invoice</Box>
                                <Box component="span" hiddenFrom="sm">New</Box>
                            </Button>
                        ) : (
                            <Text c="red" size="sm" style={{ flexShrink: 0 }}>No Project Assigned</Text>
                        )}
                        {selectedRows.length > 0 && (
                            <Button leftSection={<IconTrash size={16} />} size="sm" color="red" onClick={handleDeleteInvoices} px={{ base: '4px', sm: 'md' }} h={{ base: 30, sm: 36 }} fz={{ base: 12, sm: 14 }} style={{ flexShrink: 0 }}>
                                <Box component="span" visibleFrom="sm">Delete Invoices</Box>
                                <Box component="span" hiddenFrom="sm">Del</Box>
                            </Button>
                        )}
                    </Group>
                </Group>

                <InvoiceTable
                    data={filteredInvoices}
                    dashboardTable={false}
                    sort={true}
                    actions={true}
                    multiSelection={true}
                    selection={selectedRows}
                    onSelectionChange={setSelectedRows}
                    onEdit={(inv) => { setEditingInvoice(inv); openModal(); }}
                    onView={(inv) => { setViewingInvoice(inv); openViewModal(); }}
                    onDelete={(inv) => handleSingleDelete(inv)}
                    externalSortBy={urlSortBy}
                    detailPathPrefix="/staff/invoice"
                    isEditEnabled={(inv) => inv.status !== 'Paid' || inv.accountantStatus === 'Decline'}
                    isDeleteEnabled={(inv) => inv.status !== 'Paid' || inv.accountantStatus === 'Decline'}
                />

                <Center mt="md">
                    <Pagination
                        total={totalPages}
                        value={activePage}
                        onChange={setPage}
                        siblings={isMobile ? 0 : 1}
                        size={isMobile ? "sm" : "md"}
                    />
                </Center>
            </Paper>

            <InvoiceFormModal
                opened={modalOpened}
                onClose={() => { closeModal(); setEditingInvoice(null); setFormAlert(undefined); }}
                title={editingInvoice ? "Edit Invoice" : "Create Invoice"}
                formFields={formFields}
                onSubmit={handleSaveInvoice}
                onValuesChange={handleValuesChange}
                loading={submitting}
                alert={formAlert}
            />

            <InvoicePopup
                opened={viewModalOpened}
                onClose={() => { closeViewModal(); setViewingInvoice(null); }}
                invoice={viewingInvoice}
            />

            {/* Bulk Delete Confirmation Modal */}
            <Modal opened={bulkDeleteModalOpened} onClose={closeBulkDeleteModal} title="Confirm Bulk Deletion" centered>
                <Text size="sm" mb="lg">
                    Are you sure you want to delete <b>{selectedRows.length}</b> selected invoices?
                    <br />
                    This operation is <b>not reversible</b>.
                    {selectedRows.length > 1 && (
                        <Text size="xs" c="dimmed" mt="xs">
                            Note: Paid invoices that are not declined will be skipped automatically.
                        </Text>
                    )}
                </Text>
                <Group justify="flex-end">
                    <Button variant="default" onClick={closeBulkDeleteModal}>Cancel</Button>
                    <Button color="red" onClick={confirmBulkDelete} loading={loading}>Delete All Selected</Button>
                </Group>
            </Modal>

            {/* Delete Confirmation Modal */}
            <Modal opened={deleteModalOpened} onClose={closeDeleteModal} title="Confirm Deletion" centered>
                <Text size="sm" mb="lg">
                    Are you sure you want to delete invoice <b>{invoiceToDelete?.invoiceNumber}</b>?
                    <br />
                    This operation is <b>not reversible</b>.
                </Text>
                <Group justify="flex-end">
                    <Button variant="default" onClick={closeDeleteModal}>Cancel</Button>
                    <Button color="red" onClick={confirmDeleteSingle} loading={loading}>Delete, I'm sure</Button>
                </Group>
            </Modal>
            {/* Import Progress Modal */}
            <Modal
                opened={importModalOpened}
                onClose={() => !isImporting && closeImportModal()}
                title="Importing Invoices"
                centered
                closeOnClickOutside={!isImporting}
                withCloseButton={!isImporting}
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
        </Stack>
    );
};

export default StaffInvoicesPage;
