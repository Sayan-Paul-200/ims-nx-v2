import React from 'react';
import { Page, Text, View, Document, StyleSheet, Image, Font } from '@react-pdf/renderer';
import { DashboardStats, DetailedReportStats } from '@lib/services/dashboard';

// Register a standard font that supports INR symbol (Roboto)
Font.register({
    family: 'Roboto',
    fonts: [
        { src: 'https://cdnjs.cloudflare.com/ajax/libs/ink/3.1.10/fonts/Roboto/roboto-light-webfont.ttf', fontWeight: 300 },
        { src: 'https://cdnjs.cloudflare.com/ajax/libs/ink/3.1.10/fonts/Roboto/roboto-regular-webfont.ttf', fontWeight: 400 },
        { src: 'https://cdnjs.cloudflare.com/ajax/libs/ink/3.1.10/fonts/Roboto/roboto-medium-webfont.ttf', fontWeight: 500 },
        { src: 'https://cdnjs.cloudflare.com/ajax/libs/ink/3.1.10/fonts/Roboto/roboto-bold-webfont.ttf', fontWeight: 700 },
    ]
});

const styles = StyleSheet.create({
    page: {
        paddingTop: 40,
        paddingBottom: 80, // Increased to prevent footer overlap
        paddingHorizontal: 40,
        fontFamily: 'Roboto',
        backgroundColor: '#ffffff',
        fontSize: 10,
        color: '#333'
    },
    headerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderBottomWidth: 2,
        borderBottomColor: '#228be6',
        paddingBottom: 15,
        marginBottom: 20
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10
    },
    logo: {
        width: 40,
        height: 40,
        objectFit: 'contain'
    },
    companyName: {
        fontSize: 16,
        fontWeight: 700, // Bold
        color: '#1c7ed6',
        textTransform: 'uppercase'
    },
    reportTitle: {
        fontSize: 18,
        fontWeight: 700, // Bold
        color: '#333',
        textAlign: 'right'
    },
    metaData: {
        fontSize: 9,
        color: '#666',
        textAlign: 'right',
        marginTop: 4
    },
    metaDataHighlight: {
        fontSize: 10,
        fontWeight: 700,
        color: '#228be6', // Blue to match theme
        textAlign: 'right',
        marginTop: 4
    },
    section: {
        marginBottom: 20,
    },
    cardSection: {
        marginBottom: 20,
        padding: 10,
        borderRadius: 5
    },
    sectionTitle: {
        fontSize: 12,
        fontWeight: 700, // Bold
        marginBottom: 10,
        color: '#228be6',
        borderBottomWidth: 1,
        borderBottomColor: '#dee2e6',
        paddingBottom: 4
    },
    statsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10
    },
    statCard: {
        width: '30%',
        padding: 10,
        borderRadius: 4,
        borderWidth: 1,
        borderColor: '#e9ecef'
    },
    statLabel: {
        fontSize: 8,
        color: '#868e96',
        textTransform: 'uppercase',
        marginBottom: 4
    },
    statValue: {
        fontSize: 12,
        fontWeight: 700, // Bold
        color: '#212529'
    },
    chartSection: {
        marginTop: 20
    },
    chartContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        padding: 10,
        borderWidth: 1,
        borderColor: '#f1f3f5',
        borderRadius: 5
    },
    chartImage: {
        width: '90%',
        height: 250,
        objectFit: 'contain'
    },
    chartCaption: {
        textAlign: 'center',
        marginTop: 8,
        fontSize: 9,
        color: '#868e96'
    },
    table: {
        width: '100%',
        marginTop: 10,
        // Removed outer border to look better across pages
    },
    tableHeader: {
        flexDirection: 'row',
        borderBottomWidth: 1,
        borderBottomColor: '#000', // Darker for header
        backgroundColor: '#f8f9fa', // Light gray background
        padding: 6,
    },
    tableRow: {
        flexDirection: 'row',
        borderBottomWidth: 1,
        borderBottomColor: '#f1f3f5',
        padding: 6,
    },
    tableCell: {
        fontSize: 9,
        flex: 1,
    },
    tableCellHeader: {
        fontSize: 9,
        fontWeight: 700,
        color: '#1971c2',
        flex: 1,
    },
    tableCellNumeric: {
        textAlign: 'right',
    },
    watermarkContainer: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 500, // High z-index to overlay content
    },
    watermarkText: {
        fontSize: 100,
        fontWeight: 700, // Bold
        color: '#000', // Black
        opacity: 0.1, // Transparency for overlay effect
        textTransform: 'uppercase',
        transform: 'rotate(-45deg)',
    },
    footer: {
        position: 'absolute',
        bottom: 30,
        left: 40,
        right: 40,
        textAlign: 'center',
        fontSize: 8,
        color: '#adb5bd',
        borderTopWidth: 1,
        borderTopColor: '#e9ecef',
        paddingTop: 10
    }
});

