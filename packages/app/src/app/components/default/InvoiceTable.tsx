import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Table,
  Checkbox,
  ScrollArea,
  Group,
  Text,
  Badge,
  ActionIcon,
  rem,
  UnstyledButton,
  Center,
  Anchor
} from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import {
  IconSelector,
  IconChevronDown,
  IconChevronUp,
  IconCheck,
  IconX,
} from '@tabler/icons-react';
import { Invoice } from '@lib/invoices';
import { formatDateToDisplay } from '@lib/date';
import classes from './InvoiceTable.module.scss';


interface InvoiceTableProps {
  data: Invoice[];
  columns?: (keyof Invoice)[];
  actions?: boolean;
  dashboardTable?: boolean;
  multiSelection?: boolean;
  sort?: boolean;
  style?: React.CSSProperties;
  // 👇 FIX 1: Change selection type to string[] (for UUIDs)
  selection?: string[];
  onSelectionChange?: (selectedIds: string[]) => void;
  onEdit?: (invoice: Invoice) => void;
  onView?: (invoice: Invoice) => void;
  onDelete?: (invoice: Invoice) => void;
  // External Sort Control
  externalSortBy?: keyof Invoice | null;
  externalSortDirection?: boolean; // true = reverse (desc), false = asc
  onSortChange?: (field: keyof Invoice, direction: boolean) => void;
  onApprove?: (invoice: Invoice) => void;
  onReject?: (invoice: Invoice) => void;
  isApproveEnabled?: (invoice: Invoice) => boolean;
  isRejectEnabled?: (invoice: Invoice) => boolean;
  isEditEnabled?: (invoice: Invoice) => boolean;
  isDeleteEnabled?: (invoice: Invoice) => boolean;
  detailPathPrefix?: string;
}

const DEFAULT_COLUMNS: (keyof Invoice)[] = [
  'invoiceNumber',
  'invoiceDate',
  'basicAmount',
  'gstAmount',
  'totalAmount',
  'totalDeduction',
  'netPayable',
  'amountPaidByClient',
  'balancePendingAmount',
  'status',
];

const HEADER_LABELS: Partial<Record<keyof Invoice, string>> = {
  invoiceNumber: 'Invoice No',
  invoiceDate: 'Invoice Date',
  basicAmount: 'Basic Amt',
  gstAmount: 'GST Amt',
  totalAmount: 'Total Amt',
  totalDeduction: 'Deduction',
  netPayable: 'Net Payable',
  amountPaidByClient: 'Paid',
  balancePendingAmount: 'Pending',
  status: 'Status',
  // Deductions
  tds: 'TDS',
  bocw: 'BOCW',
  retention: 'Retention',
  gstWithheld: 'GST Withheld',
  gstTds: 'GST TDS',
  lowDepthDeduction: 'Low Depth',
  ld: 'LD',
  slaPenalty: 'SLA Penalty',
  penalty: 'Penalty',
  otherDeduction: 'Other',
  project: 'Project',
  state: 'State',
  modeOfProject: 'Mode',
  billCategory: 'Bill Category',
};

const formatNumberCell = (amount: any) =>
  new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false }).format(Number(amount) || 0);

const formatFooterCurrency = (amount: any) =>
  `₹ ${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Number(amount) || 0)}`;

const getStatusColor = (status: string) => {
  switch (status) {
    case 'Paid': return '#67d6bc';
    case 'Approved': return '#20C997'; // Added for Approved status
    case 'Under Process': return '#fab005';
    case 'Cancelled': return '#fb3e41';
    case 'Declined': return '#af292bff';
    case 'Credit Note Issued': return '#228be6';
    default: return 'gray';
  }
};

const parseDate = (dateString: string) => new Date(dateString);

