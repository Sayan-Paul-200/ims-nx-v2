import { useMemo } from 'react';
import { Paper, Stack, Group, Text, Title, Box } from '@mantine/core';
import { Invoice } from '@lib/invoices';

interface DeductionsBoxProps {
  invoices?: Invoice[];
  data?: any; 
  onItemClick?: (label: string) => void;
}

// Helper to format currency exactly as shown in the screenshot
const formatCurrency = (value: number) => {
  const formatted = new Intl.NumberFormat('en-IN', {
    style: 'decimal',
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  }).format(value);
  return `₹ ${formatted}`;
};

const DEDUCTION_CONFIG: Record<string, { icon: string, bg: string, pillBg: string }> = {
  TDS: { icon: '/deductions/TDS.svg', bg: '#fffae6', pillBg: '#FEF08A' },
  BOCW: { icon: '/deductions/bocw.svg', bg: '#DCFCE7', pillBg: '#A7F3D0' },
  Retention: { icon: '/deductions/retention.svg', bg: '#E0E7FF', pillBg: '#C7D2FE' },
  'GST Withheld': { icon: '/deductions/gst witheld.svg', bg: '#FCE7F3', pillBg: '#FBCFE8' },
  'GST TDS': { icon: '/deductions/gst tds.svg', bg: '#CCFBF1', pillBg: '#99F6E4' },
  LD: { icon: '/deductions/LD.svg', bg: '#E0F2FE', pillBg: '#BAE6FD' },
  'Low Depth Deduction': { icon: '/deductions/low depth deduction.svg', bg: '#D1FAE5', pillBg: '#A7F3D0' },
  'SLA Penalty': { icon: '/deductions/sla.svg', bg: '#ECFCCB', pillBg: '#D9F99D' },
  Penalty: { icon: '/deductions/penalty.svg', bg: '#DBEAFE', pillBg: '#93C5FD' },
  'Other Deduction': { icon: '/deductions/others.svg', bg: '#ffc2f9', pillBg: '#ffa3ce' },
};

export function DeductionsBox({ invoices = [], data, onItemClick }: DeductionsBoxProps) {
  // Calculate Deduction Summary or use Data
  const deductionStats = useMemo(() => {
    if (data) return data;

    return invoices.reduce((acc, inv) => ({
      tds: acc.tds + (inv.tds || 0),
      bocw: acc.bocw + (inv.bocw || 0),
      retention: acc.retention + (inv.retention || 0),
      gstWithheld: acc.gstWithheld + (inv.gstWithheld || 0),
      gstTds: acc.gstTds + (inv.gstTds || 0),
      lowDepthDeduction: acc.lowDepthDeduction + (inv.lowDepthDeduction || 0),
      ld: acc.ld + (inv.ld || 0),
      slaPenalty: acc.slaPenalty + (inv.slaPenalty || 0),
      penalty: acc.penalty + (inv.penalty || 0),
      otherDeduction: acc.otherDeduction + (inv.otherDeduction || 0),
      totalDeduction: acc.totalDeduction + (inv.totalDeduction || 0),
    }), {
      tds: 0, bocw: 0, retention: 0, gstWithheld: 0, gstTds: 0,
      lowDepthDeduction: 0, ld: 0, slaPenalty: 0, penalty: 0,
      otherDeduction: 0, totalDeduction: 0
    });
  }, [invoices, data]);

  return (
    <Paper withBorder p="md" radius="md" shadow="none" h="100%" style={{ fontFamily: 'Inter, sans-serif' }}>
      <Stack h="100%">
        <div>
          <Title order={5} mb="sm" ta="left" fw={600} style={{ color: '#111827', fontFamily: 'Inter, sans-serif' }}>
            Deductions
          </Title>

          <Stack gap={6}>
            <DeductionRow label="TDS" value={deductionStats.tds} onClick={() => onItemClick?.('TDS')} />
            <DeductionRow label="BOCW" value={deductionStats.bocw} onClick={() => onItemClick?.('BOCW')} />
            <DeductionRow label="Retention" value={deductionStats.retention} onClick={() => onItemClick?.('Retention')} />
            <DeductionRow label="GST Withheld" value={deductionStats.gstWithheld} onClick={() => onItemClick?.('GST Withheld')} />
            <DeductionRow label="GST TDS" value={deductionStats.gstTds} onClick={() => onItemClick?.('GST TDS')} />
          
            
            <DeductionRow label="LD" value={deductionStats.ld} onClick={() => onItemClick?.('LD')} />
            <DeductionRow label="Low Depth Deduction" value={deductionStats.lowDepthDeduction} onClick={() => onItemClick?.('Low Depth')} />
            <DeductionRow label="SLA Penalty" value={deductionStats.slaPenalty} onClick={() => onItemClick?.('SLA Penalty')} />
            <DeductionRow label="Penalty" value={deductionStats.penalty} onClick={() => onItemClick?.('Penalty')} />
            <DeductionRow label="Other Deduction" value={deductionStats.otherDeduction} onClick={() => onItemClick?.('Other')} />
          </Stack>
        </div>

        <Box bg="#E5E7EB" py={8} px="sm" style={{ borderRadius: 6 }}>
          <Group justify="space-between" wrap="nowrap">
            <Text fw={600} size="sm" c="#111827">Total Deduction</Text>
            <Text fw={600} size="sm" c="#111827">{formatCurrency(deductionStats.totalDeduction)}</Text>
          </Group>
        </Box>
      </Stack>
    </Paper>
  );
}

function DeductionRow({ label, value, onClick }: { label: string, value: number, onClick?: () => void }) {
  const config = DEDUCTION_CONFIG[label] || { icon: '/deductions/others.svg', bg: '#F3F4F6', pillBg: '#E5E7EB' };

  return (
    <Box 
      bg={config.bg} 
      py={4} 
      px="sm" 
      onClick={onClick} 
      style={{ 
        borderRadius: 6, 
        cursor: onClick ? 'pointer' : 'default',
        transition: 'background-color 0.2s ease',
      }}
    >
      <Group justify="space-between" wrap="nowrap">
        <Group gap={8} wrap="nowrap">
          <img src={config.icon} alt={label} style={{ width: 16, height: 16 }} />
          <Text size="xs" fw={500} c="#1F2937" style={{ fontFamily: 'Inter, sans-serif' }}>{label}</Text>
        </Group>
        <Box bg={config.pillBg} py={2} px={8} style={{ borderRadius: 6 }}>
          <Text size="xs" fw={600} c="#111827" style={{ fontFamily: 'Inter, sans-serif' }}>{formatCurrency(value)}</Text>
        </Box>
      </Group>
    </Box>
  );
}