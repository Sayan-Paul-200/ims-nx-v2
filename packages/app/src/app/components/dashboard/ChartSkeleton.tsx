import { Card, Group, Skeleton, Stack } from '@mantine/core';

interface ChartSkeletonProps {
    type: 'bar' | 'donut' | 'kpi' | 'table' | 'deductions';
    height?: number;
}

export const ChartSkeleton = ({ type, height = 300 }: ChartSkeletonProps) => {
    if (type === 'kpi') {
        return (
            <Card withBorder padding="lg" radius="md" shadow="none">
                <Group justify="space-between" mb="xs">
                    <Skeleton height={12} width="60%" radius="xl" />
                    <Skeleton height={20} width={20} radius="xl" />
                </Group>
                <Skeleton height={24} width="80%" radius="xl" mb="md" />
                <Skeleton height={8} width="40%" radius="xl" />
            </Card>
        );
    }

    if (type === 'bar') {
        return (
            <Card withBorder padding="lg" radius="md" shadow="none" h="100%">
                <Card.Section withBorder inheritPadding py="sm" mb="md">
                    <Group gap="xs">
                        <Skeleton height={20} width={20} circle />
                        <Skeleton height={16} width={150} radius="xl" />
                    </Group>
                </Card.Section>
                <Group align="flex-end" justify="space-between" h={height - 100} px="md" gap="xs">
                    {[1, 2, 3, 4, 5, 6].map((i) => (
                        <Group key={i} gap={4} align="flex-end" style={{ height: '100%', flex: 1 }}>
                            <Skeleton height={`${30 + Math.random() * 60}%`} radius="sm" style={{ flex: 1 }} animate />
                            <Skeleton height={`${30 + Math.random() * 60}%`} radius="sm" style={{ flex: 1 }} animate />
                        </Group>
                    ))}
                </Group>
                <Group justify="center" mt="lg" gap="xl">
                    <Group gap={8}>
                        <Skeleton height={12} width={12} radius={2} />
                        <Skeleton height={10} width={60} radius="xl" />
                    </Group>
                    <Group gap={8}>
                        <Skeleton height={12} width={12} radius={2} />
                        <Skeleton height={10} width={80} radius="xl" />
                    </Group>
                </Group>
            </Card>
        );
    }

    if (type === 'donut') {
        return (
            <Card withBorder padding="lg" radius="md" shadow="none" h="100%">
                <Card.Section withBorder inheritPadding py="sm" mb="md">
                    <Group gap="xs">
                        <Skeleton height={20} width={20} circle />
                        <Skeleton height={16} width={120} radius="xl" />
                    </Group>
                </Card.Section>
                <Group justify="center" align="center" h={height - 100}>
                    <Skeleton height={180} width={180} circle animate />
                </Group>
                <Group justify="center" mt="md" gap="xs">
                    <Skeleton height={10} width={60} radius="xl" />
                    <Skeleton height={10} width={60} radius="xl" />
                    <Skeleton height={10} width={60} radius="xl" />
                </Group>
            </Card>
        );
    }

    if (type === 'deductions') {
        return (
            <Card withBorder padding="lg" radius="md" shadow="none" h="100%">
                <Card.Section withBorder inheritPadding py="sm" mb="md">
                    <Group gap="xs">
                        <Skeleton height={20} width={20} circle />
                        <Skeleton height={16} width={100} radius="xl" />
                    </Group>
                </Card.Section>
                <Stack gap="md">
                    {[1, 2, 3, 4].map(i => (
                        <Group key={i} justify="space-between">
                            <Group>
                                <Skeleton height={30} width={30} radius="md" />
                                <Stack gap={4}>
                                    <Skeleton height={12} width={80} radius="xl" />
                                    <Skeleton height={8} width={40} radius="xl" />
                                </Stack>
                            </Group>
                            <Skeleton height={16} width={60} radius="xl" />
                        </Group>
                    ))}
                </Stack>
            </Card>
        );
    }

    // Table
    return (
        <Card withBorder padding="lg" radius="md" shadow="none">
            <Stack gap="md">
                <Group justify="space-between">
                    <Skeleton height={20} width={150} radius="xl" />
                    <Skeleton height={30} width={100} radius="md" />
                </Group>
                <Skeleton height={40} radius="md" mb="xs" />
                {[1, 2, 3, 4, 5].map((i) => (
                    <Skeleton key={i} height={30} radius="sm" />
                ))}
            </Stack>
        </Card>
    );
};
