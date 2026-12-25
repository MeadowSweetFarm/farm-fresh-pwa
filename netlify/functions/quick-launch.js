// Farm Fresh Montana — Quick Launch onboarding for Producers and Locations.
// Public (not-yet-logged-in) visitors create their initial account here, so every
// database write goes through this function with SUPABASE_SERVICE_KEY (RLS stays strict).
// Includes email validation (syntax + DNS MX) with a 6-digit verification code carried
// as an HMAC hash inside the signed setup token (no schema change), and physical
// address validation (no PO Boxes, US Census Geocoder with rural fallback).
const crypto = require('crypto');
const dns = require('dns').promises;

const DEFAULT_SUPABASE_URL = 'https://hypkxnzjljqlryxsixyp.supabase.co';
const SITE_URL = 'https://farmfreshmt.com';
const EMAIL_FROM = 'Farm Fresh Montana <info@farmfreshmt.com>';
const SETUP_TOKEN_TTL_SEC = 24 * 60 * 60; // 24 hours
const CENSUS_URL = 'https://geocoding.geo.census.gov/geocoder/locations/address';
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const US_STATES = new Set(['AL','AK','AZ','AR','CA','CO','CT','DE','DC','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY']);

const CORS_HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store'
};

function jsonResponse(statusCode, payload) {
  return { statusCode, headers: CORS_HEADERS, body: JSON.stringify(payload) };
}

// Same header rule as auth-login.js: Supabase "sb_secret_..." Secret keys must be sent
// only as "apikey" (they are not JWTs, so a Bearer header is rejected).
function serviceHeaders(serviceKey, extra) {
  const headers = { apikey: serviceKey, 'Content-Type': 'application/json', ...(extra || {}) };
  if (!String(serviceKey).startsWith('sb_secret_')) {
    headers.Authorization = 'Bearer ' + serviceKey;
  }
  return headers;
}

// Normalize a US phone to +1XXXXXXXXXX, or return '' if invalid.
function normalizePhone(p) {
  let d = String(p || '').replace(/\D/g, '');
  if (d.length === 11 && d[0] === '1') d = d.slice(1);
  if (d.length !== 10) return '';
  if (d[0] === '0' || d[0] === '1') return '';
  return '+1' + d;
}

function clean(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max || 300);
}

