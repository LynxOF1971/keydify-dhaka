// Layerly orders → Google Sheet
// Paste this into Extensions → Apps Script in your order sheet, then deploy it as a web app
// (steps in google-sheet/SETUP.md). Every order placed on the website adds one row.

const SHEET_NAME = 'Orders';
const HEADERS = [
  'Time', 'Order ID', 'Customer name', 'Phone', 'Address', 'Area',
  'Items', 'Item details', 'Items total (৳)', 'Delivery (৳)', 'Total (৳)',
  'Photos to send', 'Note', 'Design link', 'Status',
];

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000); // two orders at the same moment won't overwrite each other
  try {
    const o = JSON.parse(e.postData.contents);
    const sheet = getSheet_();
    sheet.appendRow([
      new Date(), o.id, o.name, "'" + o.phone, o.address, o.area,
      o.items, o.details, o.sub, o.delivery, o.total,
      o.photos || '', o.note || '', o.link, 'New',
    ]);
    return ContentService.createTextOutput('ok');
  } catch (err) {
    return ContentService.createTextOutput('error: ' + err);
  } finally {
    lock.releaseLock();
  }
}

// Opening the web app link in a browser just says it's working.
function doGet() {
  return ContentService.createTextOutput('Layerly order sheet is connected.');
}

function getSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) sheet = ss.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}
