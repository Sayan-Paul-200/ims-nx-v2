const XLSX = require('xlsx');
try {
  const workbook = XLSX.readFile('sample-data-real-import.xlsx');
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const json = XLSX.utils.sheet_to_json(sheet, { defval: null });
  if (json.length > 0) {
    console.log('Headers:', JSON.stringify(Object.keys(json[0])));
    console.log('First Row Data:', JSON.stringify(json[0], null, 2));
  } else {
    console.log('Empty sheet');
  }
} catch (e) {
  console.error(e);
}
