import React from 'react';
import { Badge, Text, Group, Stack, Code, Popover, Box } from '@mantine/core';

interface AuditLogDetailsProps {
    details: any;
    action: string;
}

export const AuditLogDetails: React.FC<AuditLogDetailsProps> = ({ details, action }) => {
    if (!details || typeof details !== 'object') {
        return <Text size="sm" c="dimmed">No details</Text>;
    }

    // Helper to format values
    const formatValue = (value: any) => {
        if (value === null || value === undefined) return 'null';
        if (typeof value === 'boolean') return value ? 'Yes' : 'No';
        if (typeof value === 'object') return JSON.stringify(value);
        return String(value);
    };

    // Helper to format keys (camelCase -> Title Case)
    const formatKey = (key: string) => {
        return key
            .replace(/([A-Z])/g, ' $1') // Add space before capital letters
            .replace(/^./, (str) => str.toUpperCase()) // Capitalize first letter
            .trim();
    };

    // Unified Handler for Objects (CREATE, UPDATE, LOGIN, etc.)
    if (typeof details === 'object' && details !== null) {
        return (
            <Stack gap={2}>
                {Object.entries(details).slice(0, 3).map(([key, value]) => {
                    // Custom formatting for UPDATE (Old -> New)
                    let displayValue: React.ReactNode = formatValue(value);

                    if (action === 'UPDATE' && value && typeof value === 'object' && 'old' in value && 'new' in value) {
                        displayValue = (
                            <Group gap={4}>
                                <Text size="xs" c="red" td="line-through" fw={600}>{formatValue(value.old)}</Text>
                                <Text size="xs" c="dimmed">→</Text>
                                <Text size="xs" c="green" fw={600}>{formatValue(value.new)}</Text>
                            </Group>
                        );
                    }

                    return (
                        <Group key={key} gap={4} align="center" wrap="nowrap">
                            <Text fz={12} c="#64748b" style={{ whiteSpace: 'nowrap' }}>{formatKey(key)}:</Text>
                            <Text fz={12} fw={600} lineClamp={1} c="#1a1b1e" style={{ wordBreak: 'break-all' }}>{displayValue}</Text>
                        </Group>
                    );
                })}

                {/* Visual indicator for trimmed content */}
                {Object.keys(details).length > 3 && (
                    <Popover width={400} position="bottom" withArrow shadow="md">
                        <Popover.Target>
                            <Group gap={4} style={{ cursor: 'pointer' }}>
                                <Badge size="xs" variant="light" color="blue">
                                    +{Object.keys(details).length - 3} more
                                </Badge>
                            </Group>
                        </Popover.Target>
                        <Popover.Dropdown>
                            <Stack gap="xs">
                                {Object.entries(details).map(([key, value]) => {
                                    let displayValue: React.ReactNode = formatValue(value);

                                    if (action === 'UPDATE' && value && typeof value === 'object' && 'old' in value && 'new' in value) {
                                        displayValue = (
                                            <Group gap={4}>
                                                <Text size="xs" c="red" td="line-through">{formatValue(value.old)}</Text>
                                                <Text size="xs" c="dimmed">→</Text>
                                                <Text size="xs" c="green">{formatValue(value.new)}</Text>
                                            </Group>
                                        );
                                    }

                                    return (
                                        <Group key={key} justify="space-between" align="start">
                                            <Text size="xs" fw={500}>{key}:</Text>
                                            <Box style={{ maxWidth: '70%' }}>
                                                <Text size="xs" c="dimmed" style={{ wordBreak: 'break-word' }}>{displayValue}</Text>
                                            </Box>
                                        </Group>
                                    );
                                })}
                            </Stack>
                        </Popover.Dropdown>
                    </Popover>
                )}
            </Stack>
        );
    }

    return (
        <Code block style={{ maxHeight: 60, overflow: 'hidden', fontSize: '10px' }}>
            {JSON.stringify(details)}
        </Code>
    );
};
