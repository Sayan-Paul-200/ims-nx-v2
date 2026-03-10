import React from 'react';
import { Page, Text, View, Document, StyleSheet, Font, Image } from '@react-pdf/renderer';

// Register fonts
Font.register({
  family: 'Roboto',
  fonts: [
    { src: 'https://cdnjs.cloudflare.com/ajax/libs/pdfmake/0.1.66/fonts/Roboto/Roboto-Regular.ttf' },
    { src: 'https://cdnjs.cloudflare.com/ajax/libs/pdfmake/0.1.66/fonts/Roboto/Roboto-Medium.ttf', fontWeight: 'bold' },
    { src: 'https://cdnjs.cloudflare.com/ajax/libs/pdfmake/0.1.66/fonts/Roboto/Roboto-Italic.ttf', fontStyle: 'italic' },
  ],
});

const styles = StyleSheet.create({
  page: {
    padding: 20, // Reduced from 30
    fontFamily: 'Roboto',
    fontSize: 9, // Reduced from 10
    lineHeight: 1.3, // Fixed typo 'ineHeight' and reduced
    color: '#333',
    backgroundColor: '#fff',
  },
  // Header
  headerContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start', // Changed to flex-start for better alignment with added content
    marginBottom: 10, // Reduced from 20
    borderBottomWidth: 2,
    borderBottomColor: '#2563eb',
    paddingBottom: 10, // Reduced from 15
  },
  logoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  logo: {
    width: 50, // Reduced from 60
    height: 50, // Reduced from 60
    marginRight: 10,
    objectFit: 'contain',
  },
  companyName: {
    fontSize: 16, // Reduced from 20
    fontWeight: 'bold',
    color: '#1e3a8a',
    textTransform: 'uppercase',
  },
  invoiceTitleContainer: {
    alignItems: 'flex-end',
  },
  invoiceTitle: {
    fontSize: 20, // Reduced from 24
    fontWeight: 'bold',
    color: '#2563eb',
    letterSpacing: 1,
  },
  invoiceNumber: {
    fontSize: 10, // Reduced from 12
    color: '#64748b',
    marginTop: 2,
  },
  statusBadge: {
    marginTop: 4,
    paddingVertical: 2, // Reduced
    paddingHorizontal: 8, // Reduced
    borderRadius: 8,
    fontSize: 8, // Reduced
    fontWeight: 'bold',
    color: '#fff',
    textAlign: 'center',
  },

  // Sections
  section: {
    marginBottom: 8, // Reduced from 15
    padding: 6, // Reduced from 10
    backgroundColor: '#f8fafc',
    borderRadius: 4,
  },
  sectionTitle: {
    fontSize: 9, // Reduced
    fontWeight: 'bold',
    color: '#475569',
    marginBottom: 4, // Reduced from 8
    textTransform: 'uppercase',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    paddingBottom: 2,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  col: {
    flexDirection: 'column',
  },
  label: {
    fontSize: 7, // Reduced from 8
    color: '#64748b',
    marginBottom: 1,
    textTransform: 'uppercase',
  },
  value: {
    fontSize: 9, // Reduced form 10
    fontWeight: 'bold',
    color: '#0f172a',
  },

  // Table
  table: {
    marginTop: 5, // Reduced from 10
    borderRadius: 4,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    minHeight: 20, // Reduced from 25
    alignItems: 'center',
  },
  tableHeader: {
    backgroundColor: '#2563eb',
    color: '#fff',
    minHeight: 24, // Reduced from 30
  },
  tableHeaderCell: {
    fontSize: 8, // Reduced from 9
    fontWeight: 'bold',
    padding: 6, // Reduced from 8
  },
  tableCell: {
    padding: 6, // Reduced from 8
    fontSize: 8, // Reduced from 9
  },
  tableColDesc: { width: '50%' },
  tableColAmount: { width: '50%', textAlign: 'right' },

  // Totals
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingVertical: 2, // Reduced
    paddingHorizontal: 6, // Reduced
  },
  totalLabel: {
    fontSize: 9, // Reduced from 10
    color: '#64748b',
    marginRight: 15,
  },
  totalValue: {
    fontSize: 9, // Reduced from 10
    fontWeight: 'bold',
    minWidth: 70,
    textAlign: 'right',
  },
  grandTotalRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    backgroundColor: '#dbeafe',
    paddingVertical: 6, // Reduced
    paddingHorizontal: 6,
    marginTop: 4, // Reduced
    borderTopWidth: 1,
    borderTopColor: '#2563eb',
  },
  grandTotalLabel: {
    fontSize: 11, // Reduced from 12
    fontWeight: 'bold',
    color: '#1e3a8a',
    marginRight: 15,
  },
  grandTotalValue: {
    fontSize: 11, // Reduced from 12
    fontWeight: 'bold',
    color: '#1e3a8a',
    minWidth: 70,
    textAlign: 'right',
  },

  // Stamp
  stampImage: {
    position: 'absolute',
    bottom: 60,
    right: 40,
    width: 90,
    height: 90,
  },
  footer: {
    position: 'absolute',
    bottom: 20, // Reduced from 30
    left: 20,
    right: 20,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingTop: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  footerText: {
    fontSize: 7, // Reduced from 8
    color: '#94a3b8',
  }
});

