// Staff Dashboard - Full Design with Charts & Graphs
import { useState, useEffect } from 'react';
import {
    SimpleGrid,
    Stack,
    Grid,
    Paper,
    Button,
    Title,
    Group,
    Text,
    Badge,
    RingProgress,
    Center,
    Card,
    Divider,
    Progress,
    ThemeIcon,
    ScrollArea
} from '@mantine/core';
import {
    BarChart, Bar, LineChart, Line,
    XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts';
import {
    IconFilePlus,
    IconCheckbox,
    IconAlertCircle,
    IconClock,
    IconFiles,
    IconArrowRight,
    IconBuildingSkyscraper,
    IconFileInvoice,
    IconTrendingUp,
    IconCalendarStats,
    IconMoneybag
} from '@tabler/icons-react';
import { useNavigate } from 'react-router-dom';
import { useAppState } from '@lib/appState';
import { axios } from '@lib/axios';
import { notifications } from '@mantine/notifications';

// Reusing existing components
import { InvoiceTable } from '@components/default/InvoiceTable';
import { KpiCard } from '@components/dashboard/KpiCard';
import { ChartSkeleton } from '@components/dashboard/ChartSkeleton';
import { InvoiceStatusDonutChart } from '@components/dashboard/InvoiceStatusDonutChart';

interface StaffStats {
    underProcess: number;
    paid: number;
    creditNotIssued: number;
    cancelled: number;
    totalInvoices: number;
    projectBudget: number;
    consumedBudget: number;
    totalAmount: number;
    thisMonthAmount: number;
}

const StaffDashboard = () => {
    const navigate = useNavigate();
    const appState = useAppState();
    const [loading, setLoading] = useState(true);

    // State
    const [stats, setStats] = useState<StaffStats | null>(null);
    const [myInvoices, setMyInvoices] = useState<any[]>([]);

    // Chart State
    const [monthlyTrendData, setMonthlyTrendData] = useState<any[]>([]);
    const [weeklyActivityData, setWeeklyActivityData] = useState<any[]>([]);
    const [categoryBreakdown, setCategoryBreakdown] = useState<any[]>([]);
    const [invoiceStatusDonut, setInvoiceStatusDonut] = useState<any[]>([]);

    useEffect(() => {
        const fetchDashboardData = async () => {
            try {
                const response = await axios.get('/api/v1/invoices/dashboard/stats');
                const data = response.data;

                setStats(data.stats);
                setMyInvoices(data.recentInvoices);

                // Add slight offsets to identical trend values so Rechart lines don't perfectly overlap
                const offsetTrends = (data.monthlyTrendData || []).map((trend: any) => {
                    const approved = trend.approved || 0;
                    const waiting = trend.waiting || 0;
                    const declined = trend.declined || 0;
                    
                    return {
                        ...trend,
                        approved: approved,
                        waiting: waiting === approved ? waiting + 0.02 : waiting,
                        declined: declined === approved || declined === waiting ? declined + 0.04 : declined
                    };
                });
                setMonthlyTrendData(offsetTrends);

                setWeeklyActivityData(data.weeklyActivityData);
                setCategoryBreakdown(data.categoryBreakdown);

                // Derive Donut Data from Stats
                setInvoiceStatusDonut(data.byStatus || []);

            } catch (error) {
                console.error("Failed to fetch dashboard stats", error);
                notifications.show({
                    title: 'Error',
                    message: 'Failed to load dashboard data',
                    color: 'red'
                });
            } finally {
                setLoading(false);
            }
        };

        fetchDashboardData();
    }, []);

    const budgetPercentage = stats && stats.projectBudget > 0
        ? Math.round((stats.consumedBudget / stats.projectBudget) * 100)
        : 0;

    const formatCurrency = (val: number) => `₹${(val / 100000).toFixed(1)}L`;

    return (
        <Stack gap="xl" pb="xl" pos="relative">
            {/* Header Section */}
            <Paper p="xl" radius="md" withBorder shadow="xs"
                style={{ background: 'light-dark(linear-gradient(135deg, var(--mantine-color-blue-0) 0%, var(--mantine-color-indigo-0) 100%), var(--mantine-color-dark-8))' }}>
                <Group justify="space-between" align="flex-start">
                    <Stack gap="xs">
                        <Group gap="xs">
                            <IconBuildingSkyscraper size={20} />
                            <Text size="sm" c="dimmed" fw={500}>Assigned Project</Text>
                        </Group>
                        <Title order={2}>{appState.projectName || 'Metro Expansion Phase II'}</Title>
                        <Group gap="sm">
                            <Badge variant="dot" color="green" size="lg">Active</Badge>
                            <Badge variant="light" color="blue" size="lg">Staff Member</Badge>
                        </Group>
                    </Stack>

                    <Button
                        leftSection={<IconFilePlus size={20} />}
                        size="md"
                        variant="filled"
                        onClick={() => navigate('/staff/invoices')}
                    >
                        Create New Invoice
                    </Button>
                </Group>
            </Paper>

            {/* KPI Cards Row */}
            <SimpleGrid cols={{ base: 2, sm: 3, lg: 6 }}>
                {loading ? (
                    Array(6).fill(0).map((_, i) => <ChartSkeleton key={i} type="kpi" />)
                ) : (
                    <>
                        <KpiCard
                            title="Total Invoices"
                            value={stats?.totalInvoices || 0}
                            icon={IconFileInvoice}
                            color="blue"
                        />
                        <KpiCard
                            title="Under Process"
                            value={stats?.underProcess || 0}
                            icon={IconClock}
                            color="blue"
                        />
                        <KpiCard
                            title="Paid"
                            value={stats?.paid || 0}
                            icon={IconCheckbox}
                            color="teal"
                        />
                        <KpiCard
                            title="Credit Note Issued"
                            value={stats?.creditNotIssued || 0}
                            icon={IconFiles}
                            color="yellow"
                        />
                        <KpiCard
                            title="Cancelled"
                            value={stats?.cancelled || 0}
                            icon={IconAlertCircle}
                            color="red"
                        />
                        <KpiCard
                            title="This Month"
                            value={formatCurrency(stats?.thisMonthAmount || 0)}
                            icon={IconMoneybag}
                            color="violet"
                        />
                    </>
                )}
            </SimpleGrid>

            {/* Charts Row 1 */}
            <Grid gutter="lg">
                {/* Monthly Trend Area Chart */}
                <Grid.Col span={{ base: 12, lg: 8 }}>
                    {loading ? (
                        <ChartSkeleton type="bar" />
                    ) : (
                        <Card withBorder padding="lg" radius="md" shadow="sm" h="100%">
                            <Card.Section withBorder inheritPadding py="sm">
                                <Group justify="space-between">
                                    <Group gap="xs">
                                        <ThemeIcon size="sm" variant="light" color="blue">
                                            <IconTrendingUp size={14} />
                                        </ThemeIcon>
                                        <Text fw={600}>Invoice Submission Trends</Text>
                                    </Group>
                                    <Badge variant="light" color="gray" size="sm">Last 6 Months</Badge>
                                </Group>
                            </Card.Section>

                            <ResponsiveContainer width="100%" height={350} style={{ paddingBottom: '0' }}>
                                <LineChart data={monthlyTrendData} margin={{ top: 20, right: 30, left: -20, bottom: -10 }}>
                                    <XAxis
                                        dataKey="month"
                                        tick={{ fontSize: 12, fill: 'var(--mantine-color-dimmed)' }}
                                        tickLine={false}
                                        axisLine={false}
                                    />
                                    <YAxis
                                        allowDecimals={false}
                                        tick={{ fontSize: 12, fill: 'var(--mantine-color-dimmed)' }}
                                        tickLine={false}
                                        axisLine={false}
                                    />
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--mantine-color-gray-2)" />
                                    <Tooltip
                                        // eslint-disable-next-line @typescript-eslint/no-explicit-any
                                        formatter={(value: any) => Math.floor(Number(value || 0)) as any}
                                        contentStyle={{
                                            borderRadius: 4,
                                            boxShadow: 'var(--mantine-shadow-sm)',
                                            border: '1px solid var(--mantine-color-gray-3)',
                                            fontSize: '12px'
                                        }}
                                    />
                                    <Legend iconType="circle" verticalAlign="bottom" height={36} wrapperStyle={{ paddingTop: '20px' }} />
                                    <Line
                                        name="Approved"
                                        type="monotone"
                                        dataKey="approved"
                                        stroke="var(--mantine-color-teal-6)"
                                        strokeWidth={2}
                                        dot={{ r: 4, fill: 'var(--mantine-color-teal-6)' }}
                                        activeDot={{ r: 6 }}
                                        animationDuration={2000}
                                        animationEasing="ease-out"
                                    />
                                    <Line
                                        name="Waiting for Approval"
                                        type="monotone"
                                        dataKey="waiting"
                                        stroke="var(--mantine-color-yellow-6)"
                                        strokeWidth={2}
                                        dot={{ r: 4, fill: 'var(--mantine-color-yellow-6)' }}
                                        activeDot={{ r: 6 }}
                                        animationDuration={2000}
                                        animationEasing="ease-out"
                                    />
                                    <Line
                                        name="Declined"
                                        type="monotone"
                                        dataKey="declined"
                                        stroke="var(--mantine-color-red-6)"
                                        strokeWidth={2}
                                        dot={{ r: 4, fill: 'var(--mantine-color-red-6)' }}
                                        activeDot={{ r: 6 }}
                                        animationDuration={2000}
                                        animationEasing="ease-out"
                                    />
                                </LineChart>
                            </ResponsiveContainer>
                        </Card>
                    )}
                </Grid.Col>

                {/* Invoice Status Donut */}
                <Grid.Col span={{ base: 12, lg: 4 }}>
                    {loading ? (
                        <ChartSkeleton type="donut" />
                    ) : (
                        <div style={{ height: '100%' }}>
                            <InvoiceStatusDonutChart data={invoiceStatusDonut} />
                        </div>
                    )}
                </Grid.Col>
            </Grid>

            {/* Charts Row 2 */}
            <Grid gutter="lg">
                {/* Weekly Activity Bar Chart */}
                <Grid.Col span={{ base: 12, md: 6 }}>
                    {loading ? (
                        <ChartSkeleton type="bar" height={220} />
                    ) : (
                        <Card withBorder padding="lg" radius="md" shadow="sm">
                            <Card.Section withBorder inheritPadding py="sm">
                                <Group gap="xs">
                                    <ThemeIcon size="sm" variant="light" color="orange">
                                        <IconCalendarStats size={14} />
                                    </ThemeIcon>
                                    <Text fw={600}>Weekly Activity</Text>
                                </Group>
                            </Card.Section>

                            <ResponsiveContainer width="100%" height={250}>
                                <BarChart data={weeklyActivityData} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--mantine-color-gray-2)" />
                                    <XAxis
                                        dataKey="day"
                                        tick={{ fontSize: 12, fill: 'var(--mantine-color-dimmed)' }}
                                        tickLine={false}
                                        axisLine={false}
                                    />
                                    <YAxis
                                        tick={{ fontSize: 12, fill: 'var(--mantine-color-dimmed)' }}
                                        tickLine={false}
                                        axisLine={false}
                                    />
                                    <Tooltip
                                        contentStyle={{
                                            borderRadius: 4,
                                            boxShadow: 'var(--mantine-shadow-sm)',
                                            border: '1px solid var(--mantine-color-gray-3)',
                                            fontSize: '12px'
                                        }}
                                        cursor={{ fill: 'var(--mantine-color-gray-0)' }}
                                    />
                                    <Bar
                                        name="Invoices"
                                        dataKey="invoices"
                                        fill="var(--mantine-color-orange-5)"
                                        radius={[4, 4, 0, 0]}
                                        barSize={30}
                                        animationDuration={2000}
                                        animationEasing="ease-out"
                                    />
                                </BarChart>
                            </ResponsiveContainer>
                        </Card>
                    )}
                </Grid.Col>

                {/* Category Breakdown */}
                <Grid.Col span={{ base: 12, md: 6 }}>
                    <Card withBorder padding="lg" radius="md" shadow="sm">
                        <Card.Section withBorder inheritPadding py="sm">
                            <Text fw={600}>Spending by Category</Text>
                        </Card.Section>

                        <ScrollArea h={250} offsetScrollbars>
                            <Stack gap="md" mt="md" pr="xs">
                                {categoryBreakdown.map((cat, i) => (
                                    <div key={i}>
                                        <Group justify="space-between" mb={4}>
                                            <Text size="sm" fw={500}>{cat.category}</Text>
                                            <Text size="sm" c="dimmed">{formatCurrency(cat.amount)}</Text>
                                        </Group>
                                        <Progress
                                            value={(cat.amount / 450000) * 100}
                                            color={['blue', 'teal', 'orange', 'violet', 'gray'][i % 5]}
                                            size="md"
                                            radius="xl"
                                        />
                                    </div>
                                ))}
                            </Stack>
                        </ScrollArea>
                    </Card>
                </Grid.Col>
            </Grid>

            {/* Bottom Section */}
            <Grid gutter="lg">
                {/* Recent Invoices Table */}
                <Grid.Col span={{ base: 12, lg: 8 }}>
                    <Stack gap="md">
                        <Group justify="space-between" align="center">
                            <Title order={6}>Recent Submissions</Title>
                            <Button
                                variant="subtle"
                                size="xs"
                                rightSection={<IconArrowRight size={14} />}
                                onClick={() => navigate('/staff/invoices')}
                            >
                                View All
                            </Button>
                        </Group>

                        <Paper withBorder radius="md" shadow="sm">
                            {loading ? (
                                <ChartSkeleton type="table" />
                            ) : (
                                <InvoiceTable
                                    data={myInvoices}
                                    dashboardTable={true}
                                    detailPathPrefix="/staff/invoice"
                                />
                            )}
                        </Paper>
                    </Stack>
                </Grid.Col>

                {/* Right Side Widgets */}
                <Grid.Col span={{ base: 12, lg: 4 }}>
                    <Stack gap="lg">
                        {/* Budget Ring */}
                        <Card withBorder padding="lg" radius="md" shadow="sm">
                            <Card.Section withBorder inheritPadding py="sm">
                                <Text fw={600}>Budget Utilization</Text>
                            </Card.Section>

                            <Center mt="lg" mb="md">
                                <RingProgress
                                    size={180}
                                    thickness={18}
                                    roundCaps
                                    sections={[{ value: budgetPercentage, color: budgetPercentage > 75 ? 'red' : budgetPercentage > 50 ? 'yellow' : 'blue' }]}
                                    label={
                                        <Center>
                                            <Stack gap={0} align="center">
                                                <Text fw={700} size="xl">{budgetPercentage}%</Text>
                                                <Text size="xs" c="dimmed">Used</Text>
                                            </Stack>
                                        </Center>
                                    }
                                />
                            </Center>

                            <Divider my="sm" />

                            <Stack gap="xs">
                                <Group justify="space-between">
                                    <Text size="sm" c="dimmed">Total Budget</Text>
                                    <Text size="sm" fw={600}>₹{(stats?.projectBudget || 0).toLocaleString('en-IN')}</Text>
                                </Group>
                                <Group justify="space-between">
                                    <Text size="sm" c="dimmed">Consumed</Text>
                                    <Text size="sm" fw={600} c={budgetPercentage > 75 ? 'red' : 'blue'}>
                                        ₹{(stats?.consumedBudget || 0).toLocaleString('en-IN')}
                                    </Text>
                                </Group>
                                <Group justify="space-between">
                                    <Text size="sm" c="dimmed">Remaining</Text>
                                    <Text size="sm" fw={600} c="teal">
                                        ₹{((stats?.projectBudget || 0) - (stats?.consumedBudget || 0)).toLocaleString('en-IN')}
                                    </Text>
                                </Group>
                            </Stack>
                        </Card>


                    </Stack>
                </Grid.Col>
            </Grid>
        </Stack>
    );
};

export default StaffDashboard;
