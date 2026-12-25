// Farm Fresh Montana — Customer signup.
// Public visitors create a customer account here, so every database write goes
// through this function with SUPABASE_SERVICE_KEY (RLS stays strict).
// Validation matches Quick Launch: email syntax + DNS MX, and a 10-digit US phone
// when a phone is given or text messages are requested.
// verify_ffm_login compares password_hash directly to the entered password
// (same as existing accounts and quick-launch.js), so password_hash stores the password.
const dns = require('dns').promises;

const DEFAULT_SUPABASE_URL = 'https://hypkxnzjljqlryxsixyp.supabase.co';
const EMAIL_FROM = 'Farm Fresh Montana <info@farmfreshmt.com>';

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

function clean(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max || 300);
}

function escapeHtml(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function asBool(v) {
  if (v === true || v === 1) return true;
  const s = String(v == null ? '' : v).trim().toLowerCase();
  return s === 'true' || s === 'yes' || s === '1';
}

// Strict-ish email syntax: one @, no spaces, valid local part chars, dotted domain with 2+ letter TLD.
const EMAIL_RE = /^[A-Za-z0-9!#$%&'*+/=?^_\`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_\`{|}~-]+)*@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}$/;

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

// Normalize a US phone to +1XXXXXXXXXX, or return '' if invalid.
// Same rule as send-receipt.js / stock-alerts.js, which is how walk-in customer phones are stored.
function normalizePhone(p) {
  let d = String(p || '').replace(/\D/g, '');
  if (d.length === 11 && d[0] === '1') d = d.slice(1);
  if (d.length !== 10) return '';
  if (d[0] === '0' || d[0] === '1') return '';
  return '+1' + d;
}

// Customer addresses are free text (often just "City, MT"), so this only tidies them:
// collapse repeated spaces and restore a missing comma/space between street and city.
function normalizeAddress(addr) {
  let s = clean(addr, 300).replace(/\s+/g, ' ').trim();
  if (!s) return '';
  s = s.replace(/\b(Rd|Road|St|Street|Ave|Avenue|Dr|Drive|Ln|Lane|Blvd|Boulevard|Ct|Court|Way|Hwy|Highway|Pl|Place|Trl|Trail|Cir|Circle|Pkwy|Parkway|Ter|Terrace|Loop|Pike)\.?(?=[A-Z][a-z])/g, '$1, ');
  s = s.replace(/(\d)(?=[A-Z][a-z]{2,})/g, '$1, ');
  s = s.replace(/\s*,\s*/g, ', ');
  return s.replace(/\s+/g, ' ').trim();
}

function validBirthday(value) {
  const s = String(value == null ? '' : value).trim();
  if (!s) return { ok: true, birthday: null };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return { ok: false };
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return { ok: false };
  if (y < 1900 || dt.getTime() > Date.now()) return { ok: false };
  return { ok: true, birthday: s };
}

function cleanInviteToken(v) {
  const s = String(v || '').trim();
  return /^[A-Za-z0-9_-]{6,128}$/.test(s) ? s : '';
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

function missingColumn(result) {
  if (result.ok || !result.data || typeof result.data !== 'object') return null;
  const msg = String(result.data.message || '');
  let m = msg.match(/Could not find the '([^']+)' column/);
  if (m) return m[1];
  m = msg.match(/column "?(?:[A-Za-z0-9_]+\.)?([A-Za-z0-9_]+)"? .*does not exist/);
  if (m) return m[1];
  return null;
}

// Insert while gracefully dropping optional columns that don't exist in the schema.
async function insertCustomer(ctx, payload) {
  const body = { ...payload };
  const required = ['name', 'email', 'password_hash'];
  for (let i = 0; i < 12; i++) {
    const res = await sbFetch(ctx, 'customers', { method: 'POST', body, prefer: 'return=representation' });
    if (res.ok) return res;
    const col = missingColumn(res);
    if (col && col in body && !required.includes(col)) {
      delete body[col];
      continue;
    }
    return res;
  }
  return { ok: false, status: 500, data: { message: 'Too many schema retries' } };
}

function ilikeExact(value) {
  return encodeURIComponent(String(value).replace(/([\\%_])/g, '\\$1'));
}

async function findCustomerByEmail(ctx, email) {
  const res = await sbFetch(ctx, 'customers?email=ilike.' + ilikeExact(email) + '&select=id,email&limit=5');
  if (!res.ok) throw new Error('lookup failed ' + res.status);
  const rows = Array.isArray(res.data) ? res.data : [];
  return rows.find(r => String(r.email || '').trim().toLowerCase() === email) || null;
}

// Accept a producer/location invite. Non-fatal: an invalid or already-used invite never blocks signup.
async function acceptInvite(ctx, token, customerId) {
  const cleanToken = cleanInviteToken(token);
  if (!cleanToken || !customerId) return false;
  try {
    const found = await sbFetch(ctx,
      'customer_connections?invite_token=eq.' + encodeURIComponent(cleanToken) + '&select=id,status,customer_id&limit=1'
    );
    const row = Array.isArray(found.data) ? found.data[0] : null;
    if (!found.ok || !row) return false;
    if (String(row.status || '').toLowerCase() === 'accepted' && row.customer_id) return false;
    const patched = await sbFetch(ctx,
      'customer_connections?id=eq.' + encodeURIComponent(row.id) + '&invite_token=eq.' + encodeURIComponent(cleanToken),
      {
        method: 'PATCH',
        prefer: 'return=minimal',
        body: {
          customer_id: customerId,
          status: 'accepted',
          responded_at: new Date().toISOString()
        }
      }
    );
    return !!patched.ok;
  } catch (_) {
    return false;
  }
}

async function sendWelcomeEmail(name, email) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return false;
  const displayName = escapeHtml(name || 'Friend');
  const welcomeHtml = '<div style="font-family:sans-serif;max-width:500px;margin:0 auto">'
    + '<h2 style="color:#1B4D3E">Welcome to Farm Fresh Montana!</h2>'
    + '<p>Hi ' + displayName + ',</p>'
    + '<p>Thank you for creating an account. You can now:</p>'
    + '<ul><li>Find local markets and producers</li><li>Place pre-delivery orders</li><li>Shop at market locations</li><li>Track your order history</li></ul>'
    + '<p><a href="https://farmfreshmt.com/market.html" style="display:inline-block;background:#1B4D3E;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">Browse Local Markets</a></p>'
    + '</div>';
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: EMAIL_FROM,
        to: [email],
        subject: 'Welcome to Farm Fresh Montana!',
        html: welcomeHtml
      })
    });
    return !!res.ok;
  } catch (_) {
    return false;
  }
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: CORS_HEADERS, body: '' };
  }
  if (event.httpMethod !== 'POST') {
    return jsonResponse(405, { ok: false, error: 'Method not allowed' });
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch (_) {
    return jsonResponse(400, { ok: false, error: 'Invalid JSON body' });
  }
  if (!body || typeof body !== 'object') body = {};

  const name = clean(body.name, 150).replace(/\s+/g, ' ');
  const email = clean(body.email, 254).toLowerCase();
  const password = String(body.password == null ? '' : body.password);
  const phoneRaw = clean(body.phone, 40);
  const smsOrders = asBool(body.sms_orders);
  const smsOffers = asBool(body.sms_offers);
  const wantsSms = smsOrders || smsOffers;

  if (name.length < 2) {
    return jsonResponse(400, { ok: false, error: 'Please enter your name (at least 2 characters).' });
  }
  if (!isValidEmailSyntax(email)) {
    return jsonResponse(400, { ok: false, code: 'invalid_email', error: 'Please enter a valid email address.' });
  }
  if (password.length < 7) {
    return jsonResponse(400, { ok: false, error: 'Password must be at least 7 characters.' });
  }
  if (password.length > 200) {
    return jsonResponse(400, { ok: false, error: 'Password is too long.' });
  }

  let phone = '';
  if (phoneRaw) {
    phone = normalizePhone(phoneRaw);
    if (!phone) {
      return jsonResponse(400, {
        ok: false,
        error: wantsSms
          ? 'Please enter a valid 10-digit phone number to receive text messages'
          : 'Please enter a valid 10-digit US phone number.'
      });
    }
  } else if (wantsSms) {
    return jsonResponse(400, { ok: false, error: 'Please enter a valid 10-digit phone number to receive text messages' });
  }

  const address = normalizeAddress(body.address);
  const bday = validBirthday(body.birthday);
  if (!bday.ok) {
    return jsonResponse(400, { ok: false, error: 'Please enter a valid birthday.' });
  }

  const domainCheck = await checkEmailDomain(email, 2000);
  if (!domainCheck.ok) {
    return jsonResponse(400, {
      ok: false,
      code: 'email_domain_invalid',
      error: "We couldn't find a mail server for that email domain. Please check your email address."
    });
  }

  const serviceKey = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!serviceKey) {
    return jsonResponse(500, { ok: false, error: 'Signup is temporarily unavailable. Please try again.' });
  }
  const ctx = {
    url: (process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, ''),
    key: serviceKey
  };

  try {
    const existing = await findCustomerByEmail(ctx, email);
    if (existing) {
      return jsonResponse(409, { ok: false, error: 'An account with this email already exists. Please log in instead.' });
    }

    const row = {
      name,
      email,
      // verify_ffm_login compares password_hash directly to the entered password.
      password_hash: password,
      sms_orders: smsOrders,
      sms_offers: smsOffers
    };
    if (phone) row.phone = phone;
    if (address) row.address = address;
    if (bday.birthday) row.birthday = bday.birthday;

    const ins = await insertCustomer(ctx, row);
    const created = ins.ok && Array.isArray(ins.data) ? ins.data[0] : null;
    if (!created || !created.id) {
      if (ins.status === 409) {
        return jsonResponse(409, { ok: false, error: 'An account with this email already exists. Please log in instead.' });
      }
      return jsonResponse(500, { ok: false, error: 'Could not create your account. Please try again.' });
    }

    if (body.invite_token) {
      await acceptInvite(ctx, body.invite_token, created.id);
    }

    const emailSent = await sendWelcomeEmail(created.name || name, email);

    return jsonResponse(200, {
      ok: true,
      customer: { id: created.id, name: created.name || name, email: created.email || email },
      emailSent
    });
  } catch (_) {
    return jsonResponse(500, { ok: false, error: 'Could not create your account. Please try again.' });
  }
};

exports._test = { isValidEmailSyntax, normalizePhone, normalizeAddress, validBirthday, asBool };
