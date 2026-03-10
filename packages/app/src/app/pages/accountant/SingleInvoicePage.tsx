import { useParams, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import {
    Paper,
    Text,
    Group,
    Stack,
    Button,
    Grid,
    ThemeIcon,
    Badge,
    Avatar,
    Divider,
    Container,
    Title,
    LoadingOverlay,
    Anchor,
    Modal,
    Box,
    ScrollArea,
    Textarea
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import {
    IconFileInvoice,
    IconDownload,
    IconArrowLeft,
    IconBuildingSkyscraper,
    IconCalendar,
    IconCurrencyRupee,
    IconCheck,
    IconX,
    IconHistory,
    IconCircleMinus,
    IconFileText,
    IconSend,
    IconCash
} from '@tabler/icons-react';
import { axios } from '@lib/axios';
import { PDFDownloadLink } from '@react-pdf/renderer';
import { formatDateToDisplay, formatDateTimeToDisplay } from '@lib/date';
import { notifications } from '@mantine/notifications';
import classes from '../admin/Invoices/SingleInvoicePage.module.scss';
import { InvoicePDF } from '../admin/Invoices/InvoicePDF';
import { getFileUrl } from '../../utils/urlUtils';

export default function AccountantSingleInvoicePage() {
    const { id } = useParams();
    const navigate = useNavigate();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const [invoice, setInvoice] = useState<any | null>(null);
    const [loading, setLoading] = useState(true);

    // Accountant Actions
    const [opened, { open, close }] = useDisclosure(false);
    const [actionType, setActionType] = useState<'Approved' | 'Decline' | null>(null);
    const [isUpdating, setIsUpdating] = useState(false);
    
    // Rejection State
    const [rejectionReason, setRejectionReason] = useState('');
    const [rejectionError, setRejectionError] = useState('');

    const wordCount = rejectionReason.trim().split(/\s+/).filter(word => word.length > 0).length;

    // Reset state on close
    const handleCloseModal = () => {
        close();
        setRejectionReason('');
        setRejectionError('');
    };

    useEffect(() => {
        const fetchInvoice = async () => {
            try {
                const response = await axios.get(`/api/v1/invoices/${id}`);
                const data = response.data;
                // Fallback for accountantStatus if shadowed
                if (data.accStatus && !data.accountantStatus) {
                    data.accountantStatus = data.accStatus;
                }

                // Parse updateHistory if it's a string (JSONB from database)
                if (data.updateHistory && typeof data.updateHistory === 'string') {
                    try {
                        data.updateHistory = JSON.parse(data.updateHistory);
                    } catch (e) {
                        console.error('Failed to parse updateHistory:', e);
                        data.updateHistory = [];
                    }
                }

                if (data.supportingDocuments && typeof data.supportingDocuments === 'string') {
                    try {
                        data.supportingDocuments = JSON.parse(data.supportingDocuments);
                    } catch (e) {
                        console.error('Failed to parse supportingDocuments:', e);
                        data.supportingDocuments = [];
                    }
                }

                setInvoice(data);
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            } catch (error: any) {
                console.error("Failed to fetch invoice", error);
                const apiError = error.response?.data?.error || error.message;
                const debugInfo = error.response?.data?.debug ? JSON.stringify(error.response.data.debug) : '';
                notifications.show({
                    title: 'Error Loading Invoice',
                    message: `${apiError} ${debugInfo}`,
                    color: 'red',
                    autoClose: false
                });
            } finally {
                setLoading(false);
            }
        };

        if (id) {
            fetchInvoice();
        }
    }, [id]);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const formatCurrency = (val: any) =>
        new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(Number(val || 0));

    const handleActionClick = (type: 'Approved' | 'Decline') => {
        setActionType(type);
        open();
    };

    const confirmAction = async () => {
        if (!actionType || !invoice) return;

        // Validation for Decline Action
        if (actionType === 'Decline') {
            if (wordCount < 10) {
                setRejectionError(`Minimum 10 words required. Current tally: ${wordCount} words.`);
                return;
            }
            setRejectionError('');
        }

        setIsUpdating(true);
        try {
            const payload: any = { accountantStatus: actionType };
            if (actionType === 'Decline') {
                payload.rejectionReason = rejectionReason;
            }

            const response = await axios.patch(`/api/v1/invoices/${id}`, payload);
            const data = response.data;
            if (data.accStatus && !data.accountantStatus) {
                data.accountantStatus = data.accStatus;
            }
            setInvoice(data);
            notifications.show({
                title: 'Success',
                message: `Invoice ${actionType === 'Approved' ? 'Approved' : 'Declined'} successfully`,
                color: 'green'
            });
            handleCloseModal();
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } catch (error: any) {
            console.error("Failed to update invoice status", error);
            const apiError = error.response?.data?.error || error.message;
            notifications.show({
                title: 'Error',
                message: apiError || 'Failed to update status',
                color: 'red'
            });
        } finally {
            setIsUpdating(false);
        }
    };

    if (loading) return <LoadingOverlay visible={true} />;

    if (!invoice) return (
        <Container size="md" py="xl">
            <Text c="dimmed" ta="center">Invoice not found</Text>
            <Button variant="subtle" onClick={() => navigate(-1)} leftSection={<IconArrowLeft size={16} />}>
                Back
            </Button>
        </Container>
    );

    return (
        <Container size="xl" py="md" className={classes.pageContainer}>
            <Stack gap="md">
                {/* Top Navigation */}
                <Group justify="space-between" align="center">
                    <Anchor 
                        className={classes.backLink}
                        onClick={() => navigate(-1)}
                    >
                        <IconArrowLeft size={16} /> Back
                    </Anchor>

                    <Group gap="xs">
                        {/* Only show actions if status is Paid (or implies readiness for accountant) */}
                        <Button
                            color="green"
                            leftSection={<IconCheck size={18} />}
                            onClick={() => handleActionClick('Approved')}
                            disabled={invoice.accountantStatus === 'Approved'}
                            radius="md"
                            size="sm"
                        >
                            Approve
                        </Button>
                        <Button
                            color="red"
                            leftSection={<IconX size={18} />}
                            onClick={() => handleActionClick('Decline')}
                            variant={invoice.accountantStatus === 'Decline' ? 'filled' : 'outline'}
                            disabled={invoice.accountantStatus === 'Decline'}
                            radius="md"
                            size="sm"
                        >
                            Decline
                        </Button>

                        <PDFDownloadLink
                            document={<InvoicePDF invoice={invoice} />}
                            fileName={`invoice_${invoice.invoiceNumber}.pdf`}
                        >
                            {({ loading }) => (
                                <Button
                                    leftSection={<IconDownload size={18} />}
                                    color="blue"
                                    variant="light"
                                    radius="md"
                                    size="sm"
                                >
                                    Download Invoice PDF
                                </Button>
                            )}
                        </PDFDownloadLink>
                    </Group>
                </Group>

                {/* Header Card */}
                <Paper p={{ base: 'md', sm: 'xl' }} radius="lg" className={classes.headerCard}>
                    <Group justify="space-between" align="flex-start">
                        <Group gap="lg" wrap="nowrap" align="flex-start">
                            <ThemeIcon size={52} radius="md" variant="light" color="blue">
                                <IconFileInvoice size={30} />
                            </ThemeIcon>
                            <div>
                                <Title order={2} className={classes.sectionTitle}>{invoice.invoiceNumber}</Title>
                                <Text c="dimmed" size="xs" fw={500}>CREATED ON {formatDateTimeToDisplay(invoice.createdAt)}</Text>
                                <Group gap="xs" mt={8}>
                                    {(() => {
                                        const status = invoice.status;
                                        let colorClass = undefined;
                                        let variant: 'dot' | 'light' = 'light';
                                        let color = 'blue';

                                        if (status === 'Paid') {
                                            colorClass = classes.statusPaid;
                                            variant = 'dot';
                                            color = 'green';
                                        } else if (status === 'Cancelled') {
                                            colorClass = classes.statusCancelled;
                                            color = 'red';
                                        } else if (status === 'Under Process') {
                                            colorClass = classes.statusUnderProcess;
                                            color = 'yellow';
                                        } else if (status === 'Credit Note Issued') {
                                            colorClass = classes.statusCreditNote;
                                            color = 'blue';
                                        }

                                        return (
                                            <Badge 
                                                radius="xl" 
                                                px={12}
                                                size="lg"
                                                className={colorClass}
                                                color={color}
                                                variant={variant}
                                            >
                                                {status.toUpperCase()}
                                            </Badge>
                                        );
                                    })()}

                                    {invoice.accountantStatus && (
                                        <Group align="center" gap="sm">
                                            <Badge 
                                                radius="xl" 
                                                size="lg"
                                                color={invoice.accountantStatus === 'Approved' ? 'green' : invoice.accountantStatus === 'Decline' ? 'red' : 'yellow'}
                                            >
                                                ACCOUNTANT: {invoice.accountantStatus === 'Decline' ? 'DECLINED' : invoice.accountantStatus.toUpperCase()}
                                            </Badge>
                                            {invoice.accountantActionBy && (
                                                <Group gap={8}>
                                                    <Text size="xs" c="dimmed">
                                                        {invoice.accountantStatus === 'Approved' ? 'Approved' : invoice.accountantStatus === 'Decline' ? 'Declined' : 'Action'} by
                                                    </Text>
                                                    <Group gap={4}>
                                                        <Avatar src={getFileUrl(invoice.accountantActionByAvatar)} size="xs" radius="xl" />
                                                        <Text size="xs" fw={500}>{invoice.accountantActionByName}</Text>
                                                    </Group>
                                                    {invoice.accountantActionAt && (
                                                        <Text size="xs" c="dimmed">
                                                            on {formatDateTimeToDisplay(invoice.accountantActionAt)}
                                                        </Text>
                                                    )}
                                                </Group>
                                            )}
                                        </Group>
                                    )}
                                </Group>
                            </div>
                        </Group>

                        <Group gap="md" className={classes.userBox} wrap="nowrap">
                            <div style={{ textAlign: 'right' }}>
                                <Text fw={700} size="sm" tt="uppercase" c="#1e293b">{invoice.createdByName}</Text>
                                <Text size="xs" c="#64748b" fw={500}>{invoice.createdByRole}</Text>
                            </div>
                            <Avatar src={getFileUrl(invoice.createdByAvatar)} radius="xl" size="lg" color="blue">
                                {invoice.createdByName?.charAt(0)}
                            </Avatar>
                        </Group>
                    </Group>
                </Paper>

                {/* Rejection Reason Display */}
                {invoice.rejectionReason && (
                    <Paper p="xl" radius="lg" bg="red.0" withBorder style={{ borderColor: 'var(--mantine-color-red-3)' }}>
                        <Group mb="xs" gap="sm">
                            <IconX size={20} color="var(--mantine-color-red-6)" />
                            <Title order={4} c="red.9">Rejection Reason</Title>
                        </Group>
                        <Text size="md" c="red.8" style={{ whiteSpace: 'pre-wrap' }}>
                            {invoice.rejectionReason}
                        </Text>
                    </Paper>
                )}

                <Grid gutter="xl">
                    {/* Main Content Area */}
                    <Grid.Col span={{ base: 12, md: 7 }}>
                        <Stack gap="md">
                            {/* Project Information */}
                            <Paper withBorder p="xl" radius="lg">
                                <Group mb="md" gap="sm">
                                    <IconBuildingSkyscraper size={20} color="#64748b" />
                                    <Text className={classes.sectionTitle}>Project & Classification</Text>
                                </Group>
                                <Divider mb="xl" color="#f1f5f9" />
                                <Grid gutter="xl">
                                    <Grid.Col span={6}>
                                        <Text className={classes.label}>Project Name</Text>
                                        <Text className={classes.value}>{invoice.projectName}</Text>
                                    </Grid.Col>
                                    <Grid.Col span={6}>
                                        <Text className={classes.label}>State</Text>
                                        <Text className={classes.value}>{invoice.stateName || 'N/A'}</Text>
                                    </Grid.Col>
                                    <Grid.Col span={6}>
                                        <Text className={classes.label}>Bill Category</Text>
                                        <Text className={classes.value}>{invoice.billCategoryName || '-'}</Text>
                                    </Grid.Col>
                                    <Grid.Col span={6}>
                                        <Text className={classes.label}>Milestone</Text>
                                        <Text className={classes.value}>{invoice.milestoneName || '-'}</Text>
                                    </Grid.Col>
                                </Grid>
                            </Paper>

                            {/* Important Dates */}
                            <Grid gutter="md">
                                <Grid.Col span={4}>
                                    <Paper className={classes.dateCard}>
                                        <IconCalendar size={24} color="#94a3b8" stroke={1.5} />
                                        <Text className={classes.dateLabel}>Invoice Date</Text>
                                        <Text className={classes.dateValue}>{formatDateToDisplay(invoice.invoiceDate)}</Text>
                                    </Paper>
                                </Grid.Col>
                                <Grid.Col span={4}>
                                    <Paper className={classes.dateCard}>
                                        <IconSend size={24} color="#94a3b8" stroke={1.5} />
                                        <Text className={classes.dateLabel}>Submission</Text>
                                        <Text className={classes.dateValue}>{formatDateToDisplay(invoice.submissionDate) || '-'}</Text>
                                    </Paper>
                                </Grid.Col>
                                <Grid.Col span={4}>
                                    <Paper className={classes.dateCard}>
                                        <IconCash size={24} color="#94a3b8" stroke={1.5} />
                                        <Text className={classes.dateLabel}>Payment Date</Text>
                                        <Text className={`${classes.dateValue} ${classes.dateValueBlue}`}>
                                            {formatDateToDisplay(invoice.paymentDate) || '-'}
                                        </Text>
                                    </Paper>
                                </Grid.Col>
                            </Grid>

                            {/* Deductions & Adjustments */}
                            <Paper withBorder p="xl" radius="lg">
                                <Group mb="md" justify="space-between">
                                    <Group gap="sm">
                                        <IconCircleMinus size={20} color="#64748b" />
                                        <Text className={classes.sectionTitle}>Deductions & Adjustments</Text>
                                    </Group>
                                    <Badge color="red" variant="light" size="lg" radius="sm">
                                        TOTAL: {formatCurrency(invoice.totalDeduction)}
                                    </Badge>
                                </Group>
                                <Divider mb="xl" color="#f1f5f9" />
                                <Grid gutter="md">
                                    {[
                                        { label: 'Retention', value: invoice.retention },
                                        { label: 'TDS', value: invoice.tds },
                                        { label: 'GST TDS', value: invoice.gstTds },
                                        { label: 'BOCW', value: invoice.bocw },
                                        { label: 'Low Depth', value: invoice.lowDepthDeduction },
                                        { label: 'LD', value: invoice.ld },
                                        { label: 'SLA Penalty', value: invoice.slaPenalty },
                                        { label: 'Penalty', value: invoice.penalty },
                                        { label: 'Other', value: invoice.otherDeduction },
                                        { label: 'GST Withheld', value: invoice.gstWithheld },
                                    ].map((item) => (
                                        <Grid.Col span={4} key={item.label}>
                                            <div className={classes.deductionCard}>
                                                <Text className={classes.deductionLabel}>{item.label}</Text>
                                                <Text className={classes.deductionValue}>{formatCurrency(item.value)}</Text>
                                            </div>
                                        </Grid.Col>
                                    ))}
                                </Grid>
                            </Paper>
                        </Stack>
                    </Grid.Col>

                    {/* Right Sidebar Area */}
                    <Grid.Col span={{ base: 12, md: 5 }}>
                        <Stack gap="md">
                            {/* Financial Summary */}
                            <Paper withBorder p="xl" radius="lg" className={classes.financialSummary}>
                                <Group mb="sm" gap="xs">
                                    <IconCurrencyRupee size={22} color="#64748b" />
                                    <Text className={classes.sectionTitle}>Financial Summary</Text>
                                </Group>
                                <Stack gap="xs">
                                    <Group justify="space-between">
                                        <Text c="#64748b" fw={500}>Basic Amount</Text>
                                        <Text fw={700}>{formatCurrency(invoice.basicAmount)}</Text>
                                    </Group>
                                    <Group justify="space-between">
                                        <Text c="#64748b" fw={500}>GST ({invoice.gstPercentageValue}%)</Text>
                                        <Text fw={700}>{formatCurrency(invoice.gstAmount)}</Text>
                                    </Group>
                                    <Divider my="xs" color="#f1f5f9" />
                                    <Group justify="space-between">
                                        <Text fw={700} size="lg">Total Amount</Text>
                                        <Text className={classes.totalRow}>{formatCurrency(invoice.totalAmount)}</Text>
                                    </Group>
                                </Stack>
                            </Paper>

                            {/* Payment Status Summary */}
                            <Paper withBorder p="xl" radius="lg">
                                <Text className={classes.sectionTitle} mb="sm">Payment Status</Text>
                                <Stack gap="xs">
                                    <Group justify="space-between">
                                        <Text c="#64748b" fw={500}>Passed Amount</Text>
                                        <Text fw={700}>{formatCurrency(invoice.passedAmountByClient)}</Text>
                                    </Group>
                                    <Group justify="space-between">
                                        <Text c="#64748b" fw={500}>Total Deductions</Text>
                                        <Text fw={700} c="red">{formatCurrency(invoice.totalDeduction)}</Text>
                                    </Group>
                                    <Divider variant="dashed" my="xs" />
                                    <Group justify="space-between">
                                        <Text fw={700} size="md">Net Payable</Text>
                                        <Text fw={700} size="lg">{formatCurrency(invoice.netPayable)}</Text>
                                    </Group>
                                    <Group gap="sm" mt="0">
                                        <div className={`${classes.paymentBox} ${classes.receivedBox}`}>
                                            <Text className={classes.pbLabel}>Received</Text>
                                            <Text className={classes.pbValue}>{formatCurrency(invoice.amountPaidByClient)}</Text>
                                        </div>
                                        <div className={`${classes.paymentBox} ${classes.pendingBox}`}>
                                            <Text className={classes.pbLabel}>Pending</Text>
                                            <Text className={classes.pbValue}>{formatCurrency(invoice.balancePendingAmount)}</Text>
                                        </div>
                                    </Group>
                                </Stack>
                            </Paper>

                            {/* History Timeline */}
                            <Paper withBorder p="xl" radius="lg">
                                <Group justify="space-between" mb="xl">
                                    <Group gap="sm">
                                        <IconHistory size={20} color="#64748b" />
                                        <Text className={classes.sectionTitle}>History</Text>
                                    </Group>
                                    <Badge variant="light" color="gray" size="sm" radius="sm">LAST 5</Badge>
                                </Group>
                                
                                <ScrollArea h={130} type="auto" offsetScrollbars>
                                  <div className={classes.timeline}>
                                      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                                      {(Array.isArray(invoice.updateHistory) ? invoice.updateHistory : []).slice(0, 5).map((entry: any, index: number) => (
                                          <div key={index} className={`${classes.timelineItem} ${index === 0 ? classes.active : ''}`}>
                                              <Text size="xs" c="dimmed" fw={600}>
                                                  {new Date(entry.timestamp).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }).replace(',', '')}
                                              </Text>
                                              <Text size="xs" fw={700} c="#1e293b" mt={2} style={{ wordBreak: 'break-all' }}>
                                                  {entry.userName || 'System Admin'} {entry.userEmail ? `| ${entry.userEmail}` : ''}
                                              </Text>
                                              <Text size="xs" c="dimmed" fw={500}>{entry.description || (index === 0 ? 'Updated status' : 'Invoice Updated')}</Text>
                                          </div>
                                      ))}
                                      {(!Array.isArray(invoice.updateHistory) || invoice.updateHistory.length === 0) && (
                                          <Text size="sm" c="dimmed">No history records available</Text>
                                      )}
                                  </div>
                                </ScrollArea>
                            </Paper>
                        </Stack>
                    </Grid.Col>
                </Grid>

                {/* Documents Section at bottom */}
                <Paper withBorder p="xl" radius="lg">
                    <Group mb="xl" gap="sm">
                        <IconFileText size={20} color="#64748b" />
                        <Text className={classes.sectionTitle}>Documents</Text>
                    </Group>
                    <Group gap="sm" wrap="wrap">
                        {invoice.invoiceCopyUrl && (
                            <Anchor href={getFileUrl(invoice.invoiceCopyUrl)} target="_blank" underline="never">
                                <div className={classes.documentCard}>
                                    <Box bg="white" p={8} style={{ borderRadius: '6px' }} mb={12}>
                                        <img src="/pdf-icon.svg" alt="PDF" style={{ width: 32, height: 32 }} 
                                            onError={(e) => { (e.target as HTMLImageElement).src = 'https://cdn-icons-png.flaticon.com/512/337/337946.png' }} 
                                        />
                                    </Box>
                                    <Text size="xs" fw={700} c="#1e293b">Invoice Copy</Text>
                                </div>
                            </Anchor>
                        )}
                        {invoice.proofOfSubmissionUrl && (
                            <Anchor href={getFileUrl(invoice.proofOfSubmissionUrl)} target="_blank" underline="never">
                                <div className={classes.documentCard}>
                                    <Box bg="white" p={8} style={{ borderRadius: '6px' }} mb={12}>
                                        <img src="/pdf-icon.svg" alt="PDF" style={{ width: 32, height: 32 }} 
                                            onError={(e) => { (e.target as HTMLImageElement).src = 'https://cdn-icons-png.flaticon.com/512/337/337946.png' }} 
                                        />
                                    </Box>
                                    <Text size="xs" fw={700} c="#1e293b">Proof of Submission</Text>
                                </div>
                            </Anchor>
                        )}
                        
                        {Array.isArray(invoice.supportingDocuments) && invoice.supportingDocuments.map((doc: any, index: number) => (
                          <Anchor key={index} href={getFileUrl(doc.url)} target="_blank" underline="never">
                            <div className={classes.documentCard} title={doc.name}>
                              <Box bg="white" p={8} style={{ borderRadius: '6px' }} mb={12}>
                                <img src="/pdf-icon.svg" alt="Document" style={{ width: 32, height: 32 }} 
                                  onError={(e) => { (e.target as HTMLImageElement).src = 'https://cdn-icons-png.flaticon.com/512/337/337946.png' }} 
                                />
                              </Box>
                              <Text size="xs" fw={700} c="#1e293b" lineClamp={2}>{doc.name || `Document ${index + 1}`}</Text>
                            </div>
                          </Anchor>
                        ))}
                    </Group>
                </Paper>

                {/* Action Modal */}
                <Modal
                    opened={opened}
                    onClose={handleCloseModal}
                    title={
                        <Text fw={600} size="lg">
                            {actionType === 'Decline' ? 'Decline Invoice' : 'Confirm Approval'}
                        </Text>
                    }
                    centered
                    size={actionType === 'Decline' ? 'lg' : 'md'}
                >
                    {actionType === 'Decline' ? (
                        <Stack>
                            <Text size="sm" c="dimmed">
                                Please provide a detailed reason for declining this invoice. This is mandatory and must be at least 10 words.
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
                            Are you sure you want to approve this invoice? It will be marked as verified.
                        </Text>
                    )}
                    
                    <Group justify="flex-end" mt="xl">
                        <Button variant="default" onClick={handleCloseModal}>Cancel</Button>
                        <Button
                            color={actionType === 'Approved' ? 'green' : 'red'}
                            onClick={confirmAction}
                            loading={isUpdating}
                        >
                            {actionType === 'Decline' ? 'Submit Decline' : 'Confirm Approve'}
                        </Button>
                    </Group>
                </Modal>
            </Stack>
        </Container>
    );
}
