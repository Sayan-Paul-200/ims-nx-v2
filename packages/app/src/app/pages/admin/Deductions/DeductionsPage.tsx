

import { useMemo, useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Stack, Paper, Group, LoadingOverlay, Title, Pagination, Text, TextInput, Button, Badge, ActionIcon } from '@mantine/core';
import { useMediaQuery, useDebouncedValue } from '@mantine/hooks';
import { IconSearch, IconFileTypeXls, IconX } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { utils, writeFile } from 'xlsx';
import { axios } from '@lib/axios';
import { InvoiceTable } from '@components/default/InvoiceTable';
import { DashboardFilters, FilterState } from '@components/dashboard/DashboardFilters';
import { Invoice } from '@lib/invoices';
import { sortStatuses } from '@lib/constants';

const DeductionsPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [isInit, setIsInit] = useState(false);
  const isMobile = useMediaQuery('(max-width: 768px)');

  // Track last successful page load
  const lastSuccessfulPageRef = useRef(1);

  // --- Data State ---
  const [invoices, setInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedRows, setSelectedRows] = useState<string[]>([]);

  // Pagination State - Initialize from URL
  const [activePage, setPage] = useState(() => {
    const pageParam = searchParams.get('page');
    return pageParam ? parseInt(pageParam, 10) : 1;
  });
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);

  // --- Search State ---
  const [searchValue, setSearchValue] = useState('');
  const [debouncedSearch] = useDebouncedValue(searchValue, 500);

  // --- Export State ---
  const [isExporting, setIsExporting] = useState(false);

  // --- Master Data (Maps for Name <-> ID) ---
  const [projectMap, setProjectMap] = useState<Record<string, string>>({});
  const [stateMap, setStateMap] = useState<Record<string, string>>({});
  const [statusMap, setStatusMap] = useState<Record<string, string>>({});
  const [categoryMap, setCategoryMap] = useState<Record<string, string>>({});

  // For Dropdowns (Names only)
  const [projectNames, setProjectNames] = useState<string[]>([]);
  const [stateNames, setStateNames] = useState<string[]>([]);
  const [categoryNames, setCategoryNames] = useState<string[]>([]);
  const [statusNames, setStatusNames] = useState<string[]>([]);

  // --- Filter State (Visual & API) ---
  const [filters, setFilters] = useState<FilterState>({
    project: null, state: null, status: null, billCategory: null, dateRange: [null, null]
  });

  // --- Deductions State ---
  const DEDUCTION_OPTIONS = useMemo(() => [
    'TDS', 'BOCW', 'Retention', 'GST Withheld', 'GST TDS',
    'Low Depth', 'LD', 'SLA Penalty', 'Penalty', 'Other'
  ], []);

  // The "Primary" Deduction is the one we filter by in the API.
  // It comes from `sort-by` URL param (as per user workflow).
  // Visual Deductions are what we show in the table.
  const [visibleDeductions, setVisibleDeductions] = useState<string[]>([]);

  // --- Sorting State ---
  const [sortBy, setSortBy] = useState<keyof Invoice | null>(null);
  // Default Sort Order: DESC (as per user requirement)
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // --- Mapping Helpers ---
  const mapLabelToInvKey: Record<string, string> = useMemo(() => ({
    'TDS': 'tds', 'BOCW': 'bocw', 'Retention': 'retention', 'GST Withheld': 'gstWithheld',
    'GST TDS': 'gstTds', 'Low Depth': 'lowDepthDeduction', 'LD': 'ld',
    'SLA Penalty': 'slaPenalty', 'Penalty': 'penalty', 'Other': 'otherDeduction'
  }), []);

  // --- 1. Load Master Data ---
  useEffect(() => {
    const fetchMasterData = async () => {
      try {
        const [projRes, stateRes, catRes, statRes] = await Promise.all([
          axios.get('/api/v1/projects'),
          axios.get('/api/v1/master-data/states'),
          axios.get('/api/v1/master-data/bill-categories'),
          axios.get('/api/v1/master-data/invoice-statuses'),
        ]);

        // Build Maps
        const pMap: Record<string, string> = {};
        projRes.data.data.forEach((p: any) => pMap[p.name] = p.id);
        setProjectMap(pMap);
        setProjectNames(Object.keys(pMap));

        const sMap: Record<string, string> = {};
        stateRes.data.data.forEach((s: any) => sMap[s.name] = s.id);
        setStateMap(sMap);
        setStateNames(Object.keys(sMap));

        const stMap: Record<string, string> = {};
        statRes.data.data.forEach((s: any) => stMap[s.name] = s.id);
        setStatusMap(stMap);
        setStatusNames(sortStatuses(Object.keys(stMap).map(s => ({ label: s, value: stMap[s] }))).map(s => s.label));

        const cMap: Record<string, string> = {};
        catRes.data.data.forEach((c: any) => cMap[c.name] = c.id);
        setCategoryMap(cMap);
        setCategoryNames(Object.keys(cMap).sort());
      } catch (error) {
        console.error('Master Data Error:', error);
        notifications.show({ title: 'Error', message: 'Failed to load filters', color: 'red' });
      }
    };
    fetchMasterData();
  }, []);

  // --- 2. Initialize Filters from URL (Single Source of Truth - ONCE) ---
  useEffect(() => {
    // Only initialize filters from URL on first load.
    if (isInit) return;

    // Standard Filters
    const newFilters: FilterState = {
      project: searchParams.get('project') || null,
      state: searchParams.get('state') || null,
      status: searchParams.get('status') || null,
      billCategory: searchParams.get('category') || null,
      dateRange: [
        searchParams.get('start') ? new Date(searchParams.get('start')!) : null,
        searchParams.get('end') ? new Date(searchParams.get('end')!) : null
      ]
    };
    setFilters(newFilters);

    // Sync Sort State & Visual Deductions & Persistent Detection Filter
    const sortParam = searchParams.get('sort-by');

    // NEW LOGIC: 'deductionFilter' is the primary source.
    const deductionParam = searchParams.get('deductionFilter');

    // Fallback logic for active deduction
    let activeDeduction = deductionParam;

    // If no deduction param but URL has 'deduction' (old param) or sort-by deduction
    if (!activeDeduction) {
      const oldDed = searchParams.get('deduction');
      if (oldDed) activeDeduction = oldDed;
      else if (sortParam && DEDUCTION_OPTIONS.includes(sortParam)) {
        activeDeduction = sortParam;
      }
    }

    if (!activeDeduction) {
      activeDeduction = 'TDS'; // Default
    }

    // 2. Handle Sorting
    if (sortParam) {
      if (DEDUCTION_OPTIONS.includes(sortParam)) {
        const key = mapLabelToInvKey[sortParam];
        if (key) setSortBy(key as keyof Invoice);
      } else {
        setSortBy(sortParam as keyof Invoice);
      }
    } else {
      // If no sort param, default to sorting by the active deduction?
      // Or default to Descending Date?
      // Let's stick to previous behavior: If sort is missing, we don't force it unless we want to.
      // But for consistency:
      const key = mapLabelToInvKey[activeDeduction];
      if (key) setSortBy(key as keyof Invoice);
    }

    // 3. Ensure Active Deduction is Visible
    setVisibleDeductions(prev => {
      if (!prev.includes(activeDeduction!)) {
        return [...prev, activeDeduction!];
      }
      return prev;
    });

    const orderParam = searchParams.get('order');
    if (orderParam === 'asc' || orderParam === 'desc') {
      setSortOrder(orderParam);
    }

    setIsInit(true);
  }, [searchParams, DEDUCTION_OPTIONS, mapLabelToInvKey]);

  // --- Scroll to top on page change ---
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activePage]);

  // --- 2. Initialize Filters from URL & Sync Page State ---
  useEffect(() => {
    // Sync Page
    const pageParam = searchParams.get('page');
    const newPage = pageParam ? parseInt(pageParam, 10) : 1;
    if (newPage !== activePage) {
      setPage(newPage);
    }
  }, [searchParams]); // Dependent on searchParams

  // --- 3. Fetch Invoices (Server Side) ---
  useEffect(() => {
    // Only fetch if initial setup is complete
    if (!isInit) return;

    const fetchInvoices = async () => {
      setLoading(true);
      try {
        const params: any = {
          page: activePage,
          limit: 20
        };

        // Resolve IDs
        if (filters.project && projectMap[filters.project]) params.projectId = projectMap[filters.project];
        if (filters.status && statusMap[filters.status]) params.statusId = statusMap[filters.status];
        if (filters.state && stateMap[filters.state]) params.stateId = stateMap[filters.state];
        if (filters.billCategory && categoryMap[filters.billCategory]) params.billCategoryId = categoryMap[filters.billCategory];

        if (filters.dateRange[0]) params.from = filters.dateRange[0].toISOString();
        if (filters.dateRange[1]) params.to = filters.dateRange[1].toISOString();

        // Search Filter
        if (debouncedSearch && debouncedSearch.length >= 3) {
          params.search = debouncedSearch;
        }

        // Deduction Filter - Persistent!
        // We always filter by the active deduction derived from URL (or default TDS)
        // STRICT PRIORITY: deductionFilter > deduction > sort-by deduction > TDS
        let activeDeduction = searchParams.get('deductionFilter');

        if (!activeDeduction) {
          const oldDed = searchParams.get('deduction');
          const sortParam = searchParams.get('sort-by');
          if (oldDed) activeDeduction = oldDed;
          else if (sortParam && DEDUCTION_OPTIONS.includes(sortParam)) {
            activeDeduction = sortParam;
          }
        }
        if (!activeDeduction) activeDeduction = 'TDS';

        const key = mapLabelToInvKey[activeDeduction];
        if (key) params.deductionFilter = key;

        // Sorting: User requested "backend handler will have no relation to sortBy".
        // BUT we need to pass strict ordering if we want consistent initial load.
        // We pass sortOrder if present.
        const orderParam = searchParams.get('sortOrder') || searchParams.get('order');
        if (orderParam) params.sortOrder = orderParam;

        // Note: We DO NOT pass 'sortBy' to backend to avoid confusion.
        // Backend logic is: If sortOrder exists, sort by deductionFilter (or default) in that order.
        // This decouples table visual sort from API fetch order for data consistency.

        const res = await axios.get('/api/v1/invoices/deductions', { params });

        if (res.data.data) {
          setInvoices(res.data.data);

          if (res.data.meta) {
            setTotalPages(res.data.meta.totalPages);
            setTotalRecords(res.data.meta.total);
          }

          // Store successful page for rollback on error
          lastSuccessfulPageRef.current = activePage;

          // Process data to ensure accountantStatus logic works for Deductions Page
          const processedData = res.data.data.map((inv: any) => ({
            ...inv,
            // If status is Paid but no accountantStatus, default to 'waiting for approval' to show clock
            accountantStatus: (inv.status === 'Paid' && !inv.accountantStatus)
              ? 'waiting for approval'
              : inv.accountantStatus
          }));

          setInvoices(processedData);
        } else {
          setInvoices([]);
          setTotalPages(1);
          setTotalRecords(0);
        }

      } catch (error) {
        console.error('Invoice Fetch Error:', error);
        notifications.show({
          title: 'Error',
          message: 'Failed to load invoices. Please check your connection.',
          color: 'red'
        });

        // Revert to last successful page (stay where user was)
        const lastSuccessfulPage = lastSuccessfulPageRef.current;
        if (activePage !== lastSuccessfulPage) {
          setPage(lastSuccessfulPage);
          setSearchParams(prev => {
            const newParams = new URLSearchParams(prev);
            newParams.set('page', lastSuccessfulPage.toString());
            return newParams;
          });
        }
      } finally {
        setLoading(false);
      }
    };

    fetchInvoices();
  }, [filters, sortBy, sortOrder, projectMap, statusMap, stateMap, categoryMap, isInit, searchParams, DEDUCTION_OPTIONS, mapLabelToInvKey, activePage, debouncedSearch, setSearchParams]);


  // --- Handlers ---
  const handleSortChange = (field: keyof Invoice, direction: boolean) => {
    // Client-Side Sort Only (Visual)
    // Do NOT update URL or trigger fetch.
    setSortBy(field);
    setSortOrder(direction ? 'asc' : 'desc');

    setInvoices(prev => {
      const sorted = [...prev].sort((a, b) => {
        let valA = a[field];
        let valB = b[field];

        // Handle nulls/undefined
        if (valA === null || valA === undefined) valA = '';
        if (valB === null || valB === undefined) valB = '';

        // Try numeric conversion (handle potential commas)
        const numA = Number(String(valA).replace(/,/g, ''));
        const numB = Number(String(valB).replace(/,/g, ''));

        const isNumA = valA !== '' && !isNaN(numA) && typeof valA !== 'boolean';
        const isNumB = valB !== '' && !isNaN(numB) && typeof valB !== 'boolean';

        if (isNumA && isNumB) {
          if (numA < numB) return direction ? -1 : 1;
          if (numA > numB) return direction ? 1 : -1;
          return 0;
        }

        // Fallback to String comparison
        const strA = String(valA).toLowerCase();
        const strB = String(valB).toLowerCase();

        if (strA < strB) return direction ? -1 : 1;
        if (strA > strB) return direction ? 1 : -1;
        return 0;
      });
      return sorted;
    });
  };

  const handleFilterChange = (newFilters: FilterState) => {
    // Logic from DashboardFilters calls this.
    // User requested removal of URL triggers for filters.
    // We update strict local state, filtering is triggered by 'useEffect' dependent on 'filters'.
    setFilters(newFilters);
    // Reset page to 1 on filter change
    setSearchParams(prev => {
      prev.set('page', '1');
      return prev;
    });
  };

  const handlePageChange = (newPage: number) => {
    if (loading) return; // Prevent navigation during active request
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setSearchParams(prev => {
      prev.set('page', newPage.toString());
      return prev;
    });
  };

  const handleDeductionsChange = (newValues: string[]) => {
    // 1. Identify Primary Deduction
    const deductionParam = searchParams.get('deduction');
    const sortParam = searchParams.get('sort-by');
    let activeDeduction = deductionParam;
    if (!activeDeduction && sortParam && DEDUCTION_OPTIONS.includes(sortParam)) {
      activeDeduction = sortParam;
    }
    if (!activeDeduction) activeDeduction = 'TDS';

    // 2. Validate: Must include Primary
    const finalValues = [...newValues];
    if (!finalValues.includes(activeDeduction)) {
      // User tried to remove primary. Add it back.
      finalValues.push(activeDeduction);
      notifications.show({
        title: 'Action Prevented',
        message: `You cannot remove the active Deductions filter (${activeDeduction}). Change the active filter first via Sorting.`,
        color: 'orange'
      });
    }

    // 3. Update Visual State ONLY (Do not touch URL)
    setVisibleDeductions(finalValues);
  };

  const handleExport = async () => {
    setIsExporting(true);
    try {
      let dataToExport: any[] = [];

      if (selectedRows.length > 0) {
        // Export only selected invoices
        dataToExport = invoices.filter(inv => selectedRows.includes(inv.id));
      } else {
        // Export ALL invoices matching current filters (fetch from backend without pagination)
        const params: any = {};

        // Apply same filters as the main fetch
        if (filters.project && projectMap[filters.project]) params.projectId = projectMap[filters.project];
        if (filters.status && statusMap[filters.status]) params.statusId = statusMap[filters.status];
        if (filters.state && stateMap[filters.state]) params.stateId = stateMap[filters.state];
        if (filters.billCategory && categoryMap[filters.billCategory]) params.billCategoryId = categoryMap[filters.billCategory];
        if (filters.dateRange[0]) params.from = filters.dateRange[0].toISOString();
        if (filters.dateRange[1]) params.to = filters.dateRange[1].toISOString();

        // Search Filter
        if (debouncedSearch && debouncedSearch.length >= 3) {
          params.search = debouncedSearch;
        }

        // Deduction Filter
        let activeDeduction = searchParams.get('deductionFilter');
        if (!activeDeduction) {
          const oldDed = searchParams.get('deduction');
          const sortParam = searchParams.get('sort-by');
          if (oldDed) activeDeduction = oldDed;
          else if (sortParam && DEDUCTION_OPTIONS.includes(sortParam)) {
            activeDeduction = sortParam;
          }
        }
        if (!activeDeduction) activeDeduction = 'TDS';

        const key = mapLabelToInvKey[activeDeduction];
        if (key) params.deductionFilter = key;

        // Fetch ALL records (set high limit)
        params.limit = 10000;
        params.page = 1;

        const res = await axios.get('/api/v1/invoices/deductions', { params });
        dataToExport = res.data.data || [];
      }

      if (dataToExport.length === 0) {
        notifications.show({
          title: 'No Data',
          message: 'No invoices to export',
          color: 'orange'
        });
        return;
      }

      // Build column headers
      const baseHeaders = [
        'Invoice Number',
        'Invoice Date',
        'Total Amount',
        'Net Payable',
        'Amount Paid by Client',
        'Balance Pending Amount',
        'Status'
      ];

      // Add visible deduction headers
      const deductionHeaders = visibleDeductions.map(label => label);
      const allHeaders = [...baseHeaders.slice(0, 3), ...deductionHeaders, ...baseHeaders.slice(3)];

      // Map data rows
      const rows = dataToExport.map((invoice: any) => {
        const baseRow: any = {
          'Invoice Number': invoice.invoiceNumber || '',
          'Invoice Date': invoice.invoiceDate || '',
          'Total Amount': invoice.totalAmount || 0,
          'Net Payable': invoice.netPayable || 0,
          'Amount Paid by Client': invoice.amountPaidByClient || 0,
          'Balance Pending Amount': invoice.balancePendingAmount || 0,
          'Status': invoice.status || ''
        };

        // Add deduction columns
        visibleDeductions.forEach(label => {
          const key = mapLabelToInvKey[label];
          if (key) {
            baseRow[label] = invoice[key] || 0;
          }
        });

        return baseRow;
      });

      // Create worksheet
      const ws = utils.json_to_sheet(rows, { header: allHeaders });
      const wb = utils.book_new();
      utils.book_append_sheet(wb, ws, 'Deductions');

      // Generate filename
      const timestamp = new Date().toISOString().split('T')[0];
      const filename = `Deductions_Export_${timestamp}.xlsx`;

      // Save file
      writeFile(wb, filename);

      notifications.show({
        title: 'Export Successful',
        message: `Exported ${dataToExport.length} invoice(s)`,
        color: 'green'
      });
    } catch (error) {
      console.error('Export Error:', error);
      notifications.show({
        title: 'Export Failed',
        message: 'Failed to export invoices',
        color: 'red'
      });
    } finally {
      setIsExporting(false);
    }
  };


  // --- Dynamic Columns ---
  const columns = useMemo(() => {
    const base: (keyof Invoice)[] = [
      'invoiceNumber',
      'invoiceDate',
      'totalAmount',
      'netPayable',
      'amountPaidByClient',
      'balancePendingAmount',
      'status'
    ];

    const deductionKeys = visibleDeductions
      .map(label => mapLabelToInvKey[label])
      .filter(k => k !== undefined && k !== null) as (keyof Invoice)[];

    if (deductionKeys.length > 0) {
      const insertIndex = 3;
      const newCols = [...base];
      newCols.splice(insertIndex, 0, ...deductionKeys);
      return newCols;
    }

    return base;
  }, [visibleDeductions, mapLabelToInvKey]);

  return (
    <Stack gap="lg" pb="lg">
      <Group justify="space-between">
        <Title order={3}>Deductions Analysis</Title>
      </Group>

      <Box pos="sticky" top={0} bg="light-dark(var(--mantine-color-gray-0), var(--mantine-color-dark-8))" style={{ zIndex: 99 }} pb="sm" pt="xs">
        <DashboardFilters
          projects={projectNames}
          states={stateNames}
          statuses={statusNames}
          billCategories={categoryNames}
          filters={filters}
          onFilterChange={handleFilterChange}
          // Deductions
          showDeductionsFilter={true}
          deductionOptions={DEDUCTION_OPTIONS}
          selectedDeductions={visibleDeductions}
          onDeductionsChange={handleDeductionsChange}
        />
      </Box>

      {isMobile ? (
        <Stack gap="sm">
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
            w="100%"
          />
          <Group w="100%">
            {selectedRows.length > 0 && (
              <Badge size="lg" variant="filled" color="blue" flex={1}>
                {selectedRows.length} selected
              </Badge>
            )}
            <Button
              leftSection={<IconFileTypeXls size={18} />}
              onClick={handleExport}
              loading={isExporting}
              variant="light"
              fullWidth
              style={{ flex: 1 }}
            >
              Export to Excel
            </Button>
          </Group>
        </Stack>
      ) : (
        <Group justify="space-between" align="end">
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
          <Group>
            {selectedRows.length > 0 && (
              <Badge size="lg" variant="filled" color="blue">
                {selectedRows.length} selected
              </Badge>
            )}
            <Button
              leftSection={<IconFileTypeXls size={18} />}
              onClick={handleExport}
              loading={isExporting}
              variant="light"
            >
              Export to Excel
            </Button>
          </Group>
        </Group>
      )}

      <Paper style={{ background: "transparent" }}>
        <LoadingOverlay visible={loading} />

        <InvoiceTable
          data={invoices}
          columns={columns}
          sort={true}
          actions={false}
          multiSelection={true}
          selection={selectedRows}
          onSelectionChange={setSelectedRows}
          externalSortBy={sortBy}
          externalSortDirection={sortOrder === 'asc'}
          onSortChange={handleSortChange}
        />

        {/* Pagination Control */}
        <Group justify={isMobile ? 'center' : 'flex-end'} mt="md">
          <Text size="sm" c="dimmed">
            Showing {invoices.length} of {totalRecords} records
          </Text>
          <Pagination
            total={totalPages}
            value={activePage}
            onChange={handlePageChange}
            disabled={loading}
            color="indigo"
            siblings={isMobile ? 0 : 1}
            boundaries={1}
            size={isMobile ? "sm" : "md"}
          />
        </Group>
      </Paper>
    </Stack>
  );
};

export default DeductionsPage;
