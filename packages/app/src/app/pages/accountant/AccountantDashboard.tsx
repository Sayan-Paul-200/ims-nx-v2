import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Stack, Paper, Group, Button, LoadingOverlay, Text, Modal, Box, Pagination, Center, TextInput, ActionIcon, Textarea } from '@mantine/core'; // Added Modal, Box, Pagination, Center, TextInput, Textarea
import { IconSearch, IconX } from '@tabler/icons-react';
import { useDisclosure, useMediaQuery, useDebouncedValue } from '@mantine/hooks';
import { notifications } from '@mantine/notifications';

import { axios } from '@lib/axios';
import { Invoice } from '@lib/invoices';
import { InvoiceTable } from '@components/default/InvoiceTable';
import { DashboardFilters, FilterState } from '@components/dashboard/DashboardFilters';
import { InvoicePopup } from '@components/default/InvoicePopup';
import { useMasterData } from '../../context/MasterDataContext';

const AccountantDashboard = () => {
    const isMobile = useMediaQuery('(max-width: 768px)');
    // --- Data State ---
    const [allInvoices, setAllInvoices] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [viewingInvoice, setViewingInvoice] = useState<any | null>(null);
    const [viewModalOpened, { open: openViewModal, close: closeViewModal }] = useDisclosure(false);

    // --- Pagination State ---
    const [activePage, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);

    // --- Master Data Options ---
    const {
        projects,
        states,
        billCategories: categories,
        statuses
    } = useMasterData();

    // Status Logic - Statuses are fetched for filters, but Accountant Status is fixed Enum.

    // --- Filter State ---
    const [searchParams] = useSearchParams();
    const [filters, setFilters] = useState<FilterState>({
        project: null, state: null, status: 'Paid', billCategory: null, dateRange: [null, null]
    });

    // --- Search State ---
    const [searchValue, setSearchValue] = useState('');
    const [debouncedSearch] = useDebouncedValue(searchValue, 500);

    const [actionLoading, setActionLoading] = useState(false);

    // --- Parse URL Params ---
    useEffect(() => {
        const newFilters: FilterState = {
            project: searchParams.get('project') || null,
            state: searchParams.get('state') || null,
            status: searchParams.get('status') || 'Paid',
            billCategory: searchParams.get('category') || null,
            dateRange: [
                searchParams.get('start') ? new Date(searchParams.get('start')!) : null,
                searchParams.get('end') ? new Date(searchParams.get('end')!) : null
            ]
        };
        setFilters(prev => ({ ...prev, ...newFilters }));
    }, [searchParams]);

    const urlSortBy = (searchParams.get('sort-by') || null) as keyof Invoice | null;

    // --- 1. Fetch Data ---
    const fetchData = async () => {
        setLoading(true);
        try {

            // Build Params
            const params: any = {
                page: activePage,
                limit: 20, // Consistent with InvoicesPage
                // Sort?
                sortBy: urlSortBy || 'updated_at',
                sortOrder: 'desc'
            };

            // Search Param
            if (debouncedSearch && debouncedSearch.length >= 3) {
                params.search = debouncedSearch;
            }

            // Map Filters (Labels -> IDs)
            if (filters.project) params.projectId = projects.find(p => p.label === filters.project)?.value;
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
    }, [filters, activePage, debouncedSearch]); // Depend on filters and page and search

    // --- 2. Actions ---
    // --- Confirmation Modal State ---
    const [confirmModalOpened, { open: openConfirmModal, close: closeConfirmModalFn }] = useDisclosure(false);
    const [actionType, setActionType] = useState<'approve' | 'reject' | null>(null);
    const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);

    const [rejectionReason, setRejectionReason] = useState('');
    const [rejectionError, setRejectionError] = useState('');
    const wordCount = rejectionReason.trim().split(/\s+/).filter(word => word.length > 0).length;

    const closeConfirmModal = () => {
        closeConfirmModalFn();
        setRejectionReason('');
        setRejectionError('');
    };

    const openActionModal = (invoice: Invoice, type: 'approve' | 'reject') => {
        setSelectedInvoice(invoice);
        setActionType(type);
        openConfirmModal();
    };

    const handleConfirmAction = async () => {
        if (!selectedInvoice || !actionType) return;

        if (actionType === 'reject') {
            if (wordCount < 10) {
                setRejectionError(`Minimum 10 words required. Current tally: ${wordCount} words.`);
                return;
            }
            setRejectionError('');
        }

        setActionLoading(true);
        try {
            const updatePayload: any = {
                accountantStatus: actionType === 'approve' ? 'Approved' : 'Decline'
            };

            if (actionType === 'reject') {
                updatePayload.rejectionReason = rejectionReason;
            }

            await axios.patch(`/api/v1/invoices/${selectedInvoice.id}`, updatePayload);
            notifications.show({ title: 'Success', message: `Invoice ${actionType === 'approve' ? 'Approved' : 'Declined'}`, color: 'green' });
            fetchData();
        } catch (error: any) {
            notifications.show({ title: 'Error', message: error?.response?.data?.message || 'Failed to update status', color: 'red' });
        } finally {
            setActionLoading(false);
            closeConfirmModal();
            setSelectedInvoice(null);
            setActionType(null);
        }
    };

    // --- 3. Filter Logic ---
    // --- 3. Filter Logic (Now handled by Server) ---
    // We point directly to allInvoices as it is now pre-filtered and paginated from server
    const filteredInvoices = allInvoices;

    const isApproveEnabled = (inv: Invoice) => {
        return inv.status === 'Paid' && inv.accountantStatus !== 'Approved';
    };

    const isRejectEnabled = (inv: Invoice) => {
        return inv.status === 'Paid' && inv.accountantStatus !== 'Decline';
    };

    return (
        <Stack gap="lg" pb="lg">
            <Box pos="sticky" top={0} bg="light-dark(var(--mantine-color-gray-0), var(--mantine-color-dark-8))" style={{ zIndex: 99 }} pb="sm" pt="xs">
                <DashboardFilters
                    projects={projects.map(p => p.label)}
                    states={states.map(s => s.label)}
                    statuses={statuses.map(s => s.label)}
                    billCategories={categories.map(c => c.label)}
                    filters={filters}
                    statusDisabled={true}
                    onFilterChange={(newFilters) => {
                        setPage(1); // Reset to page 1 on filter change
                        setFilters(newFilters);
                    }}
                />
            </Box>

            <Paper style={{ background: "transparent" }}>
                <LoadingOverlay visible={loading || actionLoading} />

                {/* Search Bar */}
                <Group justify="flex-start" mb="md">
                    <TextInput
                        placeholder="Search Invoice (min 3 chars)"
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
                        style={{ flex: isMobile ? '1 1 100%' : undefined, minWidth: '200px', width: isMobile ? '100%' : '500px' }}
                    />
                </Group>

                <InvoiceTable

                    data={filteredInvoices}
                    dashboardTable={false}
                    sort={true}
                    actions={true}
                    multiSelection={false}
                    onView={(inv) => { setViewingInvoice(inv); openViewModal(); }}
                    onApprove={(inv) => openActionModal(inv, 'approve')}
                    onReject={(inv) => openActionModal(inv, 'reject')}
                    isApproveEnabled={isApproveEnabled}
                    isRejectEnabled={isRejectEnabled}
                    externalSortBy={urlSortBy}
                    detailPathPrefix="/accountant/invoice"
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

            <InvoicePopup
                opened={viewModalOpened}
                onClose={() => { closeViewModal(); setViewingInvoice(null); }}
                invoice={viewingInvoice}
            />

            <Modal opened={confirmModalOpened} onClose={closeConfirmModal} title={<Text fw={600} size="lg">{actionType === 'reject' ? 'Decline Invoice' : 'Confirm Action'}</Text>} centered size={actionType === 'reject' ? 'lg' : 'md'}>
                {actionType === 'reject' ? (
                    <Stack>
                        <Text size="sm" c="dimmed">
                            Please provide a detailed reason for declining invoice <b>{selectedInvoice?.invoiceNumber}</b>. This is mandatory and must be at least 10 words.
                        </Text>
                        <Textarea
                            placeholder="Enter rejection reason here..."
                            minRows={8}
                            value={rejectionReason}
                            onChange={(e) => setRejectionReason(e.currentTarget.value)}
                            error={rejectionError}
                            data-autofocus
                            description={`${wordCount} word(s) entered. Minimum 10 required.`}
                        />
                    </Stack>
                ) : (
                    <Text size="sm" mb="lg">
                        Are you sure you want to <b>{actionType}</b> invoice <b>{selectedInvoice?.invoiceNumber}</b>?
                    </Text>
                )}
                <Group justify="flex-end" mt="xl">
                    <Button variant="default" onClick={closeConfirmModal}>Cancel</Button>
                    <Button
                        color={actionType === 'approve' ? 'green' : 'red'}
                        onClick={handleConfirmAction}
                        loading={actionLoading}
                    >
                        {actionType === 'reject' ? 'Submit Decline' : 'Confirm Approve'}
                    </Button>
                </Group>
            </Modal>
        </Stack>
    );
};

export default AccountantDashboard;
