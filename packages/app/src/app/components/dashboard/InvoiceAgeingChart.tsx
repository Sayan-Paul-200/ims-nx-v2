import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Card, Group, Text, ThemeIcon } from '@mantine/core';
import { IconChartBar } from '@tabler/icons-react';

interface InvoiceAgeingChartProps {
    data: { range: string; invoiceDate: number; submissionDate: number }[];
    onBarClick?: (data: { range: string; series: string }) => void;
}

export const InvoiceAgeingChart = ({ data, onBarClick }: InvoiceAgeingChartProps) => {
    const formatCount = (value: number | undefined | null) => {
        if (value === undefined || value === null) return '';
        const formatted = new Intl.NumberFormat('en-IN', {
            style: 'decimal',
            notation: 'compact',
            maximumFractionDigits: 1
        }).format(value);
        return formatted.replace(/(\d)([a-zA-Z]+)$/, '$1 $2');
    };

    return (
        <Card withBorder padding="lg" radius="md" shadow="none" h="100%" style={{ display: 'flex', flexDirection: 'column' }}>
            <Card.Section withBorder inheritPadding py="sm" style={{ width: '100%' }}>
                <Group gap="xs">
                    <ThemeIcon size="sm" variant="light" color="blue">
                        <IconChartBar size={14} />
                    </ThemeIcon>
                    <Text fw={600}>OVERDUE AGEING ANALYSIS</Text>
                </Group>
            </Card.Section>

            <div style={{ flex: 1, minHeight: 300, width: '100%', marginTop: 20 }}>
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data} margin={{ top: 20, right: 30, left: 30, bottom: 5 }} barCategoryGap="20%" barGap={8}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e0e0e0" />
                        <XAxis
                            dataKey="range"
                            axisLine={false}
                            tickLine={false}
                            tick={{ fill: '#868e96', fontSize: 12 }}
                            dy={10}
                        />
                        <YAxis
                            axisLine={false}
                            tickLine={false}
                            tick={{ fill: '#868e96', fontSize: 12 }}
                            tickFormatter={(val) => formatCount(val as number)}
                            dx={-8}
                            label={{
                                value: 'COUNT',
                                angle: -90,
                                position: 'insideLeft',
                                style: {
                                    textAnchor: 'middle',
                                    fill: '#868e96',
                                    fontWeight: 700,
                                    fontSize: 12,
                                    letterSpacing: '2px',
                                    textTransform: 'uppercase'
                                }
                            }}
                        />
                        <Tooltip
                            cursor={{ fill: 'rgba(0,0,0,0.03)' }}
                            contentStyle={{ borderRadius: 8, border: 'none', boxShadow: 'none', padding: '12px' }}
                            itemStyle={{ fontSize: 13, padding: '2px 0' }}
                            labelStyle={{ fontWeight: 600, color: '#333', marginBottom: 8 }}
                            formatter={(value: any, name: any) => [new Intl.NumberFormat('en-IN').format(value), name]}
                        />

                        <Bar
                            dataKey="invoiceDate"
                            name="Invoice Date"
                            fill="#f59e0b"
                            radius={[6, 6, 0, 0]}
                            maxBarSize={40}
                            cursor="pointer"
                            // pass payload explicitly to avoid TS error on 'entry.range'
                            onClick={(entry: any) => onBarClick && onBarClick({ range: entry.range, series: 'invoiceDate' })}
                            animationDuration={2000}
                            animationEasing="ease-out"
                        />
                        <Bar
                            dataKey="submissionDate"
                            name="Submission Date"
                            fill="#fcd34d"
                            radius={[6, 6, 0, 0]}
                            maxBarSize={40}
                            cursor="pointer"
                            onClick={(entry: any) => onBarClick && onBarClick({ range: entry.range, series: 'submissionDate' })}
                            animationDuration={2000}
                            animationEasing="ease-out"
                        />
                    </BarChart>
                </ResponsiveContainer>
            </div>

            <Group justify="center" mt="lg" gap="xl">
                <Group gap={8}>
                    <div style={{ width: 12, height: 12, backgroundColor: '#f59e0b', borderRadius: 2 }}></div>
                    <Text size="xs" fw={500} c="dimmed" tt="uppercase">Invoice Date</Text>
                </Group>
                <Group gap={8}>
                    <div style={{ width: 12, height: 12, backgroundColor: '#fcd34d', borderRadius: 2 }}></div>
                    <Text size="xs" fw={500} c="dimmed" tt="uppercase">Submission Date</Text>
                </Group>
            </Group>
        </Card>
    );
};