function escapeHtml(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// Strict-ish email syntax: one @, no spaces, valid local part chars, dotted domain with 2+ letter TLD.
const EMAIL_RE = /^[A-Za-z0-9!#$%&'*+/=?^_\x60{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_\x60{|}~-]+)*@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}$/;

function isValidEmailSyntax(email) {
  return typeof email === 'string' && email.length <= 254 && !email.includes('..') && EMAIL_RE.test(email);
}

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => { const e = new Error('timeout'); e.code = 'ETIMEOUT'; reject(e); }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// Returns { ok, reason }. Rejects only when DNS definitively says the domain can't receive mail.
async function checkEmailDomain(email, timeoutMs) {
  const domain = email.split('@')[1];
  const ms = timeoutMs || 2000;
  const notFound = code => code === 'ENOTFOUND' || code === 'ENODATA' || code === 'NXDOMAIN';
  try {
    const mx = await withTimeout(dns.resolveMx(domain), ms);
    if (Array.isArray(mx) && mx.some(r => r && r.exchange)) return { ok: true, reason: 'mx' };
  } catch (e) {
    if (e && e.code === 'ETIMEOUT') return { ok: true, reason: 'dns-timeout' };
    if (!(e && notFound(e.code))) return { ok: true, reason: 'dns-unavailable' };
  }
  try {
    const a = await withTimeout(dns.resolve4(domain), ms);
    if (Array.isArray(a) && a.length) return { ok: true, reason: 'a' };
    return { ok: false, reason: 'no-records' };
  } catch (e) {
    if (e && e.code === 'ETIMEOUT') return { ok: true, reason: 'dns-timeout' };
    if (e && notFound(e.code)) {
      try {
        const a6 = await withTimeout(dns.resolve6(domain), ms);
        if (Array.isArray(a6) && a6.length) return { ok: true, reason: 'aaaa' };
      } catch (_) {}
      return { ok: false, reason: 'domain-not-found' };
    }
    return { ok: true, reason: 'dns-unavailable' };
  }
}

function b64url(buf) {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function generateCode() {
  return String(crypto.randomInt(0, 1000000)).padStart(6, '0');
}

function hashCode(secret, id, role, code) {
  return b64url(crypto.createHmac('sha256', secret).update('ffm-ql-code-v1:' + role + ':' + String(id) + ':' + String(code)).digest());
}

function signSetupToken(secret, id, role, codeHash, nowSec, extra) {
  const payload = {
    id: Number(id), role, purpose: 'quick-launch',
    codeHash: codeHash || null,
    exp: (nowSec || Math.floor(Date.now() / 1000)) + SETUP_TOKEN_TTL_SEC
  };
  if (extra && typeof extra === 'object') {
    if (extra.vendorId != null) payload.vendorId = Number(extra.vendorId);
    if (extra.locationId != null) payload.locationId = Number(extra.locationId);
    if (extra.email) payload.email = String(extra.email).toLowerCase();
  }

  const body = b64url(JSON.stringify(payload));
  const sig = b64url(crypto.createHmac('sha256', secret).update('ffm-quick-launch-v1:' + body).digest());
  return body + '.' + sig;
}

function verifySetupToken(secret, token, nowSec) {
  if (typeof token !== 'string' || token.length > 1500) return null;
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const expected = b64url(crypto.createHmac('sha256', secret).update('ffm-quick-launch-v1:' + parts[0]).digest());
  const a = Buffer.from(parts[1]);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  let payload;
  try {
    payload = JSON.parse(Buffer.from(parts[0].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
  } catch (_) {
    return null;
  }
  if (!payload || payload.purpose !== 'quick-launch') return null;
  if (!['producer', 'location', 'both'].includes(payload.role)) return null;
  if (!Number.isInteger(payload.id) || payload.id <= 0) return null;
  if (payload.role === 'both' && (!Number.isInteger(payload.vendorId) || !Number.isInteger(payload.locationId))) return null;
  if (!payload.exp || payload.exp < (nowSec || Math.floor(Date.now() / 1000))) return null;
  return payload;
}

function checkVerificationCode(secret, payload, code) {
  const entered = String(code == null ? '' : code).replace(/\s+/g, '');
  if (!/^\d{6}$/.test(entered) || !payload || !payload.codeHash) return false;
  const a = Buffer.from(hashCode(secret, payload.id, payload.role, entered));
  const b = Buffer.from(String(payload.codeHash));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function sbFetch(ctx, path, opts) {
  const o = opts || {};
  const res = await fetch(ctx.url + '/rest/v1/' + path, {
    method: o.method || 'GET',
    headers: serviceHeaders(ctx.key, o.prefer ? { Prefer: o.prefer } : {}),
    body: o.body !== undefined ? JSON.stringify(o.body) : undefined
  });
  let data = null;
  const text = await res.text();
  try { data = text ? JSON.parse(text) : null; } catch (_) { data = text; }
  return { ok: res.ok, status: res.status, data };
}

// Location Payment Mode: 'both' | 'card_only' | 'cash_only'. Returns null when not provided/invalid.
function normalizePaymentMode(value) {
  const v = String(value == null ? '' : value).trim().toLowerCase();
  return ['both', 'card_only', 'cash_only'].includes(v) ? v : null;
}

function missingColumn(result) {
  if (result.ok || !result.data || typeof result.data !== 'object') return null;
  const msg = String(result.data.message || '');
  let m = msg.match(/Could not find the '([^']+)' column/);
  if (m) return m[1];
  m = msg.match(/column "?(?:[A-Za-z0-9_]+\.)?([A-Za-z0-9_]+)"? .*does not exist/);
  if (m) return m[1];
  return null;
}

// Insert/update while gracefully dropping optional columns that don't exist in the schema.
async function writeWithOptionalColumns(ctx, path, method, payload, requiredKeys) {
  const body = { ...payload };
  const dropped = [];
  for (let i = 0; i < 16; i++) {
    const res = await sbFetch(ctx, path, { method, body, prefer: 'return=representation' });
    if (res.ok) return { res, dropped, body };
    const col = missingColumn(res);
    if (col && col in body && !(requiredKeys || []).includes(col)) {
      delete body[col];
      dropped.push(col);
      continue;
    }
    return { res, dropped, body };
  }
  return { res: { ok: false, status: 500, data: { message: 'Too many schema retries' } }, dropped, body };
}

function ilikeExact(value) {
  return encodeURIComponent(String(value).replace(/([\\%_])/g, '\\$1'));
}

async function findByEmail(ctx, table, email) {
  const res = await sbFetch(ctx, table + '?email=ilike.' + ilikeExact(email) + '&select=id,email&limit=5');
  if (!res.ok) throw new Error('lookup failed ' + res.status);
  const rows = Array.isArray(res.data) ? res.data : [];
  return rows.find(r => String(r.email || '').trim().toLowerCase() === email) || null;
}

// ---------- Address validation ----------
const PO_BOX_RE = /\b(p\.?\s*o\.?\s*box|post\s+office\s+box|pmb|rural\s+route|r\.?\s*r\.?\s*\d|hc\s*\d*\s*box)\b/i;
const PO_BOX_MSG = 'A physical street address is required (PO Boxes cannot be used).';

function validateAddressStructure(addr) {
  const a = addr && typeof addr === 'object' ? addr : {};
  const street = clean(a.street, 200);
  const city = clean(a.city, 100);
  const state = (clean(a.state, 20) || 'MT').toUpperCase();
  const zip = clean(a.zip, 12);
  if (!street || !city || !zip) {
    return { ok: false, error: 'Please enter your street address, city, state, and ZIP code.' };
  }
  if (PO_BOX_RE.test(street)) return { ok: false, error: PO_BOX_MSG };
  if (!US_STATES.has(state)) return { ok: false, error: 'Please enter a valid 2-letter state (e.g. MT).' };
  if (!/^\d{5}(-\d{4})?$/.test(zip)) return { ok: false, error: 'Please enter a valid 5-digit ZIP code.' };
  if (!/^\d+[A-Za-z]?\s+\S+/.test(street) || !/[A-Za-z]/.test(street)) {
    return { ok: false, error: 'Please enter a street address with a street number and street name (e.g. 123 Main St).' };
  }
  return { ok: true, address: { street, city, state, zip } };
}

function formatAddress(a) {
  return a.street + ', ' + a.city + ', ' + a.state + ' ' + a.zip;
}

async function censusLookup(a, timeoutMs) {
  const qs = new URLSearchParams({
    street: a.street, city: a.city, state: a.state, zip: a.zip.slice(0, 5),
    benchmark: 'Public_AR_Current', format: 'json'
  });
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs || 4000) : null;
  try {
    const res = await withTimeout(fetch(CENSUS_URL + '?' + qs.toString(), controller ? { signal: controller.signal } : {}), (timeoutMs || 4000) + 250);
    if (!res.ok) return { status: 'error' };
    const data = await res.json();
    const matches = data && data.result && Array.isArray(data.result.addressMatches) ? data.result.addressMatches : null;
    if (!matches) return { status: 'error' };
    if (!matches.length) return { status: 'unmatched' };
    return { status: 'matched', matchedAddress: String(matches[0].matchedAddress || '').trim() };
  } catch (_) {
    return { status: 'error' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// Returns { ok, address, matchedAddress, formatted, verified, source } or { ok:false, error, code }
async function validatePhysicalAddress(addr, ruralConfirmed) {
  const s = validateAddressStructure(addr);
  if (!s.ok) return { ok: false, error: s.error, code: PO_BOX_RE.test(clean((addr || {}).street, 200)) ? 'po_box' : 'invalid_address' };
  const a = s.address;
  const lookup = await censusLookup(a, 4000);
  if (lookup.status === 'matched') {
    const matched = lookup.matchedAddress || formatAddress(a);
    return { ok: true, address: a, matchedAddress: matched, formatted: matched, verified: true, source: 'census' };
  }
  if (lookup.status === 'unmatched') {
    if (ruralConfirmed === true) {
      return { ok: true, address: a, matchedAddress: null, formatted: formatAddress(a), verified: false, source: 'rural-confirmed' };
    }
    return {
      ok: false,
      code: 'address_unmatched',
      allowRuralConfirm: true,
      error: "We couldn't verify this address. Please check your street number, street name, city, and ZIP. If this is a rural Montana address that may not be listed, check \"Confirm this is a valid rural physical address\"."
    };
  }
  // Geocoder unavailable: strict structured validation already passed.
  return { ok: true, address: a, matchedAddress: null, formatted: formatAddress(a), verified: false, source: 'structured-fallback' };
}

// ---------- Emails ----------
function emailShell(title, greetingName, intro, code, steps, footerNote) {
  const stepHtml = steps.map((s, i) =>
    '<tr><td style="vertical-align:top;padding:10px 12px 10px 0;width:34px">' +
    '<div style="width:30px;height:30px;border-radius:50%;background:#1B4D3E;color:#fff;font-weight:700;text-align:center;line-height:30px">' + (i + 1) + '</div></td>' +
    '<td style="vertical-align:top;padding:10px 0;border-bottom:1px solid #eee">' +
    '<div style="font-weight:700;color:#1B4D3E;margin-bottom:4px">' + s.title + '</div>' +
    '<div style="color:#333;line-height:1.55">' + s.body + '</div></td></tr>'
  ).join('');
  const link = (href, label) => '<a href="' + href + '" style="color:#1B4D3E;font-weight:600">' + label + '</a>';
  const codeBlock = code
    ? '<div style="background:#F7F6F2;border:2px dashed #1B4D3E;border-radius:12px;text-align:center;padding:16px;margin:0 0 18px">' +
      '<div style="font-size:13px;color:#52606D;letter-spacing:.5px;font-weight:600">YOUR EMAIL VERIFICATION CODE</div>' +
      '<div style="font-size:36px;font-weight:800;letter-spacing:10px;color:#1B4D3E;margin:6px 0">' + escapeHtml(code) + '</div>' +
      '<div style="font-size:13px;color:#52606D">Enter this 6-digit code in Step 2 of Quick Launch to verify your email.</div></div>'
    : '';
  return '<div style="font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;background:#F7F6F2;padding:20px">' +
    '<div style="max-width:600px;margin:0 auto;background:#fff;border-radius:14px;overflow:hidden;border:1px solid #e6e2da">' +
    '<div style="background:#1B4D3E;color:#fff;padding:22px 24px">' +
    '<div style="font-size:13px;letter-spacing:1px;opacity:.85">FARM FRESH MONTANA</div>' +
    '<div style="font-size:22px;font-weight:700;margin-top:4px">' + title + '</div></div>' +
    '<div style="padding:24px">' +
    codeBlock +
    '<p style="font-size:16px;margin:0 0 10px">Hi ' + escapeHtml(greetingName) + ',</p>' +
    '<p style="color:#333;line-height:1.55;margin:0 0 14px">' + intro + '</p>' +
    '<table style="width:100%;border-collapse:collapse">' + stepHtml + '</table>' +
    '<div style="margin-top:20px;text-align:center">' +
    '<a href="' + SITE_URL + '/login.html" style="display:inline-block;background:#1B4D3E;color:#fff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:700">Log In to Farm Fresh Montana</a></div>' +
    '<p style="color:#555;font-size:14px;margin:20px 0 0;line-height:1.6">Helpful links: ' +
    link(SITE_URL + '/docs.html', 'Full User Guide') + ' &middot; ' +
    link(SITE_URL + '/join.html', 'Welcome Link (share by text)') + ' &middot; ' +
    link(SITE_URL + '/stripe-setup-guide.html', 'Stripe Setup Guide') + ' &middot; ' +
    link(SITE_URL + '/login.html', 'Login') + '</p>' +
    (footerNote ? '<p style="color:#777;font-size:13px;margin:14px 0 0">' + footerNote + '</p>' : '') +
    '</div>' +
    '<div style="background:#F7F6F2;color:#777;font-size:12px;text-align:center;padding:14px">Farm Fresh Montana &middot; farmfreshmt.com</div>' +
    '</div></div>';
}

function buildGuideEmail(role, name, contactName, code) {
  const greet = contactName || name;
  if (role === 'producer') {
    return {
      subject: (code ? 'Verification code ' + code + ' — ' : '') + 'Your Farm Fresh Montana Producer Setup User Guide',
      html: emailShell(
        'Producer Setup User Guide',
        greet,
        'Welcome to Farm Fresh Montana! Your producer account for <strong>' + escapeHtml(name) + '</strong> has been created and is pending admin approval. Here is your step-by-step guide to getting set up and selling.',
        code,
        [
          { title: 'Finish your profile &amp; add products', body: 'Open your <a href="' + SITE_URL + '/producer.html" style="color:#1B4D3E">Producer Dashboard</a> to complete your farm story, logo and photos, and add your products with prices, inventory and categories.' },
          { title: 'AI Product Listing Helper &amp; barcodes', body: 'On the <strong>Products</strong> tab, tap <strong>+ Add Product</strong>, choose or take a product photo, then tap <strong>&#10024; Auto-Fill from Photo</strong>. The helper fills in the product name and best matching category for you to review. If the product has a barcode, tap <strong>&#128247; Photo Barcode</strong> next to the Barcode box and photograph it. If it has none, tap <strong>Generate</strong> or leave Barcode blank, and a unique Farm Fresh Montana barcode (starting with FFM) is created when you save.' },
          { title: 'Back in Stock Shopper Alerts', body: 'When one of your products is sold out, shoppers can tap <strong>&#128276; Notify Me When Back in Stock</strong> on the Market page and leave an email or phone number. When you restock it on <strong>Add Production</strong> (or change Inventory from 0 to more than 0 in <strong>Edit Product</strong>) and save, waiting shoppers are automatically emailed and/or texted. If anyone was alerted, the confirmation says, for example, <em>Production saved &mdash; notified 2 waiting shoppers!</em>' },
          { title: 'Weekly / Bi-Weekly Recurring Pre-Orders', body: 'Customers can choose <strong>Order Frequency</strong> on a Pre-Delivery order: <strong>One-time order</strong> (default), <strong>Repeat every week</strong>, or <strong>Repeat every 2 weeks</strong>. Recurring orders show a <strong>&#128257; Weekly</strong> or <strong>&#128257; Every 2 Weeks</strong> badge in <strong>Pre-Delivery Orders</strong> on your Producer Dashboard. Confirm and send the confirm &amp; pay link as usual. When you tap <strong>Picked Up</strong> on an active recurring order, the next cycle is queued automatically as a new <strong>Pending Review</strong> order (7 days later for weekly, 14 days later for every 2 weeks) with the same customer, location, items, and total. Review it, then tap <strong>Confirm</strong> to send the customer their confirm &amp; pay link. Cards are never charged automatically for a future cycle. Use <strong>Stop Repeating</strong> to pause a standing order and <strong>Resume Repeating</strong> to restart it.' },
          { title: 'Connect your Stripe payout account', body: 'Follow the <a href="' + SITE_URL + '/stripe-setup-guide.html" style="color:#1B4D3E">Stripe Setup Guide</a> and enter your Stripe Account ID in Producer Dashboard &rarr; Settings so card sales pay out to you automatically.' },
          { title: 'Montana Farmers Market &amp; Cottage Food compliance', body: 'Keep your producer type, license or cottage food registration up to date in Settings. Seller registration records required under <strong>MCA 50-50-121</strong> are logged automatically on each sale.' },
          { title: 'How payouts &amp; the 0.25% admin fee work', body: 'Cash sales have <strong>zero processing fee</strong> and are settled at cash pickup. Card sales are split and transferred to your Stripe account automatically. A 0.25% admin fee applies to each sale, shared proportionally between the producer and the location.' },
          { title: 'Marketing templates &amp; customer promotions', body: 'Use Marketing Templates and promotions in your dashboard to share seasonal graphics and announce products to your customers.' },
          { title: 'Social media links &amp; one-tap posting', body: 'Save your Facebook, Instagram, TikTok, X and Website links in the <strong>Social Media</strong> tab (or Settings) of your Producer Dashboard. Then use <strong>Post to Social Media</strong> to share your storefront link, Market Specials or marketing flyers in one tap with Share, Facebook, Instagram, X or Copy Post.' },
          { title: 'Share Farm Fresh Montana by text or social media', body: 'Invite customers, producers, and farmstead locations with one easy-to-text and easy-to-share welcome link: <a href="' + SITE_URL + '/join.html" style="color:#1B4D3E">' + SITE_URL + '/join.html</a>. It shows a Farm Fresh Montana preview card in texts and posts, and lets each visitor choose Shop Now (customers), Host a Location, Start Selling (producers), or Start Combined Setup.' },
          { title: 'Built-in verbal &quot;&#127908; Ask a Question&quot; helper', body: 'Tap the <strong>&#127908; Ask a Question</strong> button on your setup, dashboard, and guide pages (such as Quick Launch, your dashboard, and the User Guide) and ask out loud how to load products, add inventory, build market specials, or set up preorders. The answer is shown on screen and read aloud, and you can type your question instead if you prefer. The helper is kept off checkout screens so the checkout buttons stay clear. To close it, tap the <strong>&times;</strong> button at the top of the helper window, tap <strong>&#10005; Close Helper</strong> at the bottom, or tap outside the window.' },
          { title: 'Add your legal registration documents &amp; get Admin approval', body: '<strong>Do you have your legal registration documents?</strong> You will not be able to go live until your legal registration documents are added to your setup and approved by Admin. Upload them in your dashboard (for example Montana Cottage Food Registration, Retail Food License, Farmers Market Registration, or Business/Tax ID). Our team then reviews your setup and emails you when your account is approved and live.' }
        ],
        'Questions? Just reply to this email and the Farm Fresh Montana team will help.'
      )
    };
  }
  if (role === 'both') {
    return {
      subject: (code ? 'Verification code ' + code + ' — ' : '') + 'Your Farm Fresh Montana Producer & Location Setup User Guide',
      html: emailShell(
        'Producer &amp; Location Setup User Guide',
        greet,
        'Welcome to Farm Fresh Montana! Your combined producer and market location accounts for <strong>' + escapeHtml(name) + '</strong> have been created and linked together at a 0% location fee. Use the same email and password to log in as either Producer or Location. Here is your step-by-step guide.',
        code,
        [
          { title: 'Producer: finish your profile &amp; add products', body: 'Open your <a href="' + SITE_URL + '/producer.html" style="color:#1B4D3E">Producer Dashboard</a> to complete your farm story, logo and photos, and add products with prices, inventory and categories.' },
          { title: 'AI Product Listing Helper &amp; barcodes', body: 'On the <strong>Products</strong> tab, tap <strong>+ Add Product</strong>, choose or take a product photo, then tap <strong>&#10024; Auto-Fill from Photo</strong>. The helper fills in the product name and best matching category for you to review. If the product has a barcode, tap <strong>&#128247; Photo Barcode</strong> next to the Barcode box and photograph it. If it has none, tap <strong>Generate</strong> or leave Barcode blank, and a unique Farm Fresh Montana barcode (starting with FFM) is created when you save.' },
          { title: 'Back in Stock Shopper Alerts', body: 'When one of your products is sold out, shoppers can tap <strong>&#128276; Notify Me When Back in Stock</strong> on the Market page and leave an email or phone number. When you restock it on <strong>Add Production</strong> (or change Inventory from 0 to more than 0 in <strong>Edit Product</strong>) and save, waiting shoppers are automatically emailed and/or texted. If anyone was alerted, the confirmation says, for example, <em>Production saved &mdash; notified 2 waiting shoppers!</em>' },
          { title: 'Weekly / Bi-Weekly Recurring Pre-Orders', body: 'Customers can choose <strong>Order Frequency</strong> on a Pre-Delivery order: <strong>One-time order</strong> (default), <strong>Repeat every week</strong>, or <strong>Repeat every 2 weeks</strong>. Recurring orders show a <strong>&#128257; Weekly</strong> or <strong>&#128257; Every 2 Weeks</strong> badge in <strong>Pre-Delivery Orders</strong> on your Producer Dashboard. Confirm and send the confirm &amp; pay link as usual. When you tap <strong>Picked Up</strong> on an active recurring order, the next cycle is queued automatically as a new <strong>Pending Review</strong> order (7 days later for weekly, 14 days later for every 2 weeks) with the same customer, location, items, and total. Review it, then tap <strong>Confirm</strong> to send the customer their confirm &amp; pay link. Cards are never charged automatically for a future cycle. Use <strong>Stop Repeating</strong> to pause a standing order and <strong>Resume Repeating</strong> to restart it.' },
          { title: 'Location: market details, hours &amp; checkout', body: 'Open <a href="' + SITE_URL + '/location-admin.html" style="color:#1B4D3E">Location Admin</a> to finish your market profile and hours, approve other producers who ask to join, and run <a href="' + SITE_URL + '/location-checkout.html" style="color:#1B4D3E">Location Checkout</a> for cash and card sales.' },
          { title: 'Checkout digital receipts &amp; customer opt-in', body: 'When a walk-in sale finishes, the <strong>Sale Complete</strong> screen shows the total paid and any change due, plus an optional <strong>Send a digital receipt</strong> box. Enter the customer\'s <strong>phone number</strong>, <strong>email</strong>, or both, and optionally their first name, then tap <strong>Send Receipt</strong> to text and/or email their receipt. Customers can also check <strong>Notify me about farmstead specials &amp; pop-up events</strong> (unchecked by default, unsubscribe anytime) to join your customer list. Cash receipts never show a Service Fee, because cash sales have zero processing fee. Tap <strong>No Thanks &mdash; Next Customer</strong> to skip the receipt and start the next sale.' },
          { title: 'Rural internet &amp; connectivity', body: 'Location Checkout, card payments, and live inventory work online. If your farmstead location has poor or spotty cell coverage, we recommend reliable internet such as <strong>Starlink</strong> so walk-in checkout and stock counts stay smooth on market day.' },
          { title: 'Connect Stripe payouts', body: 'Follow the <a href="' + SITE_URL + '/stripe-setup-guide.html" style="color:#1B4D3E">Stripe Setup Guide</a> and add your Stripe Account ID in both dashboards so card sales pay out automatically. Cash sales have zero processing fee. A 0.25% admin fee applies to each sale.' },
          { title: 'Montana compliance', body: 'Keep your producer type, license or cottage food registration up to date. Seller registration records required under <strong>MCA 50-50-121</strong> are logged automatically on each sale.' },
          { title: 'AI Event Graphic Builder: Illustrated Flyer &amp; Scenic Photo', body: 'On <a href="' + SITE_URL + '/location-promotions.html" style="color:#1B4D3E">Location Promotions</a>, scroll to the <strong>AI Event Graphic Builder</strong>. <strong>1.</strong> Choose <strong>Illustrated Flyer</strong> (boutique invitation style with your arched location name, a centered illustration, and a day / date / time bar) or <strong>Scenic Photo</strong> (full-bleed Montana photo). <strong>2.</strong> Enter the Event Title, Date, Time, Location Name, Address, and optional Featured Highlights. The Day of Week fills in from the date and can be edited. <strong>3.</strong> Describe the illustration or theme in a short phrase, such as <em>festive hot cocoa mugs with whipped cream and gingerbread</em>. <strong>4.</strong> Choose <strong>Flyer (4:5 Feed)</strong>, <strong>Square (1:1 Feed)</strong>, or <strong>Story (9:16)</strong>. For an Illustrated Flyer, pick a background palette: Warm Sage, Soft Cream, Warm Linen, Harvest Blush, or Soft Sky. <strong>5.</strong> Tap <strong>Generate Event Graphic</strong>. Edit any detail and the preview updates instantly, or tap <strong>Regenerate Artwork</strong> for a new picture. <strong>6.</strong> Tap <strong>Download PNG</strong> or <strong>Share to Social Media</strong>.' },
          { title: 'Social media links &amp; one-tap posting', body: 'Save your Facebook, Instagram, TikTok, X and Website links in the <strong>Social Media</strong> tab of your Producer Dashboard and under <strong>Social Media</strong> in Location Admin. Then post your storefront, Market Specials, flyers, market hours or location promotions directly from the app with Share, Facebook, Instagram, X or Copy Post.' },
          { title: 'Share Farm Fresh Montana by text or social media', body: 'Invite customers, producers, and farmstead locations with one easy-to-text and easy-to-share welcome link: <a href="' + SITE_URL + '/join.html" style="color:#1B4D3E">' + SITE_URL + '/join.html</a>. It shows a Farm Fresh Montana preview card in texts and posts, and lets each visitor choose Shop Now (customers), Host a Location, Start Selling (producers), or Start Combined Setup.' },
          { title: 'Built-in verbal &quot;&#127908; Ask a Question&quot; helper', body: 'Tap the <strong>&#127908; Ask a Question</strong> button on your setup, dashboard, and guide pages (such as Quick Launch, your dashboard, and the User Guide) and ask out loud how to load products, add inventory, build market specials, or set up preorders. The answer is shown on screen and read aloud, and you can type your question instead if you prefer. The helper is kept off checkout screens so the checkout buttons stay clear. To close it, tap the <strong>&times;</strong> button at the top of the helper window, tap <strong>&#10005; Close Helper</strong> at the bottom, or tap outside the window.' },
          { title: 'Add your legal registration documents &amp; get Admin approval', body: '<strong>Do you have your legal registration documents?</strong> You will not be able to go live until your legal registration documents are added to your setup and approved by Admin. Upload them in your dashboard (for example Montana Cottage Food Registration, Retail Food License, Farmers Market Registration, or Business/Tax ID). Our team then reviews your setup and emails you when your account is approved and live.' }
        ],
        'Your account will go live once Admin approves your setup. Questions? Just reply to this email and the Farm Fresh Montana team will help.'
      )
    };
  }
  return {
    subject: (code ? 'Verification code ' + code + ' — ' : '') + 'Your Farm Fresh Montana Location Setup User Guide',
    html: emailShell(
      'Location Setup User Guide',
      greet,
      'Welcome to Farm Fresh Montana! Your market location account for <strong>' + escapeHtml(name) + '</strong> has been created and is pending admin approval. Here is your step-by-step guide to launching your market.',
      code,
      [
        { title: 'Complete market details, hours &amp; location fee %', body: 'Open <a href="' + SITE_URL + '/location-admin.html" style="color:#1B4D3E">Location Admin</a> to finish your market profile, schedule and hours, and set each producer\'s location fee %.' },
        { title: 'Approve &amp; link producers', body: 'Review producer requests to join your market and link approved producers so their products appear at your Location Checkout.' },
        { title: 'Run Location Checkout', body: 'Use <a href="' + SITE_URL + '/location-checkout.html" style="color:#1B4D3E">Location Checkout</a> on a tablet, desktop or phone to ring up cash and card sales.' },
        { title: 'Checkout digital receipts &amp; customer opt-in', body: 'When a walk-in sale finishes, the <strong>Sale Complete</strong> screen shows the total paid and any change due, plus an optional <strong>Send a digital receipt</strong> box. Enter the customer\'s <strong>phone number</strong>, <strong>email</strong>, or both, and optionally their first name, then tap <strong>Send Receipt</strong> to text and/or email their receipt. Customers can also check <strong>Notify me about farmstead specials &amp; pop-up events</strong> (unchecked by default, unsubscribe anytime) to join your customer list. Cash receipts never show a Service Fee, because cash sales have zero processing fee. Tap <strong>No Thanks &mdash; Next Customer</strong> to skip the receipt and start the next sale.' },
        { title: 'Rural internet &amp; connectivity', body: 'Location Checkout, card payments, and live inventory work online. If your farmstead location has poor or spotty cell coverage, we recommend reliable internet such as <strong>Starlink</strong> so walk-in checkout and stock counts stay smooth on market day.' },
        { title: 'Cash pickup tracking &amp; monthly admin fee billing', body: 'Producers verify cash pickups in the system. A 0.25% admin fee applies to each sale, shared proportionally between producers and the location; cash-sale admin fees are billed monthly by invoice for admin review.' },
        { title: 'Stripe setup', body: 'Follow the <a href="' + SITE_URL + '/stripe-setup-guide.html" style="color:#1B4D3E">Stripe Setup Guide</a> so your location fee from card sales is paid to your Stripe account.' },
        { title: 'AI Event Graphic Builder: Illustrated Flyer &amp; Scenic Photo', body: 'On <a href="' + SITE_URL + '/location-promotions.html" style="color:#1B4D3E">Location Promotions</a>, scroll to the <strong>AI Event Graphic Builder</strong>. <strong>1.</strong> Choose <strong>Illustrated Flyer</strong> (boutique invitation style with your arched location name, a centered illustration, and a day / date / time bar) or <strong>Scenic Photo</strong> (full-bleed Montana photo). <strong>2.</strong> Enter the Event Title, Date, Time, Location Name, Address, and optional Featured Highlights. The Day of Week fills in from the date and can be edited. <strong>3.</strong> Describe the illustration or theme in a short phrase, such as <em>festive hot cocoa mugs with whipped cream and gingerbread</em>. <strong>4.</strong> Choose <strong>Flyer (4:5 Feed)</strong>, <strong>Square (1:1 Feed)</strong>, or <strong>Story (9:16)</strong>. For an Illustrated Flyer, pick a background palette: Warm Sage, Soft Cream, Warm Linen, Harvest Blush, or Soft Sky. <strong>5.</strong> Tap <strong>Generate Event Graphic</strong>. Edit any detail and the preview updates instantly, or tap <strong>Regenerate Artwork</strong> for a new picture. <strong>6.</strong> Tap <strong>Download PNG</strong> or <strong>Share to Social Media</strong>.' },
        { title: 'Social media links &amp; one-tap posting', body: 'Save your Facebook, Instagram, TikTok, X and Website links under <strong>Social Media</strong> in Location Admin. Then post your market hours or a location promotion directly from the app with Share, Facebook, Instagram, X or Copy Post; each promotion on Location Promotions has a <strong>Post to Social Media</strong> button.' },
        { title: 'Share Farm Fresh Montana by text or social media', body: 'Invite customers, producers, and farmstead locations with one easy-to-text and easy-to-share welcome link: <a href="' + SITE_URL + '/join.html" style="color:#1B4D3E">' + SITE_URL + '/join.html</a>. It shows a Farm Fresh Montana preview card in texts and posts, and lets each visitor choose Shop Now (customers), Host a Location, Start Selling (producers), or Start Combined Setup.' },
          { title: 'Built-in verbal &quot;&#127908; Ask a Question&quot; helper', body: 'Tap the <strong>&#127908; Ask a Question</strong> button on your setup, dashboard, and guide pages (such as Quick Launch, your dashboard, and the User Guide) and ask out loud how to load products, add inventory, build market specials, or set up preorders. The answer is shown on screen and read aloud, and you can type your question instead if you prefer. The helper is kept off checkout screens so the checkout buttons stay clear. To close it, tap the <strong>&times;</strong> button at the top of the helper window, tap <strong>&#10005; Close Helper</strong> at the bottom, or tap outside the window.' },
        { title: 'Add your legal registration documents &amp; get Admin approval', body: '<strong>Do you have your legal registration documents?</strong> You will not be able to go live until your legal registration documents are added to your setup and approved by Admin. Upload them in your dashboard (for example Montana Cottage Food Registration, Retail Food License, Farmers Market Registration, or Business/Tax ID). Our team then reviews your setup and emails you when your account is approved and live.' }
      ],
      'Questions? Just reply to this email and the Farm Fresh Montana team will help.'
    )
  };
}

async function sendGuideEmail(role, to, name, contactName, code) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return { sent: false, error: 'RESEND_API_KEY not configured' };
  const mail = buildGuideEmail(role, name, contactName, code);
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: EMAIL_FROM, to: [to], subject: mail.subject, html: mail.html })
    });
    if (!res.ok) {
      let detail = '';
      try { const d = await res.json(); detail = (d && (d.message || d.error)) || ''; } catch (_) {}
      return { sent: false, error: 'Email provider returned HTTP ' + res.status + (detail ? ': ' + String(detail).slice(0, 160) : '') };
    }
    return { sent: true, error: null };
  } catch (e) {
    return { sent: false, error: 'Email provider unavailable' };
  }
}

// ---------- Actions ----------
async function listLocations(ctx) {
  let res = await sbFetch(ctx, 'locations?select=id,name,address&active=not.is.false&order=name');
  if (!res.ok && missingColumn(res) === 'active') res = await sbFetch(ctx, 'locations?select=id,name,address&order=name');
  if (!res.ok) return jsonResponse(502, { ok: false, error: 'Could not load locations' });
  const rows = (Array.isArray(res.data) ? res.data : []).map(l => ({ id: l.id, name: l.name, address: l.address || '' }));
  return jsonResponse(200, { ok: true, locations: rows });
}

async function listCategories(ctx) {
  const res = await sbFetch(ctx, 'categories?select=id,name&order=name');
  const rows = res.ok && Array.isArray(res.data) ? res.data.map(c => c.name).filter(Boolean) : [];
  return jsonResponse(200, { ok: true, categories: rows });
}

const APPROVAL_SETUP_MSG = 'Quick Launch approval is not set up yet. Please contact Farm Fresh Montana.';

// Inserts a pending (active:false) row. If the "active" column is missing, the signup is
// rolled back instead of silently going live without admin approval.
async function insertPendingRow(ctx, table, row, required) {
  const ins = await writeWithOptionalColumns(ctx, table, 'POST', { ...row, active: false }, [...required, 'active']);
  if (ins.res.ok && Array.isArray(ins.res.data) && ins.res.data[0]) {
    if (ins.res.data[0].active === false) return { ok: true, row: ins.res.data[0] };
    // Column exists but default/trigger overrode it: force pending.
    const fix = await sbFetch(ctx, table + '?id=eq.' + ins.res.data[0].id, { method: 'PATCH', body: { active: false }, prefer: 'return=representation' });
    if (fix.ok) return { ok: true, row: ins.res.data[0] };
  }
  if (missingColumn(ins.res) === 'active') return { ok: false, approvalMissing: true };
  if (ins.res.status === 409) return { ok: false, duplicate: true };
  return { ok: false };
}

async function deleteRow(ctx, table, id) {
  try { await sbFetch(ctx, table + '?id=eq.' + id, { method: 'DELETE' }); } catch (_) {}
}

async function start(ctx, body) {
  const role = String(body.role || '').trim().toLowerCase();
  const name = clean(body.name, 150);
  const contactName = clean(body.contactName, 150);
  const email = clean(body.email, 254).toLowerCase();
  const phoneRaw = clean(body.phone, 40);
  let phone = '';
  if (phoneRaw) {
    phone = normalizePhone(phoneRaw);
    if (!phone) return jsonResponse(400, { ok: false, error: 'Please enter a valid 10-digit US phone number.' });
  }
  const password = String(body.password || '');

  if (!['producer', 'location', 'both'].includes(role)) return jsonResponse(400, { ok: false, error: 'Please choose Producer, Location, or Both.' });
  if (!name) return jsonResponse(400, { ok: false, error: 'Business or location name is required.' });
  if (!contactName) return jsonResponse(400, { ok: false, error: 'Contact name is required.' });
  if (!isValidEmailSyntax(email)) return jsonResponse(400, { ok: false, code: 'invalid_email', error: 'Please enter a valid email address.' });
  if (password.length < 7) return jsonResponse(400, { ok: false, error: 'Password must be at least 7 characters.' });
  if (password.length > 200) return jsonResponse(400, { ok: false, error: 'Password is too long.' });

  const domainCheck = await checkEmailDomain(email, 2000);
  if (!domainCheck.ok) {
    return jsonResponse(400, { ok: false, code: 'email_domain_invalid', error: "We couldn't find a mail server for that email domain. Please check your email address." });
  }

  const dupResponse = () => jsonResponse(409, {
    ok: false,
    code: 'email_exists',
    error: 'An account with this email already exists. Please log in at ' + SITE_URL + '/login.html instead.',
    loginUrl: SITE_URL + '/login.html'
  });

  const tables = role === 'both' ? ['vendors', 'locations'] : [role === 'producer' ? 'vendors' : 'locations'];
  for (const t of tables) {
    if (await findByEmail(ctx, t, email)) return dupResponse();
  }

  // verify_ffm_login compares password_hash directly to the entered password (same as existing accounts).
  let vendorId = null;
  let locationId = null;
  if (role === 'producer' || role === 'both') {
    const ins = await insertPendingRow(ctx, 'vendors', { name, email, phone: phone || null, password_hash: password, contact_name: contactName }, ['name', 'email', 'password_hash']);
    if (!ins.ok) {
      if (ins.approvalMissing) return jsonResponse(503, { ok: false, code: 'approval_not_configured', error: APPROVAL_SETUP_MSG });
      if (ins.duplicate) return dupResponse();
      return jsonResponse(500, { ok: false, error: 'Could not create your account. Please try again.' });
    }
    vendorId = ins.row.id;
  }
  if (role === 'location' || role === 'both') {
    const ins = await insertPendingRow(ctx, 'locations', { name, email, phone: phone || null, password_hash: password }, ['name', 'email', 'password_hash']);
    if (!ins.ok) {
      if (vendorId != null && role === 'both') await deleteRow(ctx, 'vendors', vendorId);
      if (ins.approvalMissing) return jsonResponse(503, { ok: false, code: 'approval_not_configured', error: APPROVAL_SETUP_MSG });
      if (ins.duplicate) return dupResponse();
      return jsonResponse(500, { ok: false, error: 'Could not create your account. Please try again.' });
    }
    locationId = ins.row.id;
  }

  let linked = false;
  if (role === 'both') {
    // Their own farm store: link producer to their own location at 0% location fee (editable in Location Admin).
    const link = await writeWithOptionalColumns(ctx, 'location_vendors', 'POST', {
      location_id: locationId, vendor_id: vendorId, fee_percent: 0, predelivery_fee_percent: 0
    }, ['location_id', 'vendor_id']);
    linked = !!(link.res.ok);
  }

  const code = generateCode();
  let setupToken, id;
  if (role === 'both') {
    id = vendorId;
    setupToken = signSetupToken(ctx.key, vendorId, 'both', hashCode(ctx.key, vendorId, 'both', code), null, { vendorId, locationId, email });
  } else {
    id = role === 'producer' ? vendorId : locationId;
    setupToken = signSetupToken(ctx.key, id, role, hashCode(ctx.key, id, role, code));
  }
  const mail = await sendGuideEmail(role, email, name, contactName, code);

  return jsonResponse(200, {
    ok: true,
    id,
    role,
    vendorId,
    locationId,
    linked,
    name,
    email,
    contactName,
    setupToken,
    emailVerificationRequired: true,
    pendingApproval: true,
    guideEmailSent: mail.sent,
    guideEmailError: mail.error
  });
}

function tokenFromBody(ctx, body) {
  const token = verifySetupToken(ctx.key, body.setupToken);
  if (!token) return { error: jsonResponse(401, { ok: false, error: 'Your setup session has expired or is invalid. Please log in to finish setup.' }) };
  const role = String(body.role || token.role).trim().toLowerCase();
  const id = body.id != null ? Number(body.id) : token.id;
  const idOk = token.role === 'both' ? (body.id == null || id === token.vendorId || id === token.locationId) : id === token.id;
  if (role !== token.role || !idOk) {
    return { error: jsonResponse(401, { ok: false, error: 'Setup session does not match this account.' }) };
  }
  return { token };
}

async function resendCode(ctx, body) {
  const t = tokenFromBody(ctx, body);
  if (t.error) return t.error;
  const tok = t.token;
  const role = tok.role;
  const id = role === 'both' ? tok.vendorId : tok.id;
  const table = role === 'location' ? 'locations' : 'vendors';
  const cols = role === 'location' ? 'id,name,email' : 'id,name,email,contact_name';
  let res = await sbFetch(ctx, table + '?id=eq.' + id + '&select=' + cols);
  if (!res.ok && role !== 'location') res = await sbFetch(ctx, table + '?id=eq.' + id + '&select=id,name,email');
  if (!res.ok || !Array.isArray(res.data) || !res.data[0] || !res.data[0].email) {
    return jsonResponse(404, { ok: false, error: 'Account not found.' });
  }
  const acct = res.data[0];
  const code = generateCode();
  const setupToken = role === 'both'
    ? signSetupToken(ctx.key, id, 'both', hashCode(ctx.key, id, 'both', code), null, { vendorId: tok.vendorId, locationId: tok.locationId, email: acct.email })
    : signSetupToken(ctx.key, id, role, hashCode(ctx.key, id, role, code));
  const mail = await sendGuideEmail(role, String(acct.email).trim().toLowerCase(), acct.name || '', acct.contact_name || clean(body.contactName, 150), code);
  return jsonResponse(200, {
    ok: true, id: tok.id, role,
    vendorId: role === 'both' ? tok.vendorId : (role === 'producer' ? id : null),
    locationId: role === 'both' ? tok.locationId : (role === 'location' ? id : null),
    email: acct.email, setupToken,
    guideEmailSent: mail.sent, guideEmailError: mail.error
  });
}

async function validateAddressAction(body) {
  const r = await validatePhysicalAddress(body.address || body, body.ruralConfirmed === true);
  if (!r.ok) return jsonResponse(400, r);
  return jsonResponse(200, r);
}

function buildSchedule(details) {
  const hours = details.hours && typeof details.hours === 'object' ? details.hours : null;
  const notes = clean(details.scheduleNotes || (typeof details.schedule === 'string' ? details.schedule : ''), 500);
  if (!hours && !notes) return null;
  const out = {};
  for (const d of DAYS) {
    const h = hours && hours[d] ? hours[d] : {};
    const open = clean(h.open, 5);
    const close = clean(h.close, 5);
    const valid = t => /^\d{2}:\d{2}$/.test(t);
    out[d] = { open: valid(open) ? open : null, close: valid(close) ? close : null };
  }
  if (notes) out.notes = notes;
  return out;
}

const REG_MARKER_RE = /\n?\[Quick Launch legal registration:[^\]]*\]/g;