interface InvoicePDFProps {
  invoice: any;
}

const formatCurrency = (amount: any) =>
  new Intl.NumberFormat('en-IN', { style: 'decimal', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(amount) || 0);

const formatDate = (date: any) =>
  date ? new Date(date).toLocaleDateString('en-GB') : '-';

const getStatusColor = (status: string) => {
  switch (status) {
    case 'Paid': return '#16a34a'; // Green
    case 'In Process':
    case 'Under Process': return '#2563eb'; // Blue
    case 'Cancelled':
    case 'Rejected':
    case 'Decline': return '#dc2626'; // Red
    case 'Credit Note Issued': return '#ca8a04'; // Yellow/Gold
    default: return '#64748b'; // Gray
  }
};

export const InvoicePDF = ({ invoice }: InvoicePDFProps) => (
  <Document>
    <Page size="A4" style={styles.page}>

      {/* Header with Logo */}
      <View style={styles.headerContainer}>
        <View style={styles.logoContainer}>
          {/* Logo - Assuming public/logo.png is accessible via URL if hosted, or relative path if local.
              React-PDF Image src needs to be a valid URL or base64 or path.
              For web apps, usually window.location.origin + '/logo.png' works.
          */}
          <Image
            src="/logo.png"
            style={styles.logo}
          />
          <View>
            <Text style={styles.companyName}>Annu Projects Ltd.</Text>
            {/* Creator Info Moved Here */}
            <View style={{ marginTop: 12 }}>
              <Text style={{ fontSize: 8, color: '#64748b' }}>Created By: <Text style={{ color: '#0f172a', fontWeight: 'bold' }}>{invoice.createdByName}</Text></Text>
              <Text style={{ fontSize: 8, color: '#64748b' }}>{invoice.createdByRole}</Text>
            </View>
          </View>
        </View>

        <View style={styles.invoiceTitleContainer}>
          <Text style={styles.invoiceTitle}>#{invoice.invoiceNumber}</Text>
          <View style={[styles.statusBadge, { backgroundColor: getStatusColor(invoice.status) }, { marginTop: 12 }]}>
            <Text>{invoice.status?.toUpperCase()}</Text>
          </View>
        </View>
      </View>

      {/* Project Details Grid */}
      <View style={styles.row}>
        {/* Left Col */}
        <View style={{ width: '55%' }}>
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Project Details</Text>
            <View style={[styles.row, { marginBottom: 6 }]}>
              <View style={[styles.col, { width: '60%' }]}>
                <Text style={styles.label}>Project Name</Text>
                <Text style={styles.value}>{invoice.projectName}</Text>
              </View>
              <View style={[styles.col, { width: '35%' }]}>
                <Text style={styles.label}>State</Text>
                <Text style={styles.value}>{invoice.stateName || 'N/A'}</Text>
              </View>
            </View>
            <View style={styles.row}>
              <View style={[styles.col, { width: '60%' }]}>
                <Text style={styles.label}>Bill Category</Text>
                <Text style={styles.value}>{invoice.billCategoryName || '-'}</Text>
              </View>
              <View style={[styles.col, { width: '35%' }]}>
                <Text style={styles.label}>Milestone</Text>
                <Text style={styles.value}>{invoice.milestoneName || '-'}</Text>
              </View>
            </View>
            {invoice.remarks && (
              <View style={{ marginTop: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: '#e2e8f0' }}>
                <Text style={styles.label}>Remarks</Text>
                <Text style={{ fontSize: 8, color: '#333' }}>{invoice.remarks}</Text>
              </View>
            )}
          </View>
        </View>

        {/* Right Col */}
        <View style={{ width: '40%' }}>
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Important Dates</Text>
            <View style={[styles.row, { marginBottom: 4 }]}>
              <Text style={styles.label}>Invoice Date</Text>
              <Text style={styles.value}>{formatDate(invoice.invoiceDate)}</Text>
            </View>
            <View style={[styles.row, { marginBottom: 4 }]}>
              <Text style={styles.label}>Submission Date</Text>
              <Text style={styles.value}>{formatDate(invoice.submissionDate)}</Text>
            </View>
            <View style={styles.row}>
              <Text style={styles.label}>Payment Date</Text>
              <Text style={styles.value}>{formatDate(invoice.paymentDate)}</Text>
            </View>
          </View>
          {/* Creator Info Removed from here */}
        </View>
      </View>

      {/* Financial Table */}
      <View style={{ marginTop: 10 }}>
        <Text style={[styles.sectionTitle, { borderBottomWidth: 0, marginBottom: 0 }]}>Financial Breakdown</Text>
        <View style={styles.table}>
          {/* Header */}
          <View style={[styles.tableRow, styles.tableHeader]}>
            <View style={[styles.tableColDesc, styles.tableHeaderCell]}><Text>Description</Text></View>
            <View style={[styles.tableColAmount, styles.tableHeaderCell]}><Text>Amount</Text></View>
          </View>

          {/* Basic */}
          <View style={styles.tableRow}>
            <View style={[styles.tableColDesc, styles.tableCell]}><Text>Basic Amount</Text></View>
            <View style={[styles.tableColAmount, styles.tableCell]}><Text>Rs. {formatCurrency(invoice.basicAmount)}</Text></View>
          </View>

          {/* GST */}
          <View style={styles.tableRow}>
            <View style={[styles.tableColDesc, styles.tableCell]}><Text>GST Amount ({invoice.gstPercentageValue || '0'}%)</Text></View>
            <View style={[styles.tableColAmount, styles.tableCell]}><Text>Rs. {formatCurrency(invoice.gstAmount)}</Text></View>
          </View>

          {/* Total Gross */}
          <View style={[styles.tableRow, { backgroundColor: '#f1f5f9' }]}>
            <View style={[styles.tableColDesc, styles.tableCell]}><Text style={{ fontWeight: 'bold' }}>Total Invoiced Amount</Text></View>
            <View style={[styles.tableColAmount, styles.tableCell]}><Text style={{ fontWeight: 'bold' }}>Rs. {formatCurrency(invoice.totalAmount)}</Text></View>
          </View>
        </View>
      </View>

      {/* Deductions */}
      <View style={{ marginTop: 15 }}>
        <Text style={[styles.sectionTitle, { color: '#b91c1c' }]}>Deductions & Adjustments</Text>
        <View style={[styles.table, { borderColor: '#fecaca' }]}>
          {[
            { label: 'Retention', value: invoice.retention },
            { label: 'TDS', value: invoice.tds },
            { label: 'GST TDS', value: invoice.gstTds },
            { label: 'BOCW', value: invoice.bocw },
            { label: 'Low Depth Deduction', value: invoice.lowDepthDeduction },
            { label: 'LD', value: invoice.ld },
            { label: 'SLA Penalty', value: invoice.slaPenalty },
            { label: 'Penalty', value: invoice.penalty },
            { label: 'Other Deduction', value: invoice.otherDeduction },
            { label: 'GST Withheld', value: invoice.gstWithheld },
          ].some(i => Number(i.value) > 0) ? (
            <>
              {[
                { label: 'Retention', value: invoice.retention },
                { label: 'TDS', value: invoice.tds },
                { label: 'GST TDS', value: invoice.gstTds },
                { label: 'BOCW', value: invoice.bocw },
                { label: 'Low Depth Deduction', value: invoice.lowDepthDeduction },
                { label: 'LD', value: invoice.ld },
                { label: 'SLA Penalty', value: invoice.slaPenalty },
                { label: 'Penalty', value: invoice.penalty },
                { label: 'Other Deduction', value: invoice.otherDeduction },
                { label: 'GST Withheld', value: invoice.gstWithheld },
              ].map((item, idx) => (
                Number(item.value) > 0 && (
                  <View key={idx} style={styles.tableRow}>
                    <View style={[styles.tableColDesc, styles.tableCell]}><Text>{item.label}</Text></View>
                    <View style={[styles.tableColAmount, styles.tableCell]}><Text style={{ color: '#ef4444' }}>- Rs. {formatCurrency(item.value)}</Text></View>
                  </View>
                )
              ))}
            </>
          ) : (
            <View style={styles.tableRow}>
              <View style={[styles.tableCell, { width: '100%', fontStyle: 'italic', color: '#94a3b8' }]}>
                <Text>No deductions applied.</Text>
              </View>
            </View>
          )}
        </View>
      </View>

      {/* Summary Totals */}
      <View style={{ marginTop: 20 }}>
        {/* Deductions Total */}
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total Deductions:</Text>
          <Text style={[styles.totalValue, { color: '#ef4444' }]}>- Rs. {formatCurrency(invoice.totalDeduction)}</Text>
        </View>

        {/* Passed Amount (if paid/partial) */}
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Passed Amount by Client:</Text>
          <Text style={styles.totalValue}>Rs. {formatCurrency(invoice.passedAmountByClient)}</Text>
        </View>

        {/* Net Payable */}
        <View style={styles.grandTotalRow}>
          <Text style={styles.grandTotalLabel}>NET PAYABLE:</Text>
          <Text style={styles.grandTotalValue}>Rs. {formatCurrency(invoice.netPayable)}</Text>
        </View>
      </View>

      {/* Payment Status Box */}
      <View style={{ marginTop: 20, flexDirection: 'row', gap: 10 }}>
        <View style={[styles.section, { flex: 1, backgroundColor: '#f0fdf4', borderColor: '#bbf7d0', borderWidth: 1 }]}>
          <Text style={[styles.label, { color: '#15803d' }]}>AMOUNT RECEIVED</Text>
          <Text style={[styles.value, { fontSize: 14, color: '#16a34a' }]}>Rs. {formatCurrency(invoice.amountPaidByClient)}</Text>
        </View>
        <View style={[styles.section, { flex: 1, backgroundColor: '#fef2f2', borderColor: '#fecaca', borderWidth: 1 }]}>
          <Text style={[styles.label, { color: '#b91c1c' }]}>BALANCE PENDING</Text>
          <Text style={[styles.value, { fontSize: 14, color: '#dc2626' }]}>Rs. {formatCurrency(invoice.balancePendingAmount)}</Text>
        </View>
      </View>

      {/* Stamp */}
      <Image src="/stamp.png" style={styles.stampImage} />

      {/* Footer */}
      <View style={styles.footer}>
        <View>
          <Text style={styles.footerText}>&copy; {new Date().getFullYear()} Annu Projects Ltd. All rights reserved.</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.footerText}>System Generated Invoice</Text>
          <Text style={styles.footerText}>ID: {invoice.id}</Text>
        </View>
      </View>
    </Page>
  </Document>
);
