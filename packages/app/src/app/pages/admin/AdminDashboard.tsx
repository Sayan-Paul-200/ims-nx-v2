
import { useState, useEffect, useCallback } from 'react';
import {
  SimpleGrid,
  Stack,
  Grid,
  Paper,
  // LoadingOverlay,
  UnstyledButton,
  Button,
  Title,
  Group,
  // Text,
  // Box
} from '@mantine/core';


import { KpiCard } from '@components/dashboard/KpiCard'; // This will be replaced by KPIStatsCard
import { DeductionsBox } from '@components/dashboard/DeductionsBox'; // Corrected
import { InvoiceStateBarChart } from '@components/dashboard/InvoiceStateBarChart';
import { InvoiceStatusDonutChart } from '@components/dashboard/InvoiceStatusDonutChart';
import { InvoiceAgeingChart } from '@components/dashboard/InvoiceAgeingChart'; // Added
import { ChartSkeleton } from '@components/dashboard/ChartSkeleton'; // Added

// inside AdminDashboard
import { InvoiceTable } from '@components/default/InvoiceTable';
import { DashboardFilters, FilterState } from '@components/dashboard/DashboardFilters';

import { useNavigate } from 'react-router-dom';
import { useAppState } from '@lib/appState';
import { DashboardService, DashboardStats } from '@lib/services/dashboard';
import { Invoice } from '@lib/invoices';
import { DashboardReportButton } from '@components/dashboard/DashboardReportButton';
import { useMasterData } from '../../context/MasterDataContext';