function parseRegistration(d) {
  const raw = d.hasRegistrationDocs;
  let has = null;
  if (raw === true || raw === 'true' || raw === 'yes') has = true;
  else if (raw === false || raw === 'false' || raw === 'no') has = false;
  if (has === null) return { ok: false, error: 'Please answer "Do you have your legal registration documents?" (Yes or Not yet).' };
  return { ok: true, has, type: clean(d.registrationType, 80), number: clean(d.registrationNumber, 80) };
}

function registrationNote(reg) {
  if (!reg.has) return '[Quick Launch legal registration: Not yet - to be added before go-live]';
  const detail = [reg.type, reg.number ? '#' + reg.number : ''].filter(Boolean).join(' ');
  return '[Quick Launch legal registration: Yes' + (detail ? ' - ' + detail.replace(/[\[\]]/g, '') : ' - details to be added in dashboard') + ' - pending admin review]';
}

function mergeNote(existing, note) {
  const base = String(existing || '').replace(REG_MARKER_RE, '').trim();
  return base ? base + '\n' + note : note;
}

async function readField(ctx, table, id, field) {
  const res = await sbFetch(ctx, table + '?id=eq.' + id + '&select=' + field);
  if (res.ok && Array.isArray(res.data) && res.data[0]) return res.data[0][field] || '';
  return '';
}

