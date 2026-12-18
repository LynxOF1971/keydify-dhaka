// ─────────────────────────────────────────────────────────────
//  Shop settings. Edit this file to change prices, colours,
//  delivery fees and where orders are sent.
// ─────────────────────────────────────────────────────────────

export const SHOP = {
  name: 'Keydify Dhaka',
  city: 'Dhaka, Bangladesh',
  // Orders open in WhatsApp, addressed to this number.
  // Country code + number, digits only. Example: 8801712345678
  whatsapp: '601128110824',
  // Numbers customers send bKash / Nagad payments to.
  bkash: '01XXXXXXXXX',
  nagad: '01XXXXXXXXX',
  facebook: 'https://www.facebook.com/keydify.dhaka/',
  instagram: 'https://www.instagram.com/keydify.dhaka/',
  // Google Sheet that logs every order. Paste your Apps Script web app link here
  // (it ends in /exec). Leave it empty to turn the sheet off. Steps: google-sheet/SETUP.md
  orderSheet: 'https://script.google.com/macros/s/AKfycbzlD4dtmHJKpao1pyaBtLN2uPC4wHCaRyPjezDqyihXkAz4Hd6s10BC9TJmTSx4x4ttBg/exec',
};

// Delivery fees in taka. Delivery is free when the items total
// (before delivery) reaches the amount for that area. 0 turns it off.
export const DELIVERY = {
  dhaka: 50,
  outside: 100,
  freeDhakaFrom: 600, // inside Dhaka: free from ৳600
  freeOutsideFrom: 900, // outside Dhaka: free from ৳900
};

// Free membership invitation card, added to every order whose items total
// (before delivery) is this amount or more. 0 turns it off.
export const MEMBERSHIP = {
  cardFrom: 600,
  // Members are found by mobile number in the membership form sheet, through the
  // same Apps Script link as orderSheet (google-sheet/Code.gs). Leave empty to turn off.
  check: 'https://script.google.com/macros/s/AKfycbzlD4dtmHJKpao1pyaBtLN2uPC4wHCaRyPjezDqyihXkAz4Hd6s10BC9TJmTSx4x4ttBg/exec',
  // Members get free delivery (inside and outside Dhaka) from this items total.
  freeDeliveryFrom: 500,
  // Member discounts on the items total, biggest first: 5% on any order, 10% from ৳1,200.
  discounts: [
    { from: 1200, percent: 10 },
    { from: 0, percent: 5 },
  ],
  maxOff: 150, // the member discount never goes above this many taka. 0 = no limit.
};

// Prices in taka.
// Money off bigger orders, by the items' total (everyone, members too): from this much → this much off.
export const BIG_ORDER = [
  { from: 1550, off: 50 },
  { from: 2550, off: 100 },
  { from: 3550, off: 150 },
  { from: 4500, off: 200 },
];

// Advance to pay before we print, by the order total:
// below ৳1,000 → the delivery charge; ৳1,000–1,650 → ৳100; ৳1,651–2,000 → ৳200; ৳2,001–3,000 → ৳300; … ৳5,001–6,000 → ৳600;
// above ৳6,000 → 30% (rounded up to the next ৳10).
export const ADVANCE = (total, delivery) => (total <= 0 ? 0 : total < 1000 ? delivery : total <= 1650 ? 100
  : total <= 6000 ? Math.max(200, Math.ceil(total / 1000) * 100) : Math.ceil(total * 0.3 / 10) * 10);

