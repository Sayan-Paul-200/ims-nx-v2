import  { useEffect, useState } from 'react';
import {
    Container,
    Title,
    Table,
    Pagination,

    Group,
    Select,
    Button,
    Paper,
    Text,
    Badge,
    LoadingOverlay,
    Modal,
    Radio,
    Stack,
    Box,
    Collapse
} from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import { IconFilter } from '@tabler/icons-react';
import { DatePickerInput } from '@mantine/dates';

import { axios } from '@lib/axios';
import dayjs from 'dayjs';
import { AuditLogDetails } from './AuditLogDetails';

interface AuditLog {
    id: string;
    action: string;
    entity: string;
    entityId: string | null;
    details: any;
    userId: string | null;
    userEmail: string | null;
    userName: string | null;
    ipAddress: string | null;
    createdAt: string;
}

const AuditLogsPage = () => {
    const [logs, setLogs] = useState<AuditLog[]>([]);
    const [loading, setLoading] = useState(false);
    const [page, setPage] = useState(1);
    const [limit] = useState(20);


    const [total, setTotal] = useState(0);

    // Filters
    const [entity, setEntity] = useState<string | null>(null);
    const [action, setAction] = useState<string | null>(null);
    const [dateRange, setDateRange] = useState<[Date | null, Date | null]>([null, null]);

    // Clear logs modal
    const [clearLogsModalOpen, setClearLogsModalOpen] = useState(false);
    const [selectedTimeRange, setSelectedTimeRange] = useState<string>('');
    const [deletingLogs, setDeletingLogs] = useState(false);

    const fetchLogs = async () => {
        setLoading(true);
        try {
            const params: any = { page, limit };

            if (entity) params.entity = entity;
            if (action) params.action = action;

            if (dateRange[0]) {
                const start = new Date(dateRange[0]);
                if (!isNaN(start.getTime())) {
                    params.startDate = start.toISOString();
                }
            }

            if (dateRange[1]) {
                const end = new Date(dateRange[1]);
                if (!isNaN(end.getTime())) {
                    params.endDate = end.toISOString();
                }
            }

            const response = await axios.get('/api/v1/audit-logs', { params });
            setLogs(response.data.data);
            setTotal(response.data.meta.total || 0);
        } catch (error) {
            console.error('Failed to fetch audit logs', error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        // Prevent calling API when only one date is selected
        if (dateRange[0] && !dateRange[1]) return;
        fetchLogs();
        window.scrollTo({ top: 0, behavior: 'smooth' }); // Auto-scroll to top
    }, [page, entity, action, dateRange]);

    const handleClearFilters = () => {
        setEntity(null);
        setAction(null);
        setDateRange([null, null]);
        setPage(1);
    };

    const getActionColor = (action: string) => {
        switch (action) {
            case 'CREATE':
                return '#c2fcd0ff'; // Light green
            case 'UPDATE':
                return '#bad7fdff'; // Light gray-blue
            case 'DELETE':
                return '#FFE2E2'; // Light red
            case 'LOGIN':
                return '#e0c9faff'; // Light purple
            case 'UPDATE_PROFILE':
                return '#cce2f8ff'; // Light gray
            case 'BULK_IMPORT':
                return '#E0F2FE'; // Light blue
            default:
                return '#F1F5F9'; // Default gray
        }
    };

    const getActionTextColor = (action: string) => {
        switch (action) {
            case 'CREATE':
                return '#0F766E'; // Dark green
            case 'UPDATE':
                return '#1E40AF'; // Dark blue
            case 'DELETE':
                return '#B91C1C'; // Dark red
            case 'LOGIN':
                return '#6D28D9'; // Dark purple
            case 'UPDATE_PROFILE':
                return '#334155'; // Dark gray
            case 'BULK_IMPORT':
                return '#0369A1'; // Dark blue
            default:
                return '#475569'; // Default dark gray
        }
    };

    const isMobile = useMediaQuery('(max-width: 768px)');
    const [showFilters, setShowFilters] = useState(false);

    const MobileAuditLogCard = ({ log }: { log: AuditLog }) => (
        <Paper p="md" withBorder mb="sm" radius="md" style={{ position: 'relative' }}>
            <Group justify="space-between" mb="xs">
                <Badge 
                    style={{ backgroundColor: getActionColor(log.action), color: getActionTextColor(log.action) }} 
                    radius="sm" 
                    variant="filled"
                    size="sm"
                >
                    {log.action}
                </Badge>
                <Text size="xs" c="dimmed">{dayjs(log.createdAt).format('YYYY-MM-DD HH:mm')}</Text>
            </Group>
            <Text size="sm" fw={500} lineClamp={1} mb={2}>
                {log.entity}
            </Text>
            <Group gap="xs" mb="xs">
                <Text size="xs" c="dimmed">User:</Text>
                <Text size="xs">{log.userName || log.userEmail || 'Unknown'}</Text>
            </Group>
            <AuditLogDetails details={log.details} action={log.action} />
        </Paper>
    );

    const rows = logs.map((log) => (
        <Table.Tr key={log.id} style={{ borderBottom: '1px solid #f1f3f5' }}>
            <Table.Td py="md" style={{ width: '15%' }}>
                <Text fz={13} c="#64748b">
                    {dayjs(log.createdAt).format('YYYY-MM-DD HH:mm:ss')}
                </Text>
            </Table.Td>
            <Table.Td py="md" style={{ width: '15%' }}>
                <Badge 
                    style={{ backgroundColor: getActionColor(log.action), color: getActionTextColor(log.action) }} 
                    radius="sm" 
                    variant="filled"
                >
                    {log.action}
                </Badge>
            </Table.Td>
            <Table.Td py="md" style={{ width: '15%' }}>
                <Text fz={13} fw={700} c="#1a1b1e" style={{ textTransform: 'uppercase' }}>{log.entity}</Text>
            </Table.Td>
            <Table.Td py="md" style={{ width: '25%' }}>
                <Stack gap={0}>
                    <Text fz={13} fw={700} c="#1a1b1e">{log.userName || 'System Admin'}</Text>
                    <Text fz={11} c="#64748b">{log.userEmail || 'admin@invoice-system.local'}</Text>
                </Stack>
            </Table.Td>
            <Table.Td py="md" style={{ width: '15%' }}>
                <Text fz={13} c="#64748b">{log.ipAddress || '127.0.0.1'}</Text>
            </Table.Td>
            <Table.Td>
                <AuditLogDetails details={log.details} action={log.action} />
            </Table.Td>
        </Table.Tr>
    ));

    return (
        <Container fluid px={0} py="md" pb="xl">

            <Collapse in={!isMobile || showFilters}>
                <Paper p="md" mb="lg" withBorder radius="md">
                    <Group align="flex-end" justify="space-between">
                        {/* Data Filters */}
                        <Group gap="md" grow={isMobile}>
                            <Select
                                label={<Text size="xs" c="dimmed" fw={600} style={{ letterSpacing: '0.05em' }} mb={4}>ENTITY</Text>}
                                placeholder="Filter by Entity"
                                data={['INVOICE', 'USER', 'PROJECT', 'MASTER_DATA', 'AUTH']}
                                value={entity}
                                onChange={(val) => { setEntity(val); setPage(1); }}
                                clearable
                                size="sm"
                                w={200}
                                radius="md"
                            />
                            <Select
                                label={<Text size="xs" c="dimmed" fw={600} style={{ letterSpacing: '0.05em' }} mb={4}>ACTION</Text>}
                                placeholder="Filter by Action"
                                data={['CREATE', 'UPDATE', 'DELETE', 'LOGIN', 'BULK_IMPORT']}
                                value={action}
                                onChange={(val) => { setAction(val); setPage(1); }}
                                clearable
                                size="sm"
                                w={200}
                                radius="md"
                            />
                            <DatePickerInput
                                type="range"
                                label={<Text size="xs" c="dimmed" fw={600} style={{ letterSpacing: '0.05em' }} mb={4}>DATE RANGE</Text>}
                                placeholder="Pick dates"
                                leftSection={<img src="/calender.svg" alt="Calendar" style={{ width: 16, height: 16 }} />}
                                value={dateRange}
                                onChange={(val) => { setDateRange((val || [null, null]) as any); setPage(1); }}
                                clearable
                                size="sm"
                                w={250}
                                radius="md"
                            />
                        </Group>

                        {/* Action Buttons */}
                        <Group justify="flex-end" gap="sm">
                            <Button
                                onClick={handleClearFilters}
                                variant={entity || action || dateRange[0] || dateRange[1] ? "filled" : "default"}
                                color={entity || action || dateRange[0] || dateRange[1] ? "orange" : "gray"}
                                size="sm"
                                radius="md"
                                leftSection={<IconFilter size={16} color={entity || action || dateRange[0] || dateRange[1] ? "white" : "gray"} />}
                                disabled={!entity && !action && !dateRange[0] && !dateRange[1]}
                            >
                                <Text size="sm" c={entity || action || dateRange[0] || dateRange[1] ? "white" : "dimmed"} fw={500}>Clear</Text>
                            </Button>
                            <Button
                                onClick={() => setClearLogsModalOpen(true)}
                                variant="outline"
                                color="red"
                                size="sm"
                                radius="md"
                                style={{ borderColor: '#ffe3e3' }}
                            >
                                <Text size="sm" c="red" fw={500}>Clear Logs</Text>
                            </Button>
                        </Group>
                    </Group>
                </Paper>
            </Collapse>

            {/* Clear Logs Modal */}
            <Modal
                opened={clearLogsModalOpen}
                onClose={() => {
                    setClearLogsModalOpen(false);
                    setSelectedTimeRange('');
                }}
                title="Clear Audit Logs"
                centered
            >
                <Stack>
                    <Text size="sm" c="dimmed">
                        Select the time range for logs to delete:
                    </Text>
                    <Radio.Group
                        value={selectedTimeRange}
                        onChange={setSelectedTimeRange}
                    >
                        <Stack mt="xs">
                            <Radio value="24h" label="Last 24 hours" />
                            <Radio value="7d" label="Last 7 days" />
                            <Radio value="15d" label="Last 15 days" />
                            <Radio value="1m" label="Last 1 month" />
                            <Radio value="all" label="All time" />
                        </Stack>
                    </Radio.Group>
                    <Group justify="flex-end" mt="md">
                        <Button
                            variant="outline"
                            onClick={() => {
                                setClearLogsModalOpen(false);
                                setSelectedTimeRange('');
                            }}
                        >
                            Cancel
                        </Button>
                        <Button
                            color="red"
                            disabled={!selectedTimeRange}
                            loading={deletingLogs}
                            onClick={async () => {
                                setDeletingLogs(true);
                                try {
                                    await axios.delete(`/api/v1/audit-logs?timeRange=${selectedTimeRange}`);
                                    setClearLogsModalOpen(false);
                                    setSelectedTimeRange('');
                                    await fetchLogs(); // Reload logs
                                } catch (error) {
                                    console.error('Failed to delete logs:', error);
                                } finally {
                                    setDeletingLogs(false);
                                }
                            }}
                        >
                            Confirm Clear Logs
                        </Button>
                    </Group>
                </Stack>
            </Modal>

            <Box pos="relative">
                <LoadingOverlay visible={loading} zIndex={1000} overlayProps={{ radius: "sm", blur: 2 }} />

                {logs.length === 0 ? (
                    <Paper p="xl" withBorder>
                        <Text ta="center" c="dimmed">No logs found.</Text>
                    </Paper>
                ) : isMobile ? (
                    <Stack gap="sm">
                        {logs.map((log) => (
                            <MobileAuditLogCard key={log.id} log={log} />
                        ))}
                    </Stack>
                ) : (
                    <Paper p="md" withBorder>
                        <Table horizontalSpacing="sm" verticalSpacing="md" mt="md" highlightOnHover>
                            <Table.Thead>
                                <Table.Tr>
                                    <Table.Th w="15%"><Text fz={11} fw={700} c="dimmed" style={{ letterSpacing: '0.05em' }}>TIMESTAMP</Text></Table.Th>
                                    <Table.Th w="15%"><Text fz={11} fw={700} c="dimmed" style={{ letterSpacing: '0.05em' }}>ACTION</Text></Table.Th>
                                    <Table.Th w="15%"><Text fz={11} fw={700} c="dimmed" style={{ letterSpacing: '0.05em' }}>ENTITY</Text></Table.Th>
                                    <Table.Th w="25%"><Text fz={11} fw={700} c="dimmed" style={{ letterSpacing: '0.05em' }}>USER</Text></Table.Th>
                                    <Table.Th w="15%"><Text fz={11} fw={700} c="dimmed" style={{ letterSpacing: '0.05em' }}>IP ADDRESS</Text></Table.Th>
                                    <Table.Th w="15%"><Text fz={11} fw={700} c="dimmed" style={{ letterSpacing: '0.05em' }}>DETAILS</Text></Table.Th>
                                </Table.Tr>
                            </Table.Thead>
                            <Table.Tbody>
                                {rows}
                            </Table.Tbody>
                        </Table>
                    </Paper>
                )}

                {logs.length > 0 && (
                    <Group justify="space-between" mt="md" align="center">
                        <Text size="sm" c="dimmed">
                            Showing {(page - 1) * limit + 1} to {Math.min(page * limit, total)} of {total} results
                        </Text>
                        <Pagination 
                            total={Math.ceil(total / limit)} 
                            value={page} 
                            onChange={setPage} 
                            color="blue"
                            size="sm"
                            radius="sm"
                            withEdges
                        />
                    </Group>
                )}
            </Box>
        </Container>
    );
};

export default AuditLogsPage;
