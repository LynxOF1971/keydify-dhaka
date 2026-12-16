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
    if (order.kind === 'photo') return savePhoto_(order);
    if (order.kind === 'memo-code' || order.kind === 'invoice') return memo_(order);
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
  // ?members=count tells how many member numbers the script can read (no numbers are shown), to check the setup.
  if (e && e.parameter && e.parameter.members === 'count') {
    const n = memberPhones_().split(',').filter(Boolean).length;
    return ContentService.createTextOutput(JSON.stringify({ members: n })).setMimeType(ContentService.MimeType.JSON);
  }
  if (e && e.parameter && 'member' in e.parameter) {
    return ContentService.createTextOutput(JSON.stringify({ member: isMember_(e.parameter.member) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  return ContentService.createTextOutput('KeyDify order enquiry sheet is connected.');
}

// Bangla digits (০-৯) typed in the form count as ordinary digits.
function asciiDigits_(value) {
  return String(value ?? '').replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09E6));
}

// Last 10 digits of a Bangladesh mobile number (1XXXXXXXXX), or '' if it isn't one.
function phoneKey_(value) {
  const d = asciiDigits_(value).replace(/\D/g, '').slice(-10);
  return /^1[3-9]\d{8}$/.test(d) ? d : '';
}

// Every Bangladesh mobile number written anywhere in a cell: "01712-345678", "+880 1712 345678",
// "1712345678" (Sheets dropped the 0), Bangla digits, or two numbers in one cell.
function phonesIn_(value) {
  const text = asciiDigits_(value), out = [];
  (text.match(/(?:\+?88)?[\s-]*0?1[3-9](?:[\s-]*\d){8}/g) || []).forEach((m) => { const k = phoneKey_(m); if (k) out.push(k); });
  return out;
}

function memberPhones_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('member-phones');
  if (hit !== null) return hit;
  const book = SpreadsheetApp.openById(MEMBER_SPREADSHEET_ID);
  const sheet = book.getSheets().find((s) => s.getSheetId() === MEMBER_SHEET_GID) || book.getSheets()[0];
  const range = sheet.getDataRange();
  // Look in every cell, both as shown and as stored: a number cell can show as 8.80171E+12 or without its 0.
  const shown = range.getDisplayValues(), raw = range.getValues();
  const keys = new Set();
  shown.forEach((r, i) => r.forEach((cell, j) => {
    phonesIn_(cell).forEach((k) => keys.add(k));
    const v = raw[i][j];
    if (typeof v === 'number' && isFinite(v)) { const k = phoneKey_(Math.round(v).toString()); if (k) keys.add(k); }
  }));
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

// Portrait keychain photos, saved in the shop's Drive. The website puts the link in the WhatsApp
// order message and shows the photo on the order's design page.
const PHOTO_FOLDER = 'KeyDify portrait photos';
function savePhoto_(p) {
  const data = String(p.data || '');
  if (!data || data.length > 4000000 || !/^[A-Za-z0-9+/=]+$/.test(data)) return json_({ ok: false });
  const bytes = Utilities.base64Decode(data);
  if (bytes[0] !== -1 || bytes[1] !== -40) return json_({ ok: false }); // JPEG files start with FF D8
  const id = String(p.id || 'order').replace(/[^A-Za-z0-9-]/g, '').slice(0, 30) || 'order';
  const name = id + '-photo-' + (Math.max(1, Math.min(9, Number(p.n) || 1))) + '.jpg';
  const folders = DriveApp.getFoldersByName(PHOTO_FOLDER);
  const folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(PHOTO_FOLDER);
  const file = folder.createFile(Utilities.newBlob(bytes, 'image/jpeg', name));
  // Viewable by anyone who has the link, so the order's design page can show it. Links can't be guessed.
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return json_({ ok: true, url: file.getUrl(), id: file.getId() });
}

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}

// Run this once from the editor to give the script access to Drive (for portrait photos).
function authorizeDrive() {
  DriveApp.getRootFolder();
}

// ── Memo (invoice) page ──
// Only the website's Cloudflare worker can use these. The worker makes a random key and sends it every time;
// the first key this script receives is kept as the MEMO_KEY script property, and after that only that key
// works. (To start over, delete MEMO_KEY in Project Settings → Script properties.) The worker checks the shop's
// username and password; this script emails the 6-digit login code and saves finished invoices.
// Codes go to the Google account that owns this script (the shop's Gmail), whose Drive also holds the invoices.
const memoEmail_ = () => Session.getEffectiveUser().getEmail();
const INVOICE_FOLDER = 'Invoice';
function memo_(p) {
  const props = PropertiesService.getScriptProperties(), sent = String(p.key || '');
  let key = props.getProperty('MEMO_KEY');
  if (!key && /^[\w-]{40,64}$/.test(sent)) { props.setProperty('MEMO_KEY', sent); key = sent; }
  if (!key || sent !== key) return json_({ ok: false });
  if (p.kind === 'memo-code') {
    const code = String(p.code || '');
    if (!/^\d{6}$/.test(code)) return json_({ ok: false });
    const setting = p.reason === 'set';
    MailApp.sendEmail(memoEmail_(), (setting ? 'Keydify memo: set your password, code ' : 'Keydify memo login code: ') + code,
      (setting ? 'Someone asked to set the Keydify memo username and password. Your code is ' : 'Your Keydify memo login code is ') + code + '.\nIt works for 5 minutes.\n\n'
      + (setting ? 'If this was not you, ignore this email: nothing changes without this code.' : 'If you did not try to log in, someone knows the memo password: open a memo link and choose "Forgot password" to set a new one.'));
    return json_({ ok: true });
  }
  // Invoice: HTML from the memo page → PDF in Invoice / <Mon yyyy>, named by the customer's phone number.
  const phone = String(p.phone || '').replace(/\D/g, '');
  let html = String(p.html || '');
  if (!/^01\d{9}$/.test(phone) || !html || html.length > 5000000) return json_({ ok: false });
  // Customer photos are referenced as drive:FILE_ID and put into the PDF from Drive.
  html = html.replace(/src="drive:([\w-]{20,80})"/g, function (m, id) {
    try { const b = DriveApp.getFileById(id).getBlob(); return 'src="data:' + b.getContentType() + ';base64,' + Utilities.base64Encode(b.getBytes()) + '"'; }
    catch (err) { return 'src=""'; }
  });
  const month = Utilities.formatDate(new Date(), 'Asia/Dhaka', 'MMM yyyy');
  const top = folder_(DriveApp.getRootFolder(), INVOICE_FOLDER), folder = folder_(top, month);
  let name = phone + '.pdf', n = 1;
  while (folder.getFilesByName(name).hasNext()) name = phone + ' (' + (++n) + ').pdf';
  const pdf = Utilities.newBlob(html, 'text/html', phone + '.html').getAs('application/pdf').setName(name);
  const file = folder.createFile(pdf);
  return json_({ ok: true, url: file.getUrl(), name: name, folder: INVOICE_FOLDER + ' / ' + month });
}
function folder_(parent, name) {
  const it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}
// Run once from the editor after pasting, so the script may send email and save invoices.
function authorizeMemo() {
  DriveApp.getRootFolder();
  MailApp.getRemainingDailyQuota();
}
