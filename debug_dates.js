const XLSX = require('xlsx');

// Mock browser-like behavior if possible, or just standard node
const workbook = XLSX.readFile('sample-data-real-import.xlsx', { cellDates: true });
const sheetName = workbook.SheetNames[0];
const sheet = workbook.Sheets[sheetName];

// Get JSON
const json = XLSX.utils.sheet_to_json(sheet, { defval: null });

json.forEach((row, i) => {
  if (i < 5) { // Print first 5
    console.log(`Row ${i+1}:`);
    console.log('  Invoice Date (Raw):', row['Invoice Date']);
    console.log('  Type:', typeof row['Invoice Date']);
    if (row['Invoice Date'] instanceof Date) {
        console.log('  ISO:', row['Invoice Date'].toISOString());
    }
    console.log('  Invoice Number:', row['Invoice Number']); // Context
  }
});
