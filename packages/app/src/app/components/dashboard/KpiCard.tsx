import { Paper, Group, Text, rem, Tooltip, Stack, Box } from '@mantine/core';
import { IconProps } from '@tabler/icons-react';
import { ComponentType } from 'react';

interface KpiCardProps {
  title: string;
  value: number | string;
  icon: string | ComponentType<IconProps>;
  color: string;
  isCurrency?: boolean;
}

const COLOR_MAP: Record<string, { bg: string, icon: string }> = {
  'Invoice Basic Value': { bg: '#EFF6FF', icon: '#3B82F6' },
  'Invoice GST Amount': { bg: '#ECFDF5', icon: '#10B981' }, 
  'Total Invoice Amount': { bg: '#F3E8FF', icon: '#A855F7' }, 
  'Net Payable': { bg: '#ECFEFF', icon: '#06B6D4' }, 
  'Total Paid by Client': { bg: '#DCFCE7', icon: '#22C55E' }, 
  'Balance Pending': { bg: '#FEF2F2', icon: '#EF4444' }, 
};

export function KpiCard({ title, value, icon, color, isCurrency = false }: KpiCardProps) {
  // Format value if it's a number
  const displayValue = typeof value === 'number'
    ? `${isCurrency ? '₹ ' : ''}${value.toLocaleString('en-IN', {
      minimumFractionDigits: isCurrency ? 2 : 0,
      maximumFractionDigits: isCurrency ? 2 : 0
    })}`
    : value;

  const styles = COLOR_MAP[title] || { bg: `var(--mantine-color-${color}-light)`, icon: `var(--mantine-color-${color}-filled)` };

  return (
    <Paper withBorder p="md" radius="md" shadow="none" h="100%" style={{ fontFamily: 'Inter, sans-serif', borderColor: '#E5E7EB' }}>
      <Group justify="space-between" align="center" wrap="nowrap">
        <Stack gap={6} justify="center" style={{ flex: 1, minWidth: 0 }}>
          <Text fw={500} size="sm" c="#4B5563" style={{ fontFamily: 'Inter, sans-serif' }} truncate>
            {title}
          </Text>
          <Tooltip label={displayValue} withArrow>
            <Text fw={600} size={String(displayValue).length > 15 ? 'sm' : 'sm'} c="#111827" style={{ fontFamily: 'Inter, sans-serif' }} truncate>
              {displayValue}
            </Text>
          </Tooltip>
        </Stack>
        <Box
          bg={styles.bg}
          style={{
            width: rem(40),
            height: rem(40),
            borderRadius: rem(8),
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0
          }}
        >
          {typeof icon === 'string' ? (
            <img src={icon} alt={title} style={{ width: rem(20), height: rem(20) }} />
          ) : (
            (() => {
              const Icon = icon;
              return <Icon style={{ width: rem(20), height: rem(20), color: styles.icon }} stroke={2} />
            })()
          )}
        </Box>
      </Group>
    </Paper>
  );
}