export function InvoiceTable({
  data,
  columns = DEFAULT_COLUMNS,
  actions = false,
  dashboardTable = false,
  multiSelection = false,
  sort = false,
  style,
  selection: controlledSelection,
  onSelectionChange,
  onEdit,
  onView,
  onDelete,
  externalSortBy,
  externalSortDirection,
  onSortChange,
  onApprove,
  onReject,
  isApproveEnabled,
  isRejectEnabled,
  isEditEnabled,
  isDeleteEnabled,
  detailPathPrefix = '/admin/invoices'
}: InvoiceTableProps) {
  // Responsive check
  const isMobile = useMediaQuery('(max-width: 48em)');
  const [internalSelection, setInternalSelection] = useState<string[]>([]);
  const [internalSortBy, setInternalSortBy] = useState<keyof Invoice | null>(null);
  const [internalReverseSortDirection, setInternalReverseSortDirection] = useState(false);

  const currentSelection = controlledSelection !== undefined ? controlledSelection : internalSelection;

  // Use external sort if provided, else internal
  const activeSortBy = externalSortBy !== undefined ? externalSortBy : internalSortBy;
  const activeReverseSortDirection = externalSortDirection !== undefined ? externalSortDirection : internalReverseSortDirection;

  const handleSelectionChange = (newSelection: string[]) => {
    if (onSelectionChange) {
      onSelectionChange(newSelection);
    } else {
      setInternalSelection(newSelection);
    }
  };

  const filteredData = useMemo(() => {
    let processedData = [...data];

    if (dashboardTable) {
      processedData.sort((a, b) => parseDate(b.invoiceDate).getTime() - parseDate(a.invoiceDate).getTime());
      processedData = processedData.slice(0, 10);
    }

    return processedData;
  }, [data, dashboardTable]);

  const sortedData = useMemo(() => {
    if (!activeSortBy) return filteredData;

    return [...filteredData].sort((a, b) => {
      let valueA = a[activeSortBy];
      let valueB = b[activeSortBy];

      // Handle nulls
      if (valueA === null || valueA === undefined) valueA = '';
      if (valueB === null || valueB === undefined) valueB = '';

      // Date Handling (Priority)
      if (activeSortBy.toLowerCase().includes('date')) {
        return activeReverseSortDirection
          ? parseDate(String(valueA)).getTime() - parseDate(String(valueB)).getTime()
          : parseDate(String(valueB)).getTime() - parseDate(String(valueA)).getTime();
      }

      // Numeric Handling (including strings that look like numbers: "1,200.50")
      // We strip commas to handle currency strings safely
      const numA = Number(String(valueA).replace(/,/g, ''));
      const numB = Number(String(valueB).replace(/,/g, ''));

      const isNumA = valueA !== '' && !isNaN(numA) && typeof valueA !== 'boolean';
      const isNumB = valueB !== '' && !isNaN(numB) && typeof valueB !== 'boolean';

      if (isNumA && isNumB) {
        return activeReverseSortDirection ? numA - numB : numB - numA;
      }

      // String Handling (Fallback)
      const strA = String(valueA).toLowerCase();
      const strB = String(valueB).toLowerCase();

      return activeReverseSortDirection
        ? strA.localeCompare(strB)
        : strB.localeCompare(strA);
    });
  }, [filteredData, activeSortBy, activeReverseSortDirection]);

  // 👇 FIX 3: Updated toggle logic to use ID or fallback to slNo string
  const getRowId = (item: Invoice) => item.id || item.slNo?.toString() || '';

  const toggleRow = (id: string) => {
    const newSelection = currentSelection.includes(id)
      ? currentSelection.filter((item) => item !== id)
      : [...currentSelection, id];
    handleSelectionChange(newSelection);
  };

  const toggleAll = () => {
    // Only select items that have valid IDs
    const allIds = sortedData.map(getRowId).filter(id => id !== '');

    // Deselect all if any are selected (including indeterminate state), otherwise select all
    const newSelection = currentSelection.length > 0
      ? []
      : allIds;
    handleSelectionChange(newSelection);
  };

  const setSorting = (field: keyof Invoice) => {
    if (!sort) return;
    const reversed = field === activeSortBy ? !activeReverseSortDirection : false;

    if (onSortChange) {
      onSortChange(field, reversed);
    } else {
      setInternalReverseSortDirection(reversed);
      setInternalSortBy(field);
    }
  };

  const rows = sortedData.map((item, index) => {
    const rowId = getRowId(item);
    const isSelected = currentSelection.includes(rowId);

    // Skip rendering if no ID can be determined (safety check)
    if (!rowId) return null;

    return (
      <Table.Tr key={rowId} bg={isSelected ? 'var(--mantine-color-blue-light)' : undefined}>
        {multiSelection && (
          <Table.Td>
            <Checkbox checked={isSelected} onChange={() => toggleRow(rowId)} />
          </Table.Td>
        )}

        <Table.Td>
          <Text fz={13} c="dark.8" fw={500}>{index + 1}</Text>
        </Table.Td>

        {columns.map((col) => (
          <Table.Td key={col} bg={activeSortBy === col ? 'var(--mantine-color-blue-light)' : undefined}>
            {col === 'status' ? (
              <Group gap={4} justify="flex-start" w="100%">
                <Badge
                  color={getStatusColor(
                    item.status === 'Paid' && item.accountantStatus === 'Approved'
                      ? 'Approved'
                      : item.status === 'Paid' && item.accountantStatus === 'Decline'
                        ? 'Declined'
                        : item.status as string
                  )}
                  variant="filled"
                  size="sm"
                  radius="sm"
                  styles={{ 
                    root: { 
                      cursor: 'default', 
                      textTransform: 'none',
                      paddingLeft: '25px',
                      paddingRight: '25px',
                      paddingTop: '2px',
                      paddingBottom: '2px',
                      height: 'auto'
                    }, 
                    label: { 
                      whiteSpace: 'nowrap', 
                      overflow: 'visible', 
                      textOverflow: 'clip', 
                      fontWeight: 600, 
                      fontSize: '11px' 
                    } 
                  }}
                >
                  {item.status === 'Paid' && item.accountantStatus === 'Approved'
                    ? 'Approved'
                    : item.status === 'Paid' && item.accountantStatus === 'Decline'
                      ? 'Declined'
                      : item.status}
                </Badge>
                {item.status === 'Paid' && item.accountantStatus === 'waiting for approval' && (
                  <ActionIcon variant="transparent" color="yellow" size="sm" title="Waiting for Accountant Approval">
                    <img src="/stopwatch.gif" alt="Clock" style={{ width: '20px', height: '20px' }} />
                  </ActionIcon>
                )}
              </Group>
            ) : col === 'invoiceNumber' ? (
              <Anchor component={Link} to={`${detailPathPrefix}/${item.id}`} fz={13} fw={500} c="#228be6">
                {item[col]}
              </Anchor>
            ) : typeof item[col] === 'number' && ((col as string).toLowerCase().includes('amount') || (col as string).includes('Deduction') || (col as string).includes('Payable')) ? (
              <Text fz={13} c="dark.8" fw={500} style={{ whiteSpace: 'nowrap' }}>{formatNumberCell(item[col])}</Text>
            ) : (col as string).toLowerCase().includes('date') ? (
              <Text fz={13} c="dark.8" fw={500}>{formatDateToDisplay(item[col] as string)}</Text>
            ) : (
              <Text fz={13} c="dark.8" fw={500}>{item[col]}</Text>
            )}
          </Table.Td>
        ))}

        {actions && (
          <Table.Td>
            <Group justify='space-between' wrap="nowrap">
              {onView && (
                <ActionIcon variant="transparent" color="dark.6" onClick={() => onView?.(item)} title="View">
                  <img src="/Vector.svg" alt="View" style={{ width: rem(22), height: rem(22) }} />
                </ActionIcon>
              )}
              {onEdit && (
                <ActionIcon
                  variant="transparent"
                  color="#228be6"
                  onClick={() => isEditEnabled && !isEditEnabled(item) ? null : onEdit?.(item)}
                  title={isEditEnabled && !isEditEnabled(item) ? "Editing disabled" : "Edit"}
                  disabled={isEditEnabled && !isEditEnabled(item)}
                  styles={{ root: { '&[data-disabled]': { backgroundColor: 'transparent', border: 'none' } } }}
                >
                  <img src="/edit.svg" alt="Edit" style={{ width: rem(22), height: rem(22), filter: isEditEnabled && !isEditEnabled(item) ? 'grayscale(100%)' : 'none', opacity: isEditEnabled && !isEditEnabled(item) ? 0.4 : 1 }} />
                </ActionIcon>
              )}
              {onApprove && (
                <ActionIcon
                  variant="filled"
                  color={isApproveEnabled && !isApproveEnabled(item) ? "gray.6" : "green"}
                  onClick={() => onApprove?.(item)}
                  title="Approve"
                  disabled={isApproveEnabled && !isApproveEnabled(item)}
                  style={{ opacity: isApproveEnabled && !isApproveEnabled(item) ? 0.8 : 1, transition: 'all 0.2s ease' }}
                  radius="md"
                >
                  <IconCheck style={{ width: rem(18), height: rem(18) }} stroke={2.5} />
                </ActionIcon>
              )}
              {onReject && (
                <ActionIcon
                  variant="filled"
                  color={isRejectEnabled && !isRejectEnabled(item) ? "gray.6" : "red"}
                  onClick={() => onReject?.(item)}
                  title="Reject"
                  disabled={isRejectEnabled && !isRejectEnabled(item)}
                  style={{ opacity: isRejectEnabled && !isRejectEnabled(item) ? 0.8 : 1, transition: 'all 0.2s ease' }}
                  radius="md"
                >
                  <IconX style={{ width: rem(18), height: rem(18) }} stroke={2.5} />
                </ActionIcon>
              )}
              {onDelete && (
                <ActionIcon
                  variant="transparent"
                  color="#fb3e41"
                  onClick={() => (isDeleteEnabled && !isDeleteEnabled(item)) ? null : onDelete ? onDelete(item) : null}
                  title={isDeleteEnabled && !isDeleteEnabled(item) ? "Deleting disabled" : "Delete"}
                  disabled={isDeleteEnabled && !isDeleteEnabled(item)}
                  styles={{ root: { '&[data-disabled]': { backgroundColor: 'transparent', border: 'none' } } }}
                >
                  <img src="/delete.svg" alt="Delete" style={{ width: rem(22), height: rem(22), filter: isDeleteEnabled && !isDeleteEnabled(item) ? 'grayscale(100%)' : 'none', opacity: isDeleteEnabled && !isDeleteEnabled(item) ? 0.4 : 1 }} />
                </ActionIcon>
              )}
            </Group>
          </Table.Td>
        )}
      </Table.Tr>
    );
  });

  return (
    <ScrollArea>
      <Table verticalSpacing={16} horizontalSpacing="md" highlightOnHover style={{ ...style, borderCollapse: 'collapse' }}>
        <Table.Thead>
          <Table.Tr style={{ borderBottom: '1px solid #dee2e6' }}>
            {multiSelection && (
              <Table.Th style={{ width: rem(40) }} >
                <Checkbox
                  onChange={toggleAll}
                  checked={currentSelection.length === sortedData.length && sortedData.length > 0}
                  indeterminate={currentSelection.length > 0 && currentSelection.length !== sortedData.length}
                />
              </Table.Th>
            )}

            <Table.Th>
              <Text fw={700} fz={12} c="dark.9">S.No</Text>
            </Table.Th>

            {columns.map((col) => (
              <Table.Th key={col} bg={activeSortBy === col ? 'var(--mantine-color-blue-light)' : undefined}>
                {sort ? (
                  <UnstyledButton onClick={() => setSorting(col)} className={classes.control} w={"100%"}>
                    <Group justify="flex-start" gap="xs" wrap="nowrap">
                      <Text fw={700} fz={12} c="dark.9">{HEADER_LABELS[col] || col}</Text>
                      <Center className={classes.icon}>
                        {activeSortBy === col ? (
                          activeReverseSortDirection ? <IconChevronUp size={isMobile ? 10 : 16} /> : <IconChevronDown size={isMobile ? 10 : 16} />
                        ) : (
                          <IconSelector style={{ width: rem(isMobile ? 10 : 16), height: rem(isMobile ? 10 : 16) }} stroke={1.5} />
                        )}
                      </Center>
                    </Group>
                  </UnstyledButton>
                ) : (
                  <Text fw={700} fz={12} c="dark.9">{HEADER_LABELS[col] || col}</Text>
                )}
              </Table.Th>
            ))}

            {actions && <Table.Th><Text fw={700} fz={12} c="dark.9">Actions</Text></Table.Th>}
          </Table.Tr>
        </Table.Thead>
        <Table.Tfoot>
          <Table.Tr className={classes.footerRow} bg="#f8f9fa">
            {multiSelection && <Table.Th />}
            <Table.Th />
            {columns.map(col => {
              const colLower = (col as string).toLowerCase();
              const isAmountCol = colLower.includes('amount') ||
                colLower.includes('deduction') ||
                colLower.includes('payable') ||
                colLower.includes('paid') ||
                colLower.includes('pending') ||
                colLower.includes('basic') ||
                colLower.includes('gst') ||
                colLower.includes('tds') ||
                colLower.includes('bocw') ||
                colLower.includes('retention') ||
                colLower.includes('penalty') ||
                colLower.includes('ld') ||
                colLower.includes('cess');

              if (isAmountCol) {
                const total = sortedData.reduce((sum, item) => sum + (Number(item[col]) || 0), 0);
                return (
                  <Table.Th key={col} style={{ textAlign: 'left', whiteSpace: 'nowrap' }}>
                    <Text fz={13} fw={700} c="#3B82F6">{formatFooterCurrency(total)}</Text>
                  </Table.Th>
                );
              }

              if (col === 'invoiceNumber') {
                return <Table.Th key={col}><Text fz={14} fw={800} c="dark.8">Total</Text></Table.Th>
              }

              return <Table.Th key={col} />;
            })}
            {actions && <Table.Th />}
          </Table.Tr>
        </Table.Tfoot>
        <Table.Tbody>{rows}</Table.Tbody>
      </Table>
    </ScrollArea>
  );
}