interface Props {
    stats: DashboardStats | null;
    chartImages: Record<string, string>; // map chart IDs to base64 images
    dateRange: [Date | null, Date | null];
    detailedStats?: DetailedReportStats | null;
    filters?: any;
}

const formatCurrency = (val: number) => {
    return 'Rs. ' + new Intl.NumberFormat('en-IN', {
        style: 'decimal',
        maximumFractionDigits: 0
    }).format(val);
};

export const DashboardReport = ({ stats, chartImages, dateRange, detailedStats, filters }: Props) => {
    const generatedDate = new Date().toLocaleString('en-IN', {
        dateStyle: 'full',
        timeStyle: 'short',
        timeZone: 'Asia/Kolkata'
    });

    const rangeStr = dateRange[0] && dateRange[1]
        ? `${dateRange[0].toLocaleDateString()} - ${dateRange[1].toLocaleDateString()}`
        : 'All Time';

    // Get absolute URL for logo if possible, or use relative if handled by bundler
    const logoUrl = window.location.origin + '/logo.png';

    return (
        <Document>
            <Page size="A4" style={styles.page}>

                {/* Header Row */}
                <View style={styles.headerRow}>
                    <View style={styles.headerLeft}>
                        {/* eslint-disable-next-line jsx-a11y/alt-text */}
                        <Image src={logoUrl} style={styles.logo} />
                        <View>
                            <Text style={styles.companyName}>Annu Projects Ltd.</Text>
                            <Text style={{ fontSize: 9, color: '#868e96' }}>Excellence in Execution</Text>
                        </View>
                    </View>
                    <View>
                        <Text style={styles.reportTitle}>Comprehensive Analysis</Text>
                        <Text style={styles.metaData}>Date: {generatedDate}</Text>
                        <Text style={styles.metaDataHighlight}>Period: {rangeStr}</Text>
                        {filters?.project && <Text style={styles.metaDataHighlight}>Project: {filters.project}</Text>}
                        {filters?.state && <Text style={styles.metaDataHighlight}>State: {filters.state}</Text>}
                        {filters?.status && <Text style={styles.metaDataHighlight}>Status: {filters.status}</Text>}
                        {filters?.billCategory && <Text style={styles.metaDataHighlight}>Category: {filters.billCategory}</Text>}
                    </View>
                </View>

                {/* Key Metrics Section */}
                <View style={styles.cardSection}>
                    <Text style={styles.sectionTitle}>Key Performance Indicators</Text>
                    <View style={styles.statsGrid}>
                        <View style={styles.statCard}>
                            <Text style={styles.statLabel}>Basic Value</Text>
                            <Text style={styles.statValue}>{formatCurrency(stats?.kpi?.invoiceBasicAmount || 0)}</Text>
                        </View>
                        <View style={styles.statCard}>
                            <Text style={styles.statLabel}>GST Amount</Text>
                            <Text style={styles.statValue}>{formatCurrency(stats?.kpi?.invoiceGstAmount || 0)}</Text>
                        </View>
                        <View style={styles.statCard}>
                            <Text style={styles.statLabel}>Total Value</Text>
                            <Text style={styles.statValue}>{formatCurrency(stats?.kpi?.totalAmount || 0)}</Text>
                        </View>
                        <View style={styles.statCard}>
                            <Text style={styles.statLabel}>Total Paid</Text>
                            <Text style={styles.statValue}>{formatCurrency(stats?.kpi?.amountPaidByClient || 0)}</Text>
                        </View>
                        <View style={styles.statCard}>
                            <Text style={styles.statLabel}>Balance Pending</Text>
                            <Text style={{ ...styles.statValue, color: '#fa5252' }}>{formatCurrency(stats?.kpi?.balancePendingAmount || 0)}</Text>
                        </View>
                        <View style={styles.statCard}>
                            <Text style={styles.statLabel}>Net Payable</Text>
                            <Text style={styles.statValue}>{formatCurrency(stats?.kpi?.netPayable || 0)}</Text>
                        </View>
                    </View>
                </View>

                {/* Project Analysis Table */}
                {detailedStats?.byProject && detailedStats.byProject.length > 0 && !filters?.project && (
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>Project Performance Analysis</Text>
                        <View style={styles.table}>
                            <View style={styles.tableHeader} fixed>
                                <Text style={{ ...styles.tableCellHeader, flex: 2 }}>Project Name</Text>
                                <Text style={{ ...styles.tableCellHeader, ...styles.tableCellNumeric }}>Total Value</Text>
                                <Text style={{ ...styles.tableCellHeader, ...styles.tableCellNumeric }}>Paid Value</Text>
                                <Text style={{ ...styles.tableCellHeader, ...styles.tableCellNumeric }}>Pending</Text>
                            </View>
                            {detailedStats.byProject.map((item, idx) => (
                                <View key={idx} style={styles.tableRow}>
                                    <Text style={{ ...styles.tableCell, flex: 2 }}>{item.name}</Text>
                                    <Text style={{ ...styles.tableCell, ...styles.tableCellNumeric }}>{formatCurrency(item.totalValue)}</Text>
                                    <Text style={{ ...styles.tableCell, ...styles.tableCellNumeric }}>{formatCurrency(item.paidValue)}</Text>
                                    <Text style={{ ...styles.tableCell, ...styles.tableCellNumeric }}>{formatCurrency(item.pendingValue)}</Text>
                                </View>
                            ))}
                        </View>
                    </View>
                )}

                {/* State Analysis Table */}
                {detailedStats?.byState && detailedStats.byState.length > 0 && !filters?.state && (
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>State Performance Analysis</Text>
                        <View style={styles.table}>
                            <View style={styles.tableHeader} fixed>
                                <Text style={{ ...styles.tableCellHeader, flex: 2 }}>State Name</Text>
                                <Text style={{ ...styles.tableCellHeader, ...styles.tableCellNumeric }}>Total Value</Text>
                                <Text style={{ ...styles.tableCellHeader, ...styles.tableCellNumeric }}>Paid Value</Text>
                                <Text style={{ ...styles.tableCellHeader, ...styles.tableCellNumeric }}>Pending</Text>
                            </View>
                            {detailedStats.byState.map((item, idx) => (
                                <View key={idx} style={styles.tableRow}>
                                    <Text style={{ ...styles.tableCell, flex: 2 }}>{item.name}</Text>
                                    <Text style={{ ...styles.tableCell, ...styles.tableCellNumeric }}>{formatCurrency(item.totalValue)}</Text>
                                    <Text style={{ ...styles.tableCell, ...styles.tableCellNumeric }}>{formatCurrency(item.paidValue)}</Text>
                                    <Text style={{ ...styles.tableCell, ...styles.tableCellNumeric }}>{formatCurrency(item.pendingValue)}</Text>
                                </View>
                            ))}
                        </View>
                    </View>
                )}

                {/* Status Analysis Table */}
                {detailedStats?.byStatus && detailedStats.byStatus.length > 0 && (
                    <View style={styles.section} wrap={false}>
                        <Text style={styles.sectionTitle}>Invoice Status Breakdown</Text>
                        <View style={styles.table}>
                            <View style={styles.tableHeader} fixed>
                                <Text style={{ ...styles.tableCellHeader, flex: 2 }}>Status</Text>
                                <Text style={{ ...styles.tableCellHeader, flex: 0.5, textAlign: 'center' }}>Count</Text>
                                <Text style={{ ...styles.tableCellHeader, ...styles.tableCellNumeric }}>Total Value</Text>
                                <Text style={{ ...styles.tableCellHeader, ...styles.tableCellNumeric }}>Pending</Text>
                            </View>
                            {detailedStats.byStatus.map((item, idx) => (
                                <View key={idx} style={styles.tableRow}>
                                    <Text style={{ ...styles.tableCell, flex: 2 }}>{item.name}</Text>
                                    <Text style={{ ...styles.tableCell, flex: 0.5, textAlign: 'center' }}>{item.count}</Text>
                                    <Text style={{ ...styles.tableCell, ...styles.tableCellNumeric }}>{formatCurrency(item.totalValue)}</Text>
                                    <Text style={{ ...styles.tableCell, ...styles.tableCellNumeric }}>{formatCurrency(item.pendingValue)}</Text>
                                </View>
                            ))}
                        </View>
                    </View>
                )}

                {/* Bill Category Analysis Table */}
                {detailedStats?.byCategory && detailedStats.byCategory.length > 0 && (
                    <View style={styles.section} wrap={false}>
                        <Text style={styles.sectionTitle}>Revenue by Bill Category</Text>
                        <View style={styles.table}>
                            <View style={styles.tableHeader} fixed>
                                <Text style={{ ...styles.tableCellHeader, flex: 2 }}>Category Name</Text>
                                <Text style={{ ...styles.tableCellHeader, ...styles.tableCellNumeric }}>Total Value</Text>
                            </View>
                            {detailedStats.byCategory.map((item, idx) => (
                                <View key={idx} style={styles.tableRow}>
                                    <Text style={{ ...styles.tableCell, flex: 2 }}>{item.name}</Text>
                                    <Text style={{ ...styles.tableCell, ...styles.tableCellNumeric }}>{formatCurrency(item.value)}</Text>
                                </View>
                            ))}
                        </View>
                    </View>
                )}

                {/* Deduction Breakdown Table */}
                {detailedStats?.deductionBreakdown && detailedStats.deductionBreakdown.length > 0 && (
                    <View style={styles.section} wrap={false}>
                        <Text style={styles.sectionTitle}>Deduction Breakdown</Text>
                        <View style={styles.table}>
                            <View style={styles.tableHeader} fixed>
                                <Text style={{ ...styles.tableCellHeader, flex: 2 }}>Deduction Type</Text>
                                <Text style={{ ...styles.tableCellHeader, ...styles.tableCellNumeric }}>Amount Deducted</Text>
                            </View>
                            {detailedStats.deductionBreakdown.map((item, idx) => (
                                <View key={idx} style={styles.tableRow}>
                                    <Text style={{ ...styles.tableCell, flex: 2 }}>{item.name}</Text>
                                    <Text style={{ ...styles.tableCell, ...styles.tableCellNumeric }}>{formatCurrency(item.value)}</Text>
                                </View>
                            ))}
                            <View style={{ ...styles.tableRow, borderTopWidth: 2, borderTopColor: '#dee2e6' }}>
                                <Text style={{ ...styles.tableCell, flex: 2, fontWeight: 700 }}>Total Deductions</Text>
                                <Text style={{ ...styles.tableCell, ...styles.tableCellNumeric, fontWeight: 700 }}>
                                    {formatCurrency(detailedStats.deductionBreakdown.reduce((sum, item) => sum + item.value, 0))}
                                </Text>
                            </View>
                        </View>
                    </View>
                )}


                {/* Chart 1: Status Distribution */}
                {chartImages['status-chart'] && (
                    <View style={styles.chartSection} wrap={false}>
                        <Text style={styles.sectionTitle}>Invoice Status Distribution</Text>
                        <View style={styles.chartContainer}>
                            <Image src={chartImages['status-chart']} style={styles.chartImage} />
                        </View>
                        <Text style={styles.chartCaption}>Overview of invoice statuses for the selected period.</Text>
                    </View>
                )}

                {/* Chart 2: State Performance */}
                {chartImages['state-chart'] && (
                    <View style={styles.chartSection} wrap={false}>
                        <Text style={styles.sectionTitle}>Performance by State</Text>
                        <View style={styles.chartContainer}>
                            <Image src={chartImages['state-chart']} style={styles.chartImage} />
                        </View>
                        <Text style={styles.chartCaption}>Revenue distribution across different states.</Text>
                    </View>
                )}

                {/* Chart 3: Ageing Analysis */}
                {chartImages['ageing-chart'] && (
                    <View style={styles.chartSection} wrap={false}>
                        <Text style={styles.sectionTitle}>Ageing Analysis</Text>
                        <View style={styles.chartContainer}>
                            <Image src={chartImages['ageing-chart']} style={styles.chartImage} />
                        </View>
                        <Text style={styles.chartCaption}>Ageing schedule of pending invoices (days since invoice date).</Text>
                    </View>
                )}

                {/* Footer */}
                <Text style={styles.footer} render={({ pageNumber, totalPages }) => (
                    `Page ${pageNumber} of ${totalPages} - Generated by Invoice Management System | \u00A9 ${new Date().getFullYear()} Annu Project Ltd. All rights reserved.`
                )} fixed />

                {/* Watermark */}
                <View style={styles.watermarkContainer} fixed>
                    <Text style={styles.watermarkText}>Annu Project Ltd.</Text>
                </View>
            </Page>
        </Document>
    );
};
