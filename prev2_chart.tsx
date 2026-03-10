import { useMemo } from 'react';
import { Paper, Title, Text, Group, Stack, ColorSwatch, useMantineTheme } from '@mantine/core';
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip
} from 'recharts';
import { INVOICE_STATUS_ORDER } from '@lib/constants';

interface InvoiceStatusDonutChartProps {
  data: { name: string; value: number }[];
  onSectionClick?: (status: string) => void;
}

export function InvoiceStatusDonutChart({ data, onSectionClick }: InvoiceStatusDonutChartProps) {
  const theme = useMantineTheme();

  // 1. Prepare Donut Chart Data (Status-wise)
  const { chartData, totalValue } = useMemo(() => {
    let total = 0;

    // Mapping status to Mantine theme colors (resolved manually since Recharts needs hex strings)
    // We'll use the theme object to get the real colors or fallback to hex defaults if simpler.
    // Actually, getting theme colors conveniently:
    const getColor = (colorName: string) => {
      const [color, shade] = colorName.split('.');
      return theme.colors[color]?.[parseInt(shade)] || theme.colors.gray[6];
    };

    const colors: Record<string, string> = {
      'Paid': getColor('teal.6'),
      'Under Process': getColor('blue.6'),
      'Cancelled': getColor('red.6'),
      'Credit Note Issued': getColor('yellow.6')
    };

    const formattedData = data.map(item => {
      total += item.value;
      return {
        name: item.name,
        value: item.value,
        color: colors[item.name] || theme.colors.gray[6],
        tooltipColor: colors[item.name] || theme.colors.gray[6] // for legend usage
      };
    });

    // Sort by Fixed Order instead of Value
    formattedData.sort((a, b) => {
      const indexA = INVOICE_STATUS_ORDER.indexOf(a.name);
      const indexB = INVOICE_STATUS_ORDER.indexOf(b.name);
      return indexA - indexB;
    });

    return { chartData: formattedData, totalValue: total };
  }, [data, theme]);

  // Helper to format large currency numbers compactly
  const formatCurrency = (value: number) => {
    const formatted = new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      notation: 'compact',
      maximumFractionDigits: 1
    }).format(value);
    return formatted.replace(/(\d)([a-zA-Z]+)$/, '$1 $2');
  };

  return (
    <Paper withBorder p="md" radius="md" shadow="sm" h="100%" style={{ display: 'flex', flexDirection: 'column' }}>
      <Title order={5} mb="lg" ta="center">Invoice Status-wise Distribution</Title>

      {/* Chart Container */}
      <div style={{ width: '100%', height: 200, paddingBottom: 20, flexShrink: 0 }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={chartData}
              cx="50%"
              cy="50%"
              innerRadius={60} // Donut style
              outerRadius={90}
              paddingAngle={3}
              dataKey="value"
              cursor="pointer"
              animationDuration={2000}
              animationEasing="ease-out"
              onClick={(e: any) => {
                if (onSectionClick && e?.name) onSectionClick(e.name);
              }}
            >
              {chartData.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.color} stroke="none" />
              ))}
            </Pie>
            <Tooltip
              content={({ active, payload }) => {
                if (active && payload && payload.length) {
                  const data = payload[0].payload;
                  return (
                    <Paper shadow="md" radius="md" p="xs" withBorder style={{ borderColor: data.color }}>
                      <Text size="sm" fw={500} style={{ color: data.color }}>
                        {data.name}
                      </Text>
                      <Text size="xs" c="dimmed">
                        {formatCurrency(data.value)}
                      </Text>
                    </Paper>
                  );
                }
                return null;
              }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>

      {/* Custom Legend Section */}
      <Stack gap="sm" mt="md" style={{ flex: 1 }}>
        {chartData.map((item) => {
          const percentage = totalValue > 0 ? ((item.value / totalValue) * 100).toFixed(1) : '0.0';

          return (
            <Group
              key={item.name}
              justify="space-between"
              align="center"
              onClick={() => onSectionClick?.(item.name)}
              style={{ cursor: 'pointer', padding: '4px', borderRadius: '4px' }}
            >
              {/* Left: Color Dot + Label */}
              <Group gap="xs">
                <ColorSwatch color={item.tooltipColor} size={10} />
                <Text size="sm" fw={500} c="dimmed">
                  {item.name}
                </Text>
              </Group>

              {/* Right: Value + Percentage */}
              <Group gap="xs">
                <Text size="sm" fw={600}>
                  {formatCurrency(item.value)}
                </Text>
                <Text size="sm" c="dimmed" style={{ minWidth: '45px', textAlign: 'right' }}>
                  {percentage}%
                </Text>
              </Group>
            </Group>
          );
        })}
      </Stack>
    </Paper>
  );
}
