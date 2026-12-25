// Farm Fresh Montana — Password reset (stateless, no new tables or SQL).
// action 'request': { email, role? } looks up the account with SUPABASE_SERVICE_KEY and,
//   if found, emails a 1-hour HMAC-signed reset link through Resend. Always answers with
//   the same generic message so emails cannot be enumerated.
// action 'confirm': { token, password } verifies the HMAC signature, expiry, and that the
//   account's current password_hash still matches the fingerprint signed into the token
//   (so a link stops working the moment the password changes — single use), then stores
//   the new password.
// verify_ffm_login compares password_hash directly to the entered password, so
// password_hash stores the password itself (same as customer-signup.js / quick-launch.js).
const crypto = require('crypto');

const DEFAULT_SUPABASE_URL = 'https://hypkxnzjljqlryxsixyp.supabase.co';
const EMAIL_FROM = 'Farm Fresh Montana <info@farmfreshmt.com>';
const SITE = 'https://farmfreshmt.com';
const TOKEN_TTL_SECONDS = 60 * 60;
const MIN_PASSWORD = 7;
const MAX_PASSWORD = 200;

const ROLE_TABLES = {
  customer: { table: 'customers', key: 'id', label: 'Customer' },
  producer: { table: 'vendors', key: 'id', label: 'Producer' },
  location: { table: 'locations', key: 'id', label: 'Location Admin' },
  admin: { table: 'settings', key: 'key', label: 'System Admin' }
};
const ROLE_ALIASES = {
  customer: 'customer', customers: 'customer',
  producer: 'producer', vendor: 'producer',
  location: 'location', 'location admin': 'location', location_admin: 'location',
  admin: 'admin', 'system admin': 'admin', system_admin: 'admin'
};

const GENERIC_MESSAGE = 'If an account matches that email, a password reset link has been sent.';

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

// Supabase "sb_secret_..." keys must be sent only as "apikey" (same rule as auth-login.js).
function serviceHeaders(serviceKey, extra) {
  const headers = { apikey: serviceKey, 'Content-Type': 'application/json', ...(extra || {}) };
  if (!String(serviceKey).startsWith('sb_secret_')) {
    headers.Authorization = 'Bearer ' + serviceKey;
  }
  return headers;
}

const EMAIL_RE = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}$/;

function normalizeEmail(v) {
  return String(v == null ? '' : v).trim().toLowerCase();
}

function isValidEmailSyntax(email) {
  return typeof email === 'string' && email.length >= 6 && email.length <= 254 && !email.includes('..') && EMAIL_RE.test(email);
}

function normalizeRole(v) {
  const s = String(v == null ? '' : v).trim().toLowerCase();
  if (!s || s === 'any') return '';
  return ROLE_ALIASES[s] || null;
}

function escapeHtml(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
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

function ilikeExact(value) {
  return encodeURIComponent(String(value).replace(/([\\%_])/g, '\\$1'));
}

// Returns matching account rows for one role: [{ role, id, email, password_hash }]
async function findAccounts(ctx, role, email) {
  const cfg = ROLE_TABLES[role];
  const res = await sbFetch(ctx,
    cfg.table + '?email=ilike.' + ilikeExact(email) + '&select=' + cfg.key + ',email,password_hash&limit=10');
  if (!res.ok) throw new Error('lookup failed for ' + role + ' (' + res.status + ')');
  const rows = Array.isArray(res.data) ? res.data : [];
  return rows
    .filter(r => normalizeEmail(r.email) === email && r[cfg.key] != null)
    .map(r => ({ role, id: String(r[cfg.key]), email: normalizeEmail(r.email), password_hash: r.password_hash }));
}

async function fetchAccount(ctx, role, id) {
  const cfg = ROLE_TABLES[role];
  const res = await sbFetch(ctx,
    cfg.table + '?' + cfg.key + '=eq.' + encodeURIComponent(id) + '&select=' + cfg.key + ',email,password_hash&limit=1');
  if (!res.ok) throw new Error('lookup failed (' + res.status + ')');
  const row = Array.isArray(res.data) ? res.data[0] : null;
  if (!row) return null;
  return { role, id: String(row[cfg.key]), email: normalizeEmail(row.email), password_hash: row.password_hash };
}

function fingerprint(secret, passwordHash) {
  return crypto.createHmac('sha256', secret)
    .update('ffm-pwreset-fp-v1:' + (passwordHash == null ? '\u0000null' : String(passwordHash)))
    .digest('base64url')
    .slice(0, 22);
}

function b64urlJson(obj) {
  return Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
}

function signToken(secret, payload) {
  const body = b64urlJson(payload);
  const sig = crypto.createHmac('sha256', secret).update('ffm-pwreset-v1.' + body).digest('base64url');
  return body + '.' + sig;
}

function verifyToken(secret, token) {
  const t = String(token || '');
  if (t.length < 20 || t.length > 2000) return null;
  const parts = t.split('.');
  if (parts.length !== 2 || !/^[A-Za-z0-9_-]+$/.test(parts[0]) || !/^[A-Za-z0-9_-]+$/.test(parts[1])) return null;
  const expected = crypto.createHmac('sha256', secret).update('ffm-pwreset-v1.' + parts[0]).digest();
  let given;
  try { given = Buffer.from(parts[1], 'base64url'); } catch (_) { return null; }
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
  let payload;
  try { payload = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')); } catch (_) { return null; }
  if (!payload || typeof payload !== 'object') return null;
  if (!ROLE_TABLES[payload.r] || typeof payload.i !== 'string' || typeof payload.e !== 'string' || typeof payload.f !== 'string') return null;
  if (!Number.isFinite(payload.x)) return null;
  return payload;
}

async function sendResetEmail(email, links) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return false;
  const items = links.map(l =>
    '<p style="margin:14px 0"><a href="' + escapeHtml(l.url) + '" style="display:inline-block;background:#1B4D3E;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">Reset ' + escapeHtml(l.label) + ' Password</a></p>'
  ).join('');
  const html = '<div style="font-family:sans-serif;max-width:500px;margin:0 auto">'
    + '<h2 style="color:#1B4D3E">Reset your Farm Fresh Montana password</h2>'
    + '<p>We received a request to reset the password for this email address. Tap the button below to choose a new password.</p>'
    + items
    + '<p style="color:#555;font-size:0.9rem">This link expires in 1 hour and can only be used once. If you did not ask for a password reset, you can ignore this email and your password will stay the same.</p>'
    + '</div>';
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: EMAIL_FROM, to: [email], subject: 'Reset your Farm Fresh Montana password', html })
    });
    return !!res.ok;
  } catch (_) {
    return false;
  }
}