export const PRICES = {
  clickerFirstKey: 150, // English letters
  clickerFirstKeyBn: 200, // Bangla letters
  clickerExtraKey: 50, // every key after the first, symbols included
  clickerMaxKeys: 10,
  bag: 250, // backpack keyring (no longer listed in the shop)
  portrait: 290, // portrait keychain, one person: charged per photo (each photo is its own keychain)
  portraitTwo: 390, // portrait keychain, multiple people
  custom: 250, // custom design keychain: fixed price, we design it from the customer's idea
  bookBase: 350, // includes bookBasePages
  bookBasePages: 4,
  bookExtraPage: 25,
  bookPhoto: 25, // each photo the customer uploads to the photobook
  bookMaxPages: 6, // also the most photos a customer can upload
  bookName: 70,
  name: 150,
  maxColors: 5, // most colours we print on one name keychain (base, letters and symbols together)
  nfc: 150, // added to the name keychain; NFC keychain total is ৳300
  plate: 200,
  jersey: 200, // jersey keychain with 2 colours, and the Argentina jersey in its own colours
  jersey4: 250, // jersey keychain with 3 or 4 colours
  nameSymbol: 50, // each symbol on a name keychain (0 = free)
  dorieeBase: 150, // cord only
  dorieeLetter: 30, // each letter bead
  dorieeCharm: 30, // each selected charm
  dorieeMaxLetters: 10,
  backText: 70, // writing on the back of any keychain except Clicky and Doriee
  plateBack: 70, // phone number printed on the back of the number plate
  roundOff: 10, // an item whose price ends in 00 costs this much less (200 → 190, 300 → 290). 0 turns it off.
};

// The only filament colours the shop prints with.
export const COLORS = [
  { id: 'red', name: 'Red', hex: '#E8202A' },
  { id: 'orange', name: 'Orange', hex: '#FF7F11' },
  { id: 'yellow', name: 'Yellow', hex: '#FFE500' },
  { id: 'babypink', name: 'Baby Pink', hex: '#F7B6D9' },
  { id: 'lavender', name: 'Lavender', hex: '#B98BEF' },
  { id: 'hotpink', name: 'Hot Pink', hex: '#FF4FC8' },
  { id: 'green', name: 'Green', hex: '#12B33A' },
  { id: 'neon', name: 'Neon Green', hex: '#7DF52A' },
  { id: 'olive', name: 'Olive', hex: '#6B7A1E' },
  { id: 'blue', name: 'Blue', hex: '#0A5BE0' },
  { id: 'sky', name: 'Sky Blue', hex: '#7CCCF7' },
  { id: 'black', name: 'Black', hex: '#1C1C1C' },
  { id: 'white', name: 'White', hex: '#FFFFFF' },
  { id: 'gray', name: 'Gray', hex: '#A3A3A3' },
  { id: 'navy', name: 'Navy Blue', hex: '#1E2F5C' },
  { id: 'chocolate', name: 'Chocolate', hex: '#7A4228' },
  { id: 'bone', name: 'Bone White', hex: '#F4EEDF' },
  { id: 'oak', name: 'Oak', hex: '#D9A56A' },
];

// Real photos customers see when they tap "Real photo" on a preview.
// Put the image files in the photos/ folder and list them here.
// A product with no photos doesn't show the button.
export const REAL_PHOTOS = {
  clicker: ['photos/clicker-2.jpg', 'photos/clicker-1.jpg'],
  bag: [],
  portrait: ['photos/portrait-1.jpg'],
  book: [],
  nfc: ['photos/nfc-2.jpg', 'photos/nfc-1.jpg'],
  plate: [],
  jersey: ['photos/jersey-1.jpg'],
  name: [],
  doriee: ['photos/doriee-1.jpg'],
};

// Shown at the bottom of every memo (invoice). Change the wording here any time.
export const MEMO_POLICY = [
  'Every item is custom-made for you, so we can\'t accept returns or give refunds for a change of mind, a name or spelling you approved, or colour looking slightly different from your screen.',
  'If your item arrives damaged or not as ordered, message us on WhatsApp within 24 hours of delivery with photos or an unboxing video. We\'ll remake or replace it for free.',
  'The advance confirms your order and starts production, so it can\'t be refunded once printing has started.',
  'If the parcel is refused at delivery, the advance covers the delivery and production cost.',
  'Please check your parcel in front of the delivery person before paying.',
];
