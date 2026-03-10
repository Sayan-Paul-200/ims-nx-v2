import { useMemo } from 'react';
import { Paper, Title } from '@mantine/core';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from 'recharts';

interface InvoiceStateBarChartProps {
  data: { name: string; value: number }[];
  onBarClick?: (state: string) => void;
}

const COLORS = ['#3B82F6', '#22C55E', '#F59E0B', '#20C997', '#EF4444'];

const getRoundedTopRectPath = (x: number, y: number, width: number, height: number, radius: number) => {
  if (height < radius) radius = height; // prevent weird overlap
  return `M${x},${y + height} 
          L${x},${y + radius} 
          A${radius},${radius} 0 0,1 ${x + radius},${y} 
          L${x + width - radius},${y} 
          A${radius},${radius} 0 0,1 ${x + width},${y + radius} 
          L${x + width},${y + height} Z`;
};

const getFullyRoundedRectPath = (x: number, y: number, width: number, height: number, radius: number) => {
  const r = Math.min(radius, width / 2, height / 2);
  return `M${x + r},${y}
          L${x + width - r},${y}
          A${r},${r} 0 0,1 ${x + width},${y + r}
          L${x + width},${y + height - r}
          A${r},${r} 0 0,1 ${x + width - r},${y + height}
          L${x + r},${y + height}
          A${r},${r} 0 0,1 ${x},${y + height - r}
          L${x},${y + r}
          A${r},${r} 0 0,1 ${x + r},${y} Z`;
};

const CustomBar = (props: {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  index?: number;
}) => {
  const { x = 0, y = 0, width = 0, height = 0, index = 0 } = props;

  // Segmented Bar Calculation matching the picture
  const GAP = 9;
  const BORDER_RADIUS = 6;
  
  // If height is too small to even draw the gap, just draw a basic bar
  if (height <= GAP * 2) {
      const singlePath = getFullyRoundedRectPath(x, y, width, height, BORDER_RADIUS);
      return <path d={singlePath} fill={COLORS[index % COLORS.length]} />;
  }

  // Set the top (ghost) segment to 40% and the bottom segment to 60%
  const topHeight = height * 0.3;
  const bottomHeight = height * 0.7 - GAP;

  const bottomY = y + topHeight + GAP;

  // Ghost portion has fully rounded corners (top and bottom)
  const topPath = getFullyRoundedRectPath(x, y, width, topHeight, BORDER_RADIUS);
  // Base portion only has rounded top corners
  const bottomPath = getRoundedTopRectPath(x, bottomY, width, bottomHeight, BORDER_RADIUS);

  const baseColor = COLORS[index % COLORS.length];

  return (
    <g>
      {/* Top ghost segment */}
      <path d={topPath} fill={"#2E90FA"} fillOpacity={0.30} />
      {/* Bottom colored segment loops through the specific palette */}
      <path d={bottomPath} fill={baseColor} />
    </g>
  );
};

export function InvoiceStateBarChart({ data, onBarClick }: InvoiceStateBarChartProps) {
  // Map backend data to chart format
  const chartData = useMemo(() => {
    return data.map(item => ({
      state: item.name,
      amount: item.value
    })).sort((a: { state: string }, b: { state: string }) => a.state.localeCompare(b.state));
  }, [data]);

  // Format Y-axis matching picture (No `₹` symbol, compact notation like "100 Cr")
  const formatCurrency = (value: number) => {
    const formatted = new Intl.NumberFormat('en-IN', {
      style: 'decimal',
      notation: 'compact',
      maximumFractionDigits: 1
    }).format(value);
    return formatted.replace(/(\d)([a-zA-Z]+)$/, '$1 $2');
  };

  return (
    <Paper withBorder p="md" radius="md" shadow="none" h="100%" style={{ display: 'flex', flexDirection: 'column', fontFamily: 'Inter, sans-serif' }}>
      <Title order={5} mb="xl" ta="center" fw={700} style={{ fontFamily: 'Inter, sans-serif' }}>Invoice State-wise Total Amount</Title>
      <div style={{ width: '100%', flex: 1, minHeight: 350 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            margin={{
              top: 5,
              right: 30,
              left: 0,
              bottom: 5,
            }}
          >
            <CartesianGrid strokeDasharray="1 4" strokeLinecap="round" vertical={false} stroke="#656570ff" />
            <XAxis
              dataKey="state"
              tick={false}
              axisLine={false}
              tickLine={false}
              interval={0}
            />
            <YAxis
              tick={{ fontSize: 13, fill: '#6B7280', fontFamily: 'Inter, sans-serif' }}
              tickFormatter={formatCurrency}
              axisLine={{ stroke: '#61656bff', strokeWidth: 1 }}
              tickLine={false}
              tickMargin={10}
            />
            <Tooltip
              cursor={{ fill: 'transparent' }}
              formatter={(value: number | undefined) => [`₹ ${formatCurrency(value || 0)}`, 'Amount']}
              contentStyle={{ borderRadius: 8, border: 'none', boxShadow: 'none', fontFamily: 'Inter, sans-serif' }}
            />
            <Bar
              dataKey="amount"
              name="Amount"
              barSize={36}
              cursor="pointer"
              animationDuration={1000}
              animationEasing="ease-out"
              onClick={(data: any) => {
                if (onBarClick && data?.state) {
                  onBarClick(data.state);
                }
              }}
              shape={<CustomBar />}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Paper>
  );
}
