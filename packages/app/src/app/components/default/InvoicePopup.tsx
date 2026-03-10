import { Modal, Text, Group, Badge, Stack, Grid, Avatar, Divider, Anchor, ThemeIcon, Paper, Button } from '@mantine/core';
import { IconFileInvoice, IconUser, IconCalendar, IconCurrencyRupee, IconBuildingSkyscraper, IconFileDownload, IconDownload } from '@tabler/icons-react'; // Added IconDownload
import { formatDateToDisplay, formatDateTimeToDisplay } from '@lib/date';
import classes from './InvoicePopup.module.scss';
import { PDFDownloadLink } from '@react-pdf/renderer'; // Added
import { InvoicePDF } from '../../pages/admin/Invoices/InvoicePDF'; // Added
import { useMediaQuery } from '@mantine/hooks';
import { getFileUrl } from '../../utils/urlUtils';

interface InvoicePopupProps {
  opened: boolean;
  onClose: () => void;
  invoice: any | null;
}

export const InvoicePopup = ({ opened, onClose, invoice }: InvoicePopupProps) => {
  const isMobile = useMediaQuery('(max-width: 768px)');

  if (!invoice) return null;

  const formatCurrency = (val: any) =>
    new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(Number(val || 0));

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={<Text fw={700} size="lg">Invoice Details</Text>}
      size="lg"
      radius="md"
      overlayProps={{ blur: 3 }}
      zIndex={1100}
    >
      <Stack gap="lg">
        {/* Header Section */}
        <Group justify="space-between" align="start">
          <Group>
            <ThemeIcon size={40} radius="md" variant="light" color="blue">
              <IconFileInvoice size={24} />
            </ThemeIcon>
            <div>
              <Text size="xl" fw={700}>{invoice.invoiceNumber}</Text>
              <Text c="dimmed" size="xs">CREATED ON {formatDateTimeToDisplay(invoice.createdAt)}</Text>
            </div>
          </Group>

          <Group>
            <Badge size={isMobile ? "xs" : "lg"} variant="light" color={invoice.status === 'Paid' ? 'green' : 'blue'}>
              {invoice.status}
            </Badge>
          </Group>
        </Group>

        {/* Download Button */}
        <PDFDownloadLink
          document={<InvoicePDF invoice={invoice} />}
          fileName={`invoice_${invoice.invoiceNumber}.pdf`}
          style={{ textDecoration: 'none' }}
        >
          {({ blob, url, loading, error }) => (
            <Button
              fullWidth
              variant="light"
              color="blue"
              leftSection={<IconDownload size={16} />}
              loading={loading}
            >
              {loading ? 'Preparing PDF...' : 'Download Invoice PDF'}
            </Button>
          )}
        </PDFDownloadLink>

        <Divider />

        {/* Creator Section */}
        <Paper p="md" withBorder className={classes.creatorSection}>
          <Group>
            <Avatar src={getFileUrl(invoice.createdByAvatar)} radius="xl" size="md" color="initials" name={invoice.createdByName}>
              {invoice.createdByName ? invoice.createdByName.charAt(0) : <IconUser size={16} />}
            </Avatar>
            <div>
              <Text size="sm" fw={600}>Created By</Text>
              <Text size="sm">{invoice.createdByName || 'Unknown User'}</Text>
              {invoice.createdByRole && <Badge size="xs" variant="outline">{invoice.createdByRole}</Badge>}
            </div>
          </Group>
        </Paper>

        {/* Details Grid */}
        <Grid>
          <Grid.Col span={6}>
            <Stack gap={4}>
              <Group gap="xs">
                <IconBuildingSkyscraper size={16} style={{ opacity: 0.7 }} />
                <Text size="sm" fw={500} c="dimmed">Project details</Text>
              </Group>
              <Text fw={600}>{invoice.projectName}</Text>
              <Text size="sm" c="dimmed">State: {invoice.stateName || 'N/A'}</Text>
            </Stack>
          </Grid.Col>
          <Grid.Col span={6}>
            <Stack gap={4}>
              <Group gap="xs">
                <IconCalendar size={16} style={{ opacity: 0.7 }} />
                <Text size="sm" fw={500} c="dimmed">Important Dates</Text>
              </Group>
              <Group justify="space-between">
                <Text size="sm">Invoice:</Text> <Text size="sm" fw={500}>{formatDateToDisplay(invoice.invoiceDate)}</Text>
              </Group>
              <Group justify="space-between">
                <Text size="sm">Submission:</Text> <Text size="sm" fw={500}>{formatDateToDisplay(invoice.submissionDate) || '-'}</Text>
              </Group>
              <Group justify="space-between">
                <Text size="sm">Payment:</Text> <Text size="sm" fw={500}>{formatDateToDisplay(invoice.paymentDate) || '-'}</Text>
              </Group>
            </Stack>
          </Grid.Col>
        </Grid>

        <Divider />

        {/* Financials */}
        <Stack gap="xs">
          <Group gap="xs">
            <IconCurrencyRupee size={16} style={{ opacity: 0.7 }} />
            <Text size="sm" fw={500} c="dimmed">Financials</Text>
          </Group>
          <Paper p="md" withBorder>
            <Stack gap="xs">
              <Group justify="space-between">
                <Text size="sm">Basic Amount</Text>
                <Text size="sm" fw={500}>{formatCurrency(invoice.basicAmount)}</Text>
              </Group>
              <Group justify="space-between">
                <Text size="sm">GST Amount</Text>
                <Text size="sm" fw={500}>{formatCurrency(invoice.gstAmount)}</Text>
              </Group>
              <Divider variant="dashed" />
              <Group justify="space-between">
                <Text fw={700}>Total Amount</Text>
                <Text fw={700} size="lg" c="blue">{formatCurrency(invoice.totalAmount)}</Text>
              </Group>
            </Stack>
          </Paper>
          {(invoice.amountPaidByClient || invoice.balancePendingAmount) && (
            <Group grow>
              <Paper p="xs" withBorder className={classes.paidSection}>
                <Text size="xs">PAID</Text>
                <Text fw={700}>{formatCurrency(invoice.amountPaidByClient)}</Text>
              </Paper>
              <Paper p="xs" withBorder className={classes.balanceSection}>
                <Text size="xs">BALANCE</Text>
                <Text fw={700}>{formatCurrency(invoice.balancePendingAmount)}</Text>
              </Paper>
            </Group>
          )}
        </Stack>

        {/* Files */}
        {(invoice.invoiceCopyUrl || invoice.proofOfSubmissionUrl) && (
          <Group>
            {invoice.invoiceCopyUrl && (
              <Anchor href={getFileUrl(invoice.invoiceCopyUrl)} target="_blank" underline="never">
                <Button variant="light" size="xs" leftSection={<IconFileDownload size={14} />}>Invoice Copy</Button>
              </Anchor>
            )}
            {invoice.proofOfSubmissionUrl && (
              <Anchor href={getFileUrl(invoice.proofOfSubmissionUrl)} target="_blank" underline="never">
                <Button variant="light" size="xs" leftSection={<IconFileDownload size={14} />}>Proof of Submission</Button>
              </Anchor>
            )}
          </Group>
        )}



        {/* Accountant Status */}
        {invoice.accountantStatus && (
          <Group justify="center" mt="md">
            <Stack align="center" gap={4}>
              <Badge
                size={isMobile ? "xs" : "lg"}
                variant="filled"
                color={
                  invoice.accountantStatus === 'Approved' ? 'green' :
                    invoice.accountantStatus === 'Decline' ? 'red' : 'yellow'
                }
                styles={{ label: { overflow: 'visible', textOverflow: 'clip', whiteSpace: 'normal', textAlign: 'center' } }}
              >
                Accountant Status: {invoice.accountantStatus === 'Decline' ? 'Declined' : invoice.accountantStatus}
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
            </Stack>
          </Group>
        )}

        {/* Rejection Reason Display */}
        {invoice.accountantStatus === 'Decline' && invoice.rejectionReason && (
            <Paper p="sm" radius="md" bg="red.0" withBorder style={{ borderColor: 'var(--mantine-color-red-3)' }}>
                <Group mb="xs" gap="xs">
                    <Text fw={600} size="sm" c="red.9">Rejection Reason:</Text>
                </Group>
                <Text size="sm" c="red.8" style={{ whiteSpace: 'pre-wrap' }}>
                    {invoice.rejectionReason}
                </Text>
            </Paper>
        )}
      </Stack>
    </Modal >
  );
};
