import { useMemo, useState, useRef, useEffect } from 'react';
import { Paper, Title, Text, Group, Stack, useMantineTheme, Box } from '@mantine/core';
import { INVOICE_STATUS_ORDER } from '@lib/constants';

interface InvoiceStatusDonutChartProps {
  data: { name: string; value: number }[];
  onSectionClick?: (status: string) => void;
}

export function InvoiceStatusDonutChart({ data, onSectionClick }: InvoiceStatusDonutChartProps) {
  const theme = useMantineTheme();
  
  // Local state for hovering effect
  const [hoveredSegment, setHoveredSegment] = useState<string | null>(null);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const [animationProgress, setAnimationProgress] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  // Animation effect
  useEffect(() => {
    let animationFrameId: number;
    const duration = 2000; // 2 seconds, same as previous Recharts animationDuration
    const startTime = performance.now();

    const animate = (time: number) => {
      let progress = (time - startTime) / duration;
      if (progress >= 1) progress = 1;

      // cubic ease-out
      const easeOutProgress = 1 - Math.pow(1 - progress, 3);
      setAnimationProgress(easeOutProgress);

      if (progress < 1) {
        animationFrameId = requestAnimationFrame(animate);
      }
    };

    animationFrameId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animationFrameId);
  }, []);

  // 1. Prepare Donut Chart Data (Status-wise)
  const { chartData, totalValue } = useMemo(() => {
    let total = 0;

    // Fixed colors matching exactly the user image
    const exactColors: Record<string, string> = {
      'Paid': '#20C997', // Green
      'Credit Note Issued': '#3B82F6', // Blue
      'Under Process': '#F59E0B', // Yellow
      'Cancelled': '#EF4444' // Red
    };

    const formattedData = data.map(item => {
      total += item.value;
      return {
        name: item.name,
        value: item.value,
        color: exactColors[item.name] || theme.colors.gray[6],
        tooltipColor: exactColors[item.name] || theme.colors.gray[6]
      };
    });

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

  const handleMouseMove = (e: React.MouseEvent, name: string) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (rect) {
      setMousePos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
      setHoveredSegment(name);
    }
  };

  // Render the custom SVG arrow chart
  const renderDonut = () => {
    if (totalValue === 0) {
      return (
        <svg width="100%" height="100%" viewBox="0 0 200 200">
          <circle cx="100" cy="100" r="75" fill="none" stroke="#f1f3f5" strokeWidth="30" />
        </svg>
      );
    }

    const MIN_DEGREES = 15;
    const ARROW_DEPTH = 16;

    const nonZeroData = chartData.filter(d => d.value > 0);
    const hasMultiple = nonZeroData.length > 1;
    const actualMinDegrees = hasMultiple ? MIN_DEGREES : 0;
    const actualArrowDepth = hasMultiple ? ARROW_DEPTH : 0;

    const availableDegrees = 360 - (nonZeroData.length * actualMinDegrees);

    let startAngle = 0;
    const slices = nonZeroData.map(item => {
      const fraction = item.value / totalValue;
      const targetDegrees = actualMinDegrees + (fraction * availableDegrees);
      const currentDegrees = targetDegrees * animationProgress;
      
      const a = startAngle;
      
      // If the slice is exactly 360 degrees (the only data point), we still pass 360 into currentDegrees
      // We'll handle drawing a full circle in the `createPath` method.
      let b = a + currentDegrees;
      if (b < a) b = a;

      startAngle += targetDegrees * animationProgress;
      
      const currentArrowDepth = actualArrowDepth * Math.min(1, animationProgress * 2);
      
      return { ...item, a, b, currentArrowDepth };
    });

    const cx = 100;
    const cy = 100;
    const R_out = 95;
    const R_in = 55;
    const R_mid = (R_out + R_in) / 2;

    const getPoint = (radius: number, angle: number) => {
      const rad = (angle - 90) * Math.PI / 180;
      return {
        x: cx + radius * Math.cos(rad),
        y: cy + radius * Math.sin(rad)
      };
    };

    const createPath = (a: number, b: number, arrowDepth: number) => {
      if (b - a < 0.1) return ''; // Prevent rendering artifacts for near-zero slices

      // Handle full circle (360 degrees) explicitly without "cut" logic
      // Math.abs handles floating point precision issues
      if (Math.abs((b - a) - 360) < 0.1) {
        // Draw two half circles to create a full 360 ring
        const startRad = (a - 90) * Math.PI / 180;
        const midRad = (a + 180 - 90) * Math.PI / 180;
        
        const outerStartX = cx + R_out * Math.cos(startRad);
        const outerStartY = cy + R_out * Math.sin(startRad);
        const outerMidX = cx + R_out * Math.cos(midRad);
        const outerMidY = cy + R_out * Math.sin(midRad);

        const innerStartX = cx + R_in * Math.cos(startRad);
        const innerStartY = cy + R_in * Math.sin(startRad);
        const innerMidX = cx + R_in * Math.cos(midRad);
        const innerMidY = cy + R_in * Math.sin(midRad);

        return [
          `M ${outerStartX} ${outerStartY}`,
          `A ${R_out} ${R_out} 0 0 1 ${outerMidX} ${outerMidY}`,
          `A ${R_out} ${R_out} 0 0 1 ${outerStartX} ${outerStartY}`,
          `M ${innerStartX} ${innerStartY}`,
          `A ${R_in} ${R_in} 0 0 0 ${innerMidX} ${innerMidY}`,
          `A ${R_in} ${R_in} 0 0 0 ${innerStartX} ${innerStartY}`,
          `Z`
        ].join(' ');
      }

      // Normal slices
      const p1 = getPoint(R_out, a);
      const p2 = getPoint(R_out, b);
      const p3 = getPoint(R_mid, b + arrowDepth);
      const p4 = getPoint(R_in, b);
      const p5 = getPoint(R_in, a);
      const p6 = getPoint(R_mid, a + arrowDepth);

      const largeArc = b - a > 180 ? 1 : 0;

      return [
        `M ${p1.x} ${p1.y}`,
        `A ${R_out} ${R_out} 0 ${largeArc} 1 ${p2.x} ${p2.y}`,
        `L ${p3.x} ${p3.y}`,
        `L ${p4.x} ${p4.y}`,
        `A ${R_in} ${R_in} 0 ${largeArc} 0 ${p5.x} ${p5.y}`,
        `L ${p6.x} ${p6.y}`,
        `Z`
      ].join(' ');
    };

    return (
      <svg width="100%" height="100%" viewBox="0 -10 200 220" style={{ overflow: 'visible' }}>
        {slices.map((slice) => (
          <path
            key={slice.name}
            d={createPath(slice.a, slice.b, slice.currentArrowDepth)}
            fill={slice.color}
            stroke="#ffffff"
            strokeWidth={2}
            strokeLinejoin="round"
            style={{ cursor: 'pointer', transition: 'opacity 0.2s ease-in-out' }}
            opacity={hoveredSegment && hoveredSegment !== slice.name ? 0.3 : 1}
            onMouseEnter={(e) => handleMouseMove(e, slice.name)}
            onMouseMove={(e) => handleMouseMove(e, slice.name)}
            onMouseLeave={() => setHoveredSegment(null)}
            onClick={() => onSectionClick && onSectionClick(slice.name)}
          />
        ))}
      </svg>
    );
  };

  const hoveredData = chartData.find(d => d.name === hoveredSegment);

  return (
    <Paper withBorder p="lg" radius="md" shadow="none" h="100%" style={{ display: 'flex', flexDirection: 'column' }}>
      <Title order={5} mb="md" ta="center" fw={700} style={{ color: '#111827' }}>Invoice Status-wise Distribution</Title>

      {/* Chart Container */}
      <Box style={{ position: 'relative', width: '100%', height: 230, paddingBottom: 10, flexShrink: 0, display: 'flex', justifyContent: 'center', alignItems: 'center' }} ref={containerRef}>
        <Box style={{ width: 220, height: 220 }}>
          {renderDonut()}
        </Box>
        
        {/* Hover Tooltip */}
        {hoveredData && hoveredSegment && (
          <div
            style={{
              position: 'absolute',
              left: mousePos.x + 15,
              top: mousePos.y + 15,
              pointerEvents: 'none',
              zIndex: 100,
              transition: 'opacity 0.1s ease',
            }}
          >
            <Paper shadow="xl" radius="md" p="xs" withBorder style={{ borderColor: hoveredData.color, backgroundColor: 'white' }}>
              <Text size="sm" fw={600} style={{ color: hoveredData.color }}>
                {hoveredData.name}
              </Text>
              <Text size="xs" c="dimmed" fw={500}>
                {formatCurrency(hoveredData.value)}
              </Text>
            </Paper>
          </div>
        )}
      </Box>

      {/* Custom Legend Section */}
      <Stack gap={0} mt="xs" style={{ flex: 1, justifyContent: 'center' }}>
        {chartData.map((item) => {
          const percentage = totalValue > 0 ? ((item.value / totalValue) * 100).toFixed(1) : '0.0';
          const isFaded = hoveredSegment && hoveredSegment !== item.name;

          return (
            <Group
              key={item.name}
              justify="space-between"
              align="center"
              wrap="nowrap"
              onClick={() => onSectionClick?.(item.name)}
              onMouseEnter={() => setHoveredSegment(item.name)}
              onMouseLeave={() => setHoveredSegment(null)}
              style={{
                cursor: 'pointer',
                opacity: isFaded ? 0.4 : 1,
                transition: 'opacity 0.2s ease-in-out',
                paddingTop: 4,
                paddingBottom: 4
              }}
            >
              {/* Left: Color Pentagon + Label */}
              <Group gap="xs" wrap="nowrap">
                <svg width={16} height={14} viewBox="0 0 16 14" style={{ flexShrink: 0 }}>
                  <path d="M0,2 L10,2 L15,7 L10,12 L0,12 Z" fill={item.color} />
                </svg>
                <Text fz={{ base: 11, sm: 14 }} fw={600} style={{ color: '#111827', whiteSpace: 'nowrap' }}>
                  {item.name}
                </Text>
              </Group>

              {/* Right: Value + Percentage */}
              <Group gap="xs" wrap="nowrap">
                <Text fz={{ base: 11, sm: 14 }} fw={500} style={{ color: '#374151', whiteSpace: 'nowrap' }}>
                  {formatCurrency(item.value)}
                </Text>
                <Text fz={{ base: 11, sm: 14 }} fw={500} style={{ color: '#9CA3AF', minWidth: '35px', textAlign: 'right', whiteSpace: 'nowrap' }}>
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

