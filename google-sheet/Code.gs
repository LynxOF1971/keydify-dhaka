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

// Membership form responses. The website asks ?member=01XXXXXXXXX and gets back
// only {"member": true|false}; names and other details never leave the sheet.
const MEMBER_SPREADSHEET_ID = '1Gbc7MNj3_9c7mdu8HUccOxNPayZ6j4oodbaJXGoyqlc';
const MEMBER_SHEET_GID = 1935501261;

function doGet(e) {
  if (e && e.parameter && 'member' in e.parameter) {
    return ContentService.createTextOutput(JSON.stringify({ member: isMember_(e.parameter.member) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  return ContentService.createTextOutput('KeyDify order enquiry sheet is connected.');
}

// Last 10 digits of a Bangladesh mobile number (1XXXXXXXXX), or '' if it isn't one.
function phoneKey_(value) {
  const d = String(value ?? '').replace(/\D/g, '').slice(-10);
  return /^1[3-9]\d{8}$/.test(d) ? d : '';
}

function memberPhones_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('member-phones');
  if (hit !== null) return hit;
  const book = SpreadsheetApp.openById(MEMBER_SPREADSHEET_ID);
  const sheet = book.getSheets().find((s) => s.getSheetId() === MEMBER_SHEET_GID) || book.getSheets()[0];
  const rows = sheet.getDataRange().getDisplayValues();
  const head = (rows[0] || []).map((h) => String(h).toLowerCase());
  // Use the phone/mobile/WhatsApp columns; if none are named that way, look at every cell.
  let cols = head.map((h, i) => (/phone|mobile|number|whats|ফোন|মোবাইল|নম্বর|নাম্বার/.test(h) ? i : -1)).filter((i) => i >= 0);
  if (!cols.length) cols = head.map((_, i) => i);
  const keys = new Set();
  rows.slice(1).forEach((r) => cols.forEach((i) => { const k = phoneKey_(r[i]); if (k) keys.add(k); }));
  const list = ',' + [...keys].join(',') + ',';
  if (list.length < 90000) cache.put('member-phones', list, 120); // new members show within 2 minutes
  return list;
}

function isMember_(phone) {
  const k = phoneKey_(phone);
  return !!k && memberPhones_().indexOf(',' + k + ',') >= 0;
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