async function handleRequest(ctx, body) {
  const email = normalizeEmail(body.email);
  if (!isValidEmailSyntax(email)) {
    return jsonResponse(400, { ok: false, error: 'Please enter a valid email address.' });
  }
  const role = normalizeRole(body.role);
  if (role === null) {
    return jsonResponse(400, { ok: false, error: 'Please choose a valid account type.' });
  }
  const roles = role ? [role] : ['customer', 'producer', 'location'];
  const accounts = [];
  for (const r of roles) {
    try {
      const found = await findAccounts(ctx, r, email);
      accounts.push(...found);
    } catch (e) {
      console.error('password-reset lookup error:', e && e.message);
    }
  }
  if (accounts.length) {
    const exp = Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS;
    const links = accounts.map(a => {
      const token = signToken(ctx.key, { r: a.role, i: a.id, e: a.email, x: exp, f: fingerprint(ctx.key, a.password_hash) });
      return { label: ROLE_TABLES[a.role].label, url: SITE + '/reset.html?token=' + encodeURIComponent(token) };
    });
    const sent = await sendResetEmail(email, links);
    if (!sent) console.error('password-reset email was not sent');
  }
  return jsonResponse(200, { ok: true, message: GENERIC_MESSAGE });
}

const BAD_TOKEN = 'This reset link is invalid or has expired. Please request a new one.';

async function handleConfirm(ctx, body) {
  const password = String(body.password == null ? '' : body.password);
  if (password.length < MIN_PASSWORD) {
    return jsonResponse(400, { ok: false, error: 'Password must be at least ' + MIN_PASSWORD + ' characters.' });
  }
  if (password.length > MAX_PASSWORD) {
    return jsonResponse(400, { ok: false, error: 'Password is too long.' });
  }
  const payload = verifyToken(ctx.key, body.token);
  if (!payload) return jsonResponse(400, { ok: false, error: BAD_TOKEN });
  if (payload.x <= Math.floor(Date.now() / 1000)) return jsonResponse(400, { ok: false, error: BAD_TOKEN });

  let account;
  try {
    account = await fetchAccount(ctx, payload.r, payload.i);
  } catch (e) {
    console.error('password-reset confirm lookup error:', e && e.message);
    return jsonResponse(500, { ok: false, error: 'Could not reset your password right now. Please try again.' });
  }
  if (!account || account.email !== payload.e) return jsonResponse(400, { ok: false, error: BAD_TOKEN });
  const current = fingerprint(ctx.key, account.password_hash);
  const a = Buffer.from(current);
  const b = Buffer.from(payload.f);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return jsonResponse(400, { ok: false, error: BAD_TOKEN });

  const cfg = ROLE_TABLES[payload.r];
  // Guard the write with the old password_hash too, so two uses of the same link cannot both succeed.
  let filter = cfg.table + '?' + cfg.key + '=eq.' + encodeURIComponent(payload.i);
  filter += account.password_hash == null
    ? '&password_hash=is.null'
    : '&password_hash=eq.' + encodeURIComponent('"' + String(account.password_hash).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"');
  const upd = await sbFetch(ctx, filter, { method: 'PATCH', body: { password_hash: password }, prefer: 'return=representation' });
  if (!upd.ok) {
    console.error('password-reset update failed', upd.status);
    return jsonResponse(500, { ok: false, error: 'Could not reset your password right now. Please try again.' });
  }
  if (!Array.isArray(upd.data) || upd.data.length === 0) return jsonResponse(400, { ok: false, error: BAD_TOKEN });
  return jsonResponse(200, { ok: true, role: payload.r, message: 'Password updated! You can log in now.' });
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: CORS_HEADERS, body: '' };
  if (event.httpMethod !== 'POST') return jsonResponse(405, { ok: false, error: 'Method not allowed' });

  const key = process.env.SUPABASE_SERVICE_KEY;
  if (!key) return jsonResponse(500, { ok: false, error: 'Server is not configured.' });
  const ctx = { url: process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL, key };

  let body;
  try {
    body = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : (event.body || '{}'));
  } catch (_) {
    return jsonResponse(400, { ok: false, error: 'Invalid request.' });
  }
  if (!body || typeof body !== 'object') return jsonResponse(400, { ok: false, error: 'Invalid request.' });

  const action = String(body.action || '').trim().toLowerCase();
  if (action === 'request') return handleRequest(ctx, body);
  if (action === 'confirm') return handleConfirm(ctx, body);
  return jsonResponse(400, { ok: false, error: 'Unknown action.' });
};
