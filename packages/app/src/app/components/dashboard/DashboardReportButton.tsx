import { useState, useCallback } from 'react';
import ReactDOM from 'react-dom';
import { Button, Tooltip, Box, BoxProps } from '@mantine/core';
import { IconDownload } from '@tabler/icons-react';
import { pdf } from '@react-pdf/renderer';

import { DashboardStats, DashboardService, DashboardFilter } from '@lib/services/dashboard';
import { captureChart } from '@lib/reportUtils';
import { DashboardReport } from './DashboardReport';

interface Props extends BoxProps {
    stats: DashboardStats | null;
    dateRange: [Date | null, Date | null];
    disabled?: boolean;
    onGenerateStart?: () => void;
    onGenerateEnd?: () => void;
    filters?: any; // DashboardFilter type from props (Names)
    filterIds?: any; // DashboardFilter type (IDs for backend)
    inline?: boolean;
    fullWidth?: boolean;
}

export const DashboardReportButton = ({ stats, dateRange, disabled, onGenerateStart, onGenerateEnd, filters, filterIds, inline, fullWidth, ...props }: Props) => {
    const [loading, setLoading] = useState(false);

    // Check if there is data to report
    const hasData = (stats?.kpi?.totalAmount || 0) > 0 || (stats?.deductions?.totalDeduction || 0) > 0;
    const isDisabled = disabled || !hasData;

    // Helper to trigger download of a blob
    const saveBlob = (blob: Blob, filename: string) => {
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        link.click();
        window.URL.revokeObjectURL(url);
    };

    const handleDownload = useCallback(async () => {
        if (!stats || isDisabled) return;
        setLoading(true);
        if (onGenerateStart) onGenerateStart();

        try {
            // 0. Fetch Detailed Stats
            let detailedStats = null;
            if (filters) {
                try {
                    detailedStats = await DashboardService.getReportStats({
                        startDate: filters.dateRange?.[0] || undefined,
                        endDate: filters.dateRange?.[1] || undefined,
                        project: filterIds?.project || filters.project,
                        state: filterIds?.state || filters.state,
                        status: filterIds?.status || filters.status,
                        billCategory: filterIds?.billCategory || filters.billCategory
                    });
                } catch (e) {
                    console.error("Failed to fetch detailed stats", e);
                }
            }

            // 1. Capture Charts
            // These IDs must match what we assign in AdminDashboard
            const chartIds = ['status-chart', 'state-chart', 'ageing-chart'];
            const chartImages: Record<string, string> = {};

            for (const id of chartIds) {
                const base64 = await captureChart(id);
                if (base64) {
                    chartImages[id] = base64;
                }
            }

            // 2. Generate PDF
            const blob = await pdf(
                <DashboardReport
                    stats={stats}
                    chartImages={chartImages}
                    dateRange={dateRange}
                    detailedStats={detailedStats}
                    filters={filters}
                />
            ).toBlob();

            // 3. Download
            const dateStr = new Date().toISOString().split('T')[0];
            saveBlob(blob, `comprehensive-analysis-report-${dateStr}.pdf`);

        } catch (error) {
            console.error('Failed to generate report:', error);
            alert('Failed to generate report. Please try again.');
        } finally {
            setLoading(false);
            if (onGenerateEnd) onGenerateEnd();
        }
    }, [stats, dateRange, isDisabled, onGenerateStart, onGenerateEnd, filters, filterIds]);

    // Portal Target
    const portalTarget = document.getElementById('header-actions');

    if (!portalTarget && !inline) return null;

    const content = (
        <Tooltip label={disabled ? "Please wait for dashboard to load..." : (!hasData ? "No data available for report" : "Download Comprehensive Analysis Report")}>
            <Box component="div" style={{ display: inline ? 'block' : 'inline-block', width: fullWidth ? '100%' : 'auto' }} {...props}>
                <Button
                    leftSection={loading ? undefined : <IconDownload size={16} />}
                    variant="light"
                    color="blue"
                    size="xs"
                    loading={loading}
                    disabled={isDisabled}
                    onClick={handleDownload}
                    fullWidth={fullWidth}
                    style={{ font: 'Inter', backgroundColor: 'transparent', border: '0.5px solid #228BE6', borderRadius: '8px' }}
                >
                    {loading ? 'Generating...' : 'Analysis Report'}
                </Button>
            </Box>
        </Tooltip>
    );

    if (inline) {
        return content;
    }

    return ReactDOM.createPortal(content, portalTarget!);
};