const AdminDashboard = () => {
  const { role } = useAppState();
  const {
    projects,
    states,
    statuses,
    billCategories
  } = useMasterData();

  // --- State ---
  const [filters, setFilters] = useState<FilterState>({
    project: null,
    state: null,
    status: null,
    billCategory: null,
    dateRange: [null, null]
  });

  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [recentInvoices, setRecentInvoices] = useState<Invoice[]>([]);

  const navigate = useNavigate(); // Added

  // --- Helper: Build Deep Link URL ---
  const buildInvoiceUrl = (overrides: {
    sortBy?: string;
    deductionFilter?: string; // Added
    project?: string;
    state?: string;
    status?: string;
    category?: string;
    dateRange?: [Date | null, Date | null];
    dateType?: string;
  } = {}, page: 'invoices' | 'deductions' = 'invoices') => {
    const params = new URLSearchParams();

    const pProject = overrides.project !== undefined ? overrides.project : filters.project;
    const pState = overrides.state !== undefined ? overrides.state : filters.state;
    const pStatus = overrides.status !== undefined ? overrides.status : filters.status;
    const pCategory = overrides.category !== undefined ? overrides.category : filters.billCategory;
    const pDateRange = overrides.dateRange !== undefined ? overrides.dateRange : filters.dateRange;

    if (overrides.sortBy) params.set('sort-by', overrides.sortBy);
    if (pProject) params.set('project', pProject);
    if (pState) params.set('state', pState);
    if (pStatus) params.set('status', pStatus);
    if (pCategory) params.set('category', pCategory);

    if (pDateRange[0]) params.set('start', pDateRange[0].toISOString());
    if (pDateRange[1]) params.set('end', pDateRange[1].toISOString());
    if (overrides.dateType) params.set('dateType', overrides.dateType);
    if (overrides.deductionFilter) params.set('deductionFilter', overrides.deductionFilter); // Added

    // Default Sort Order for Deductions
    if (page === 'deductions') {
      params.set('sortOrder', 'desc');
    }

    if (pProject) params.set('project', pProject);
    if (pState) params.set('state', pState);
    if (pStatus) params.set('status', pStatus);
    if (pCategory) params.set('category', pCategory);

    if (pDateRange[0]) params.set('start', pDateRange[0].toISOString());
    if (pDateRange[1]) params.set('end', pDateRange[1].toISOString());

    const basePath = role === 'manager' ? '/manager' : '/admin';
    return `${basePath}/${page}?${params.toString()}`;
  };

  const navigateTo = (url: string) => navigate(url); // Added

  // --- Helper: Get ID from List ---
  const getOptionId = (name: string | null, list: { label: string, value: string }[]) => {
    if (!name) return null;
    return list.find(item => item.label === name)?.value || null;
  };

  // --- 2. Load Dashboard Data (Stats + Recent) ---
  const fetchData = useCallback(async () => {
    // Wait for master data to be loaded? 
    // effectively if projects is empty, we might send null ids, which is fine for "All"
    // But ideally we want to ensure we map correctly if filter is set.

    setLoading(true);
    try {
      // 1. Fetch Stats
      const dashboardData = await DashboardService.getStats({
        startDate: filters.dateRange[0],
        endDate: filters.dateRange[1],
        project: getOptionId(filters.project, projects),
        state: getOptionId(filters.state, states),
        status: getOptionId(filters.status, statuses),
        billCategory: getOptionId(filters.billCategory, billCategories),
      });

      // 2. Fetch Recent Invoices (with filters)
      const recentData = await DashboardService.getRecentInvoices(10, {
        startDate: filters.dateRange[0],
        endDate: filters.dateRange[1],
        project: getOptionId(filters.project, projects),
        state: getOptionId(filters.state, states),
        status: getOptionId(filters.status, statuses),
        billCategory: getOptionId(filters.billCategory, billCategories),
      });

      setStats(dashboardData);
      setRecentInvoices(recentData);
    } catch (err) {
      console.error("Failed to load dashboard data", err);
    } finally {
      setLoading(false);
    }
  }, [filters, projects, states, statuses, billCategories]);

  useEffect(() => {
    fetchData();
  }, [filters, fetchData]);

  const [graphsReady, setGraphsReady] = useState(false);
  const [generatingReport, setGeneratingReport] = useState(false);

  // Delay button enablement to ensure charts are fully rendered/animated
  useEffect(() => {
    if (!loading) {
      const timer = setTimeout(() => setGraphsReady(true), 1000); // 1s delay for animations
      return () => clearTimeout(timer);
    } else {
      setGraphsReady(false);
    }
  }, [loading]);



  // --- Derived Options ---
  const options = {
    projects: projects.map(p => p.label).sort(),
    states: states.map(s => s.label).sort(),
    statuses: statuses.map(s => s.label),
    billCategories: billCategories.map(c => c.label).sort(),
  };

  return (
    <Stack gap="lg" p="md">
      {/* <Group justify="space-between">
        {role === 'manager' ? (
          <Title order={2}>Manager Dashboard</Title>
        ) : (
          <Title order={2}>Admin Dashboard</Title>
        )}
      </Group> */}

      {/* <DashboardReportButton
        stats={stats}
        dateRange={filters.dateRange}
        disabled={loading || !stats}
        onGenerateStart={() => setGeneratingReport(true)}
        onGenerateEnd={() => setGeneratingReport(false)}
        filters={filters}
        filterIds={{
          project: getOptionId(filters.project, projects),
          state: getOptionId(filters.state, states),
          status: getOptionId(filters.status, statuses),
          billCategory: getOptionId(filters.billCategory, billCategories),
        }}
        visibleFrom="sm"
      /> */}

      {/* Row 0: Filters */}
      <DashboardFilters
        projects={options.projects}
        states={options.states}
        statuses={options.statuses}
        billCategories={options.billCategories}
        filters={filters}
        onFilterChange={setFilters}
        mobileActions={
          <DashboardReportButton
            stats={stats}
            dateRange={filters.dateRange}
            disabled={loading || !stats}
            onGenerateStart={() => { /* setGeneratingReport(true) */ }}
            onGenerateEnd={() => { /* setGeneratingReport(false) */ }}
            filters={filters}
            filterIds={{
              project: getOptionId(filters.project, projects),
              state: getOptionId(filters.state, states),
              status: getOptionId(filters.status, statuses),
              billCategory: getOptionId(filters.billCategory, billCategories),
            }}
            inline
            fullWidth
          />
        }
      />

      <DashboardReportButton
        stats={stats}
        dateRange={filters.dateRange}
        disabled={loading || !stats}
        onGenerateStart={() => { /* setGeneratingReport(true) */ }}
        onGenerateEnd={() => { /* setGeneratingReport(false) */ }}
        filters={filters}
        filterIds={{
          project: getOptionId(filters.project, projects),
          state: getOptionId(filters.state, states),
          status: getOptionId(filters.status, statuses),
          billCategory: getOptionId(filters.billCategory, billCategories),
        }}
        // No inline -> uses portal to #header-actions
        // visibleFrom="sm" -> only show on desktop (mobile uses filters)
        visibleFrom="sm"
      />

      {/* Row 1: KPI Cards */}
      <Grid gutter="lg">
        {/* 1. Statistics Cards */}
        <Grid.Col span={12}>
          <SimpleGrid cols={{ base: 1, sm: 2, md: 3, lg: 6 }}>
            {loading ? (
              Array(6).fill(0).map((_, i) => <ChartSkeleton key={i} type="kpi" />)
            ) : (
              <>
                <UnstyledButton w="100%" h="100%" onClick={() => navigateTo(buildInvoiceUrl({ sortBy: 'basicAmount' }))}>
                  <KpiCard
                    title="Invoice Basic Value"
                    value={stats?.kpi?.invoiceBasicAmount || 0}
                    icon="/kpi cards/basic.svg"
                    color="blue"
                    isCurrency
                  />
                </UnstyledButton>

                <UnstyledButton w="100%" h="100%" onClick={() => navigateTo(buildInvoiceUrl({ sortBy: 'gstAmount' }))}>
                  <KpiCard
                    title="Invoice GST Amount"
                    value={stats?.kpi?.invoiceGstAmount || 0}
                    icon="/kpi cards/gst.svg"
                    color="teal"
                    isCurrency
                  />
                </UnstyledButton>

                <UnstyledButton w="100%" h="100%" onClick={() => navigateTo(buildInvoiceUrl({ sortBy: 'totalAmount' }))}>
                  <KpiCard
                    title="Total Invoice Amount"
                    value={stats?.kpi?.totalAmount || 0}
                    icon="/kpi cards/total.svg"
                    color="violet"
                    isCurrency
                  />
                </UnstyledButton>

                <UnstyledButton w="100%" h="100%" onClick={() => navigateTo(buildInvoiceUrl({ sortBy: 'netPayable' }))}>
                  <KpiCard
                    title="Net Payable"
                    value={stats?.kpi?.netPayable || 0}
                    icon="/kpi cards/net payable.svg"
                    color="cyan"
                    isCurrency
                  />
                </UnstyledButton>

                <UnstyledButton w="100%" h="100%" onClick={() => navigateTo(buildInvoiceUrl({ sortBy: 'amountPaidByClient' }))}>
                  <KpiCard
                    title="Total Paid by Client"
                    value={stats?.kpi?.amountPaidByClient || 0}
                    icon="/kpi cards/paid by client.svg"
                    color="teal"
                    isCurrency
                  />
                </UnstyledButton>

                <UnstyledButton w="100%" h="100%" onClick={() => navigateTo(buildInvoiceUrl({ sortBy: 'balancePendingAmount' }))}>
                  <KpiCard
                    title="Balance Pending"
                    value={stats?.kpi?.balancePendingAmount || 0}
                    icon="/kpi cards/pending.svg"
                    color="red"
                    isCurrency
                  />
                </UnstyledButton>
              </>
            )}
          </SimpleGrid>
        </Grid.Col>

        {/* 2. Deductions Analysis */}
        <Grid.Col span={{ base: 12, md: 4, lg: 3 }}>
          {loading ? (
            <ChartSkeleton type="deductions" />
          ) : (
            <DeductionsBox
              data={stats?.deductions || {}}
              onItemClick={(label) => navigateTo(buildInvoiceUrl({ sortBy: label }, 'deductions'))}
            />
          )}
        </Grid.Col>

        {/* 3. Bar Chart or Ageing Analysis */}
        <Grid.Col span={{ base: 12, md: 8, lg: 6 }}>
          {loading ? (
            <ChartSkeleton type="bar" />
          ) : (
            filters.status === 'Under Process' ? (
              <div id="ageing-chart" style={{ height: '100%' }}>
                <InvoiceAgeingChart
                  data={stats?.charts?.ageing || []}
                  onBarClick={(data: any) => {
                    // Calculate date range based on bucket
                    const now = new Date();

                    // Determine Date Type (invoiceDate or submissionDate)
                    const dateType = data.series || 'invoiceDate';

                    // Helper to navigate
                    const navToBucket = (days: number) => {
                      const endDate = new Date();
                      endDate.setDate(now.getDate() - days);
                      navigateTo(buildInvoiceUrl({
                        dateRange: [null, endDate],
                        status: 'Under Process',
                        dateType
                      }));
                    };

                    if (data.range === '1 week') navToBucket(7);
                    else if (data.range === '15 days') navToBucket(15);
                    else if (data.range === '1 month') navToBucket(30);
                    else if (data.range === '3 months') navToBucket(90);
                    else if (data.range === '6 months') navToBucket(180);
                    else navigateTo(buildInvoiceUrl({ dateRange: [null, null], status: 'Under Process', dateType }));
                  }}
                />
              </div>
            ) : (
              <div id="state-chart" style={{ height: '100%' }}>
                <InvoiceStateBarChart
                  data={stats?.charts?.byState || []}
                  onBarClick={(state) => navigateTo(buildInvoiceUrl({ state }))}
                  selectedStatus={filters.status}
                />
              </div>
            )
          )}
        </Grid.Col>

        {/* 4. Donut Chart */}
        <Grid.Col span={{ base: 12, md: 12, lg: 3 }}>
          {loading ? (
            <ChartSkeleton type="donut" />
          ) : (
            <div id="status-chart" style={{ height: '100%' }}>
              <InvoiceStatusDonutChart
                data={stats?.charts?.byStatus || []}
                onSectionClick={(status) => navigateTo(buildInvoiceUrl({ status }))}
              />
            </div>
          )}
        </Grid.Col>
      </Grid>

      {/* Row 3: Latest Invoices Table */}
      {/* Latest Invoices Header with Link */}
      <Group justify="space-between" mt="xl" mb="md">
        <Title order={4}>Latest Invoices</Title>
        <Button variant="subtle" size="xs" onClick={() => navigateTo(buildInvoiceUrl({}, 'invoices'))} style={{padding:'8px' , border:'0.5px solid #2b91e8'}}>
          View All Invoices
        </Button>
      </Group>

      {loading ? (
        <ChartSkeleton type="table" />
      ) : (
        <Paper withBorder p="md" radius="md" shadow="none">
          <InvoiceTable
            data={recentInvoices}
            dashboardTable={true}
            detailPathPrefix={role === 'manager' ? '/manager/invoices' : '/admin/invoices'}
          />
        </Paper>
      )}

    </Stack>
    
  );
};

export default AdminDashboard;