async function saveVendorRegistration(ctx, vendorId, reg) {
  const patch = { compliance_notes: mergeNote(await readField(ctx, 'vendors', vendorId, 'compliance_notes'), registrationNote(reg)) };
  if (reg.has && reg.number) {
    if (/cottage/i.test(reg.type)) patch.cottage_food_registration = reg.number;
    else patch.license_number = reg.number;
  }
  return writeWithOptionalColumns(ctx, 'vendors?id=eq.' + vendorId, 'PATCH', patch, []);
}

async function saveLocationRegistration(ctx, locationId, reg) {
  const patch = { about_story: mergeNote(await readField(ctx, 'locations', locationId, 'about_story'), registrationNote(reg)) };
  return writeWithOptionalColumns(ctx, 'locations?id=eq.' + locationId, 'PATCH', patch, []);
}

async function saveDetails(ctx, body) {
  const t = tokenFromBody(ctx, body);
  if (t.error) return t.error;
  const token = t.token;
  const id = token.id;
  const role = token.role;

  if (!checkVerificationCode(ctx.key, token, body.verificationCode)) {
    return jsonResponse(400, { ok: false, code: 'invalid_verification_code', error: 'Invalid verification code — check your Setup User Guide email' });
  }

  const d = body.details && typeof body.details === 'object' ? body.details : {};
  const addrInput = d.address && typeof d.address === 'object'
    ? d.address
    : { street: d.street, city: d.city, state: d.state, zip: d.zip };
  const ruralConfirmed = d.ruralConfirmed === true || body.ruralConfirmed === true;
  const addr = await validatePhysicalAddress(addrInput, ruralConfirmed);
  if (!addr.ok) return jsonResponse(400, addr);

  const reg = parseRegistration({ ...d, hasRegistrationDocs: d.hasRegistrationDocs !== undefined ? d.hasRegistrationDocs : body.hasRegistrationDocs });
  if (!reg.ok) return jsonResponse(400, { ok: false, code: 'registration_answer_required', error: reg.error });

  const saved = { profile: false, pendingApproval: true, registration: { hasRegistrationDocs: reg.has, type: reg.type || null, number: reg.number || null }, emailVerified: true, address: addr.formatted, addressVerified: addr.verified, addressSource: addr.source, locationRequests: [], product: null, notes: [] };

  if (role === 'producer') {
    const patch = { address: addr.formatted };
    const bio = clean(d.bio, 3000);
    if (bio) patch.about_story = bio;
    if (d.allowPredelivery === true || d.allowPredelivery === false) patch.allow_predelivery = d.allowPredelivery;
    if (d.feePassPercent != null && [0, 50, 100].includes(Number(d.feePassPercent))) patch.fee_pass_percent = Number(d.feePassPercent);
    const ptype = clean(d.producerType, 40);
    if (['grower', 'cottage_food', 'mlfca_homemade', 'licensed', 'other'].includes(ptype)) patch.producer_type = ptype;
    if (d.complianceAcknowledged === true) {
      patch.informed_consumer_disclosure = true;
      patch.disclosure_date = new Date().toISOString().slice(0, 10);
    }
    const up = await writeWithOptionalColumns(ctx, 'vendors?id=eq.' + id, 'PATCH', patch, []);
    if (!up.res.ok) return jsonResponse(500, { ok: false, error: 'Could not save your profile details.' });
    const vreg = await saveVendorRegistration(ctx, id, reg);
    if (!vreg.res.ok) saved.notes.push('Could not record your registration status.');
    if (up.dropped.length) saved.notes.push('Skipped unavailable fields: ' + up.dropped.join(', '));
    saved.profile = true;

    // Market location: create a pending join request (the location approves and links it), matching the Producer Dashboard flow.
    const locIds = Array.isArray(d.locationIds) ? d.locationIds : (d.locationId ? [d.locationId] : []);
    for (const raw of locIds.slice(0, 10)) {
      const locId = Number(raw);
      if (!Number.isInteger(locId) || locId <= 0) continue;
      const loc = await sbFetch(ctx, 'locations?id=eq.' + locId + '&select=id,name');
      if (!loc.ok || !Array.isArray(loc.data) || !loc.data[0]) continue;
      const ex = await sbFetch(ctx, 'vendor_location_requests?vendor_id=eq.' + id + '&location_id=eq.' + locId + '&select=id,status');
      if (ex.ok && Array.isArray(ex.data) && ex.data.length) {
        saved.locationRequests.push({ locationId: locId, name: loc.data[0].name, status: ex.data[0].status || 'pending', existing: true });
        continue;
      }
      const rq = await writeWithOptionalColumns(ctx, 'vendor_location_requests', 'POST', {
        vendor_id: id, location_id: locId, status: 'pending', message: 'Requested during Quick Launch setup'
      }, ['vendor_id', 'location_id']);
      if (rq.res.ok) saved.locationRequests.push({ locationId: locId, name: loc.data[0].name, status: 'pending' });
      else saved.notes.push('Could not send join request to ' + loc.data[0].name);
    }

    const p = d.product && typeof d.product === 'object' ? d.product : null;
    const pname = p ? clean(p.name, 150) : '';
    if (pname) {
      const price = Math.round((Number(p.price) || 0) * 100) / 100;
      if (price <= 0 || price > 100000) return jsonResponse(400, { ok: false, error: 'Please enter a valid product price.' });
      const unit = clean(p.unit, 30).toLowerCase() || 'each';
      const product = {
        vendor_id: id,
        name: pname,
        price,
        category: clean(p.category, 60) || null,
        unit_type: unit,
        inventory: Math.max(0, parseInt(p.inventory, 10) || 0),
        min_stock: 5,
        taxable: true,
        active: true,
        barcode: 'FFM' + Date.now() + Math.floor(Math.random() * 1000)
      };
      const pi = await writeWithOptionalColumns(ctx, 'products', 'POST', product, ['vendor_id', 'name', 'price']);
      if (pi.res.ok && Array.isArray(pi.res.data) && pi.res.data[0]) {
        saved.product = { id: pi.res.data[0].id, name: pname, price, category: product.category, unit };
      } else {
        saved.notes.push('Could not add your first product; you can add it in your Producer Dashboard.');
      }
    }
    return jsonResponse(200, { ok: true, id, role, saved });
  }

  if (role === 'both') {
    const vendorId = token.vendorId;
    const locationId = token.locationId;
    const vpatch = { address: addr.formatted };
    const bio = clean(d.bio, 3000);
    if (bio) vpatch.about_story = bio;
    if (d.complianceAcknowledged === true) {
      vpatch.informed_consumer_disclosure = true;
      vpatch.disclosure_date = new Date().toISOString().slice(0, 10);
    }
    const vup = await writeWithOptionalColumns(ctx, 'vendors?id=eq.' + vendorId, 'PATCH', vpatch, []);
    if (!vup.res.ok) return jsonResponse(500, { ok: false, error: 'Could not save your producer details.' });
    const vreg = await saveVendorRegistration(ctx, vendorId, reg);

    const lpatch = { address: addr.formatted };
    const desc = clean(d.description, 3000);
    if (desc) lpatch.about_story = desc;
    const sched = buildSchedule(d);
    if (sched) {
      lpatch.schedule = JSON.stringify(sched);
      for (const day of DAYS) {
        lpatch[day.toLowerCase() + '_open'] = sched[day].open;
        lpatch[day.toLowerCase() + '_close'] = sched[day].close;
      }
    }
    if (/whitefish/i.test(addr.address.city + ' ' + addr.formatted)) lpatch.tax_rate = 0.06;
    const bothPm = normalizePaymentMode(d.paymentMode);
    if (bothPm) lpatch.payment_mode = bothPm;
    const lup = await writeWithOptionalColumns(ctx, 'locations?id=eq.' + locationId, 'PATCH', lpatch, []);
    if (!lup.res.ok) return jsonResponse(500, { ok: false, error: 'Could not save your location details.' });
    const lreg = await saveLocationRegistration(ctx, locationId, reg);
    if (!vreg.res.ok || !lreg.res.ok) saved.notes.push('Could not record your registration status.');
    const dropped = [...new Set([...vup.dropped, ...lup.dropped])];
    if (dropped.length) saved.notes.push('Skipped unavailable fields: ' + dropped.join(', '));
    if (bothPm && !lup.dropped.includes('payment_mode')) saved.paymentMode = bothPm;
    saved.profile = true;
    saved.vendorId = vendorId;
    saved.locationId = locationId;

    const p = d.product && typeof d.product === 'object' ? d.product : null;
    const pname = p ? clean(p.name, 150) : '';
    if (pname) {
      const price = Math.round((Number(p.price) || 0) * 100) / 100;
      if (price <= 0 || price > 100000) return jsonResponse(400, { ok: false, error: 'Please enter a valid product price.' });
      const unit = clean(p.unit, 30).toLowerCase() || 'each';
      const pi = await writeWithOptionalColumns(ctx, 'products', 'POST', {
        vendor_id: vendorId, name: pname, price, category: clean(p.category, 60) || null, unit_type: unit,
        inventory: Math.max(0, parseInt(p.inventory, 10) || 0), min_stock: 5, taxable: true, active: true,
        barcode: 'FFM' + Date.now() + Math.floor(Math.random() * 1000)
      }, ['vendor_id', 'name', 'price']);
      if (pi.res.ok && Array.isArray(pi.res.data) && pi.res.data[0]) saved.product = { id: pi.res.data[0].id, name: pname, price, category: clean(p.category, 60) || null, unit };
      else saved.notes.push('Could not add your first product; you can add it in your Producer Dashboard.');
    }
    return jsonResponse(200, { ok: true, id: vendorId, role, vendorId, locationId, saved });
  }

  // Location
  const patch = { address: addr.formatted };
  const desc = clean(d.description, 3000);
  if (desc) patch.about_story = desc;
  const sched = buildSchedule(d);
  if (sched) {
    patch.schedule = JSON.stringify(sched);
    for (const day of DAYS) {
      patch[day.toLowerCase() + '_open'] = sched[day].open;
      patch[day.toLowerCase() + '_close'] = sched[day].close;
    }
  }
  if (/whitefish/i.test(addr.address.city + ' ' + addr.formatted)) patch.tax_rate = 0.06;
  const locPm = normalizePaymentMode(d.paymentMode);
  if (locPm) patch.payment_mode = locPm;
  const up = await writeWithOptionalColumns(ctx, 'locations?id=eq.' + id, 'PATCH', patch, []);
  if (!up.res.ok) return jsonResponse(500, { ok: false, error: 'Could not save your location details.' });
  const lreg = await saveLocationRegistration(ctx, id, reg);
  if (!lreg.res.ok) saved.notes.push('Could not record your registration status.');
  if (up.dropped.length) saved.notes.push('Skipped unavailable fields: ' + up.dropped.join(', '));
  if (locPm && !up.dropped.includes('payment_mode')) saved.paymentMode = locPm;
  saved.profile = true;
  if (d.feePercent != null && d.feePercent !== '') {
    const fee = Number(d.feePercent);
    if (Number.isFinite(fee) && fee >= 0 && fee <= 100) {
      // locations has no default fee column; the fee % is set per producer in Location Admin.
      saved.defaultFeePercent = fee;
      saved.notes.push('Set this default location fee % for each producer in Location Admin → Producers.');
    }
  }
  return jsonResponse(200, { ok: true, id, role, saved });
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: CORS_HEADERS, body: '' };
  if (event.httpMethod !== 'POST') return jsonResponse(405, { ok: false, error: 'Method not allowed' });

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch (_) {
    return jsonResponse(400, { ok: false, error: 'Invalid JSON body' });
  }

  const serviceKey = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!serviceKey) return jsonResponse(503, { ok: false, error: 'Quick Launch is not configured yet. Please contact Farm Fresh Montana.' });
  const ctx = { url: (process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, ''), key: serviceKey };

  const action = String(body.action || '').trim().toLowerCase();
  try {
    if (action === 'list-locations') return await listLocations(ctx);
    if (action === 'list-categories') return await listCategories(ctx);
    if (action === 'start') return await start(ctx, body);
    if (action === 'resend-code') return await resendCode(ctx, body);
    if (action === 'validate-address') return await validateAddressAction(body);
    if (action === 'save-details') return await saveDetails(ctx, body);
    return jsonResponse(400, { ok: false, error: 'Unknown action' });
  } catch (err) {
    return jsonResponse(500, { ok: false, error: 'Quick Launch service error. Please try again.' });
  }
};

exports._test = { signSetupToken, verifySetupToken, serviceHeaders, buildGuideEmail, hashCode, checkEmailDomain, validateAddressStructure, isValidEmailSyntax };
