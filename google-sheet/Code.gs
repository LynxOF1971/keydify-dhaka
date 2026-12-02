// KeyDify website order enquiries → Google Sheet.
// Bind this Apps Script project to the KeyDify order spreadsheet.

const SHEET_NAME = 'Order enquiries';
const SPREADSHEET_ID = '1dZbnAcd31xL33agXaS9uhbVVS6lk76ujPEtWJqVimiE';
const HEADERS = [
  'Received at', 'Order ID', 'Customer name', 'Phone', 'Address', 'Delivery area',
  'Items', 'Customization details', 'Items total (৳)', 'Delivery (৳)', 'Order total (৳)',
  'Photos to send', 'Customer note', 'Design preview link', 'Status',
];

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const order = JSON.parse(e?.postData?.contents || '{}');
    if (![order.id, order.name, order.phone, order.address, order.items].every((value) => String(value || '').trim())) {
      return ContentService.createTextOutput('missing required order fields');
    }

    getSheet_().appendRow([
      new Date(), safeCell_(order.id), safeCell_(order.name), "'" + digits_(order.phone),
      safeCell_(order.address), safeCell_(order.area), safeCell_(order.items), safeCell_(order.details),
      number_(order.sub), number_(order.delivery), number_(order.total), number_(order.photos),
      safeCell_(order.note || ''), safeCell_(order.link), 'Unconfirmed enquiry',
    ]);
    return ContentService.createTextOutput('ok');
  } catch (err) {
    console.error(err);
    return ContentService.createTextOutput('error');
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  return ContentService.createTextOutput('KeyDify order enquiry sheet is connected.');
}

function getSheet_() {
  const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
  let sheet = spreadsheet.getSheetByName(SHEET_NAME);
  if (!sheet) sheet = spreadsheet.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function safeCell_(value) {
  const text = String(value ?? '').slice(0, 5000);
  // Stop customer supplied text from being interpreted as a spreadsheet formula.
  return /^[=+@\-]/.test(text) ? "'" + text : text;
}

function digits_(value) {
  return String(value ?? '').replace(/\D/g, '').slice(0, 20);
}

function number_(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}
