// "Back in Stock" Shopper Alerts.
// - action: 'subscribe'  (public) shopper asks to be told when a sold-out product is back.
// - action: 'notify'     (producer/admin JWT required) alert waiting shoppers after a restock.
// Email via Resend, SMS via Twilio, rows in public.stock_alerts via SUPABASE_SERVICE_KEY.
// dryRun: true validates and previews only: nothing is sent and nothing is written.

const DEFAULT_SUPABASE_URL = 'https://hypkxnzjljqlryxsixyp.supabase.co';
const SITE_MARKET_URL = 'https://farmfreshmt.com/market.html';
const RATE_LIMIT = 30; // subscribe requests per IP per hour (warm memory)
const RATE_WINDOW_MS = 60 * 60 * 1000;
const hits = new Map();

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json'
};

const MISSING_TABLE_MSG = 'Back-in-stock alerts are not set up yet. The admin needs to run the Back-in-Stock SQL update (SUPABASE_BACK_IN_STOCK_2026-12-24.sql) in Supabase.';

function json(statusCode, body) {
  return { statusCode, headers: CORS, body: JSON.stringify(body) };
}

function clientIp(event) {
  const h = event.headers || {};
  return h['x-nf-client-connection-ip'] || (h['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
}

function rateLimited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter(t => now - t < RATE_WINDOW_MS);
  if (list.length >= RATE_LIMIT) { hits.set(ip, list); return true; }
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return false;
}

function clean(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max || 200);
}

function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function validEmail(e) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 254;
}

// Normalize a US phone to +1XXXXXXXXXX, or return '' if invalid.
function normalizePhone(p) {
  let d = String(p || '').replace(/\D/g, '');
  if (d.length === 11 && d[0] === '1') d = d.slice(1);
  if (d.length !== 10) return '';
  if (d[0] === '0' || d[0] === '1') return '';
  return '+1' + d;
}

function parseId(v) {
  const s = String(v == null ? '' : v).trim();
  if (!/^[0-9]{1,18}$/.test(s)) return null;
  const n = Number(s);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

// ---- Supabase (service key) ----
function sbCtx() {
  const key = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  return { url: (process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, ''), key };
}
function sbHeaders(ctx, extra) {
  return Object.assign({ apikey: ctx.key, Authorization: 'Bearer ' + ctx.key, 'Content-Type': 'application/json' }, extra || {});
}
function isMissingTable(status, data) {
  const code = data && data.code;
  const msg = String((data && (data.message || data.hint)) || '');
  return code === '42P01' || code === 'PGRST205' || (status === 404 && /stock_alerts/i.test(msg)) || /Could not find the table .*stock_alerts/i.test(msg);
}
async function sbGet(ctx, path) {
  const res = await fetch(ctx.url + '/rest/v1/' + path, { headers: sbHeaders(ctx) });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error('lookup failed (' + res.status + ')');
    err.status = res.status;
    err.missingTable = isMissingTable(res.status, data);
    throw err;
  }
  return data;
}

// ---- Email / SMS ----
function buildAlert(productName, producerName, customerName) {
  const pName = productName || 'A product';
  const vName = producerName || 'a local producer';
  const hello = customerName ? 'Hi ' + customerName + ',' : 'Hi,';
  const subject = pName + ' from ' + vName + ' is back in stock!';
  const html = '<div style="font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;background:#f4f7f5;padding:24px">' +
    '<div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e3ebe6">' +
    '<div style="background:#1B4D3E;color:#ffffff;padding:18px 22px;font-size:20px;font-weight:700">Farm Fresh Montana</div>' +
    '<div style="padding:22px;color:#1a1a1a">' +
    '<p style="margin:0 0 12px">' + esc(hello) + '</p>' +
    '<h2 style="margin:0 0 12px;color:#1B4D3E;font-size:20px">' + esc(subject) + '</h2>' +
    '<p style="margin:0 0 18px;line-height:1.5">' + esc(pName) + ' from ' + esc(vName) + ' is fresh and ready again on Farm Fresh Montana.</p>' +
    '<p style="margin:0 0 18px"><a href="' + SITE_MARKET_URL + '" style="display:inline-block;background:#1B4D3E;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600">Shop Farm Fresh Montana</a></p>' +
    '<p style="margin:0;color:#666;font-size:13px">You asked us to let you know when this product was back in stock.</p>' +
    '</div>' +
    '<div style="padding:12px 22px;background:#f4f7f5;color:#666;font-size:12px;text-align:center">Powered by Farm Fresh Montana &middot; www.farmfreshmt.com</div>' +
    '</div></div>';
  const text = hello + '\n\n' + subject + '\n\n' + pName + ' from ' + vName + ' is fresh and ready again on Farm Fresh Montana: ' + SITE_MARKET_URL +
    '\n\nYou asked us to let you know when this product was back in stock.';
  const sms = 'Back in stock! ' + pName + ' from ' + vName + ' is fresh and ready on Farm Fresh Montana: ' + SITE_MARKET_URL;
  return { subject, html, text, sms };
}

async function sendEmail(to, alert) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return { ok: false, error: 'Email is not configured' };
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: 'Farm Fresh Montana <info@farmfreshmt.com>', to: [to], subject: alert.subject, html: alert.html, text: alert.text })
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, id: data.id, error: res.ok ? undefined : (data.message || 'Email send failed') };
}

async function sendSms(to, body) {
  const SID = process.env.TWILIO_ACCOUNT_SID;
  const TOKEN = process.env.TWILIO_AUTH_TOKEN;
  const FROM = process.env.TWILIO_PHONE || process.env.TWILIO_PHONE_NUMBER;
  if (!SID || !TOKEN || !FROM) return { ok: false, error: 'Text messaging is not configured' };
  const auth = Buffer.from(SID + ':' + TOKEN).toString('base64');
  const res = await fetch('https://api.twilio.com/2010-04-01/Accounts/' + SID + '/Messages.json', {
    method: 'POST',
    headers: { 'Authorization': 'Basic ' + auth, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ To: to, From: FROM, Body: body })
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, sid: data.sid, error: res.ok ? undefined : (data.message || 'SMS send failed') };
}

// ---- Auth for notify ----
async function verifyCaller(event, ctx) {
  const h = event.headers || {};
  const auth = String(h.authorization || h.Authorization || '');
  const m = auth.match(/^Bearer\s+(.+)$/i);
  if (!m) return { ok: false, status: 401, error: 'Sign in as a producer to send back-in-stock alerts' };
  const token = m[1].trim();
  const anon = process.env.SUPABASE_ANON_KEY || '';
  if (!token || token === anon || token.split('.').length !== 3) return { ok: false, status: 401, error: 'Invalid or expired session' };
  // Reject the public anon key even if it is a JWT with role anon.
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
    if (payload && payload.role === 'anon') return { ok: false, status: 401, error: 'Invalid or expired session' };
  } catch (_) { return { ok: false, status: 401, error: 'Invalid or expired session' }; }

  const res = await fetch(ctx.url + '/auth/v1/user', {
    headers: { apikey: ctx.key, Authorization: 'Bearer ' + token }
  });
  if (!res.ok) return { ok: false, status: 401, error: 'Invalid or expired session' };
  const user = await res.json().catch(() => null);
  const meta = (user && user.app_metadata) || {};
  const role = String(meta.ffm_role || '').toLowerCase();
  if (role === 'admin') return { ok: true, role: 'admin', vendorId: null };
  if (role === 'producer') {
    const vid = parseId(meta.ffm_vendor_id);
    if (!vid) return { ok: false, status: 403, error: 'Producer account is not linked' };
    return { ok: true, role: 'producer', vendorId: vid };
  }
  return { ok: false, status: 403, error: 'Only producers or admins can send back-in-stock alerts' };
}

// ---- subscribe ----
async function subscribe(event, b, ctx) {
  if (rateLimited(clientIp(event))) return json(429, { ok: false, error: 'Too many alert requests. Please try again later.' });

  const productId = parseId(b.productId);
  if (!productId) return json(400, { ok: false, error: 'A valid product is required' });

  const rawEmail = clean(b.customerEmail, 254).toLowerCase();
  const rawPhone = clean(b.customerPhone, 40);
  const email = rawEmail && validEmail(rawEmail) ? rawEmail : '';
  const phone = rawPhone ? normalizePhone(rawPhone) : '';
  if (rawEmail && !email) return json(400, { ok: false, error: 'Please enter a valid email address' });
  if (rawPhone && !phone) return json(400, { ok: false, error: 'Please enter a valid 10-digit US phone number' });
  if (!email && !phone) return json(400, { ok: false, error: 'Enter an email or a 10-digit US phone number so we can let you know' });
  const customerName = clean(b.customerName, 80);
  const dryRun = b.dryRun === true;

  if (!ctx.key) return json(503, { ok: false, error: 'Alerts are not configured' });

  let product;
  try {
    const rows = await sbGet(ctx, 'products?id=eq.' + productId + '&select=id,name,vendor_id,inventory,active&limit=1');
    product = Array.isArray(rows) && rows[0];
  } catch (e) {
    return json(502, { ok: false, error: 'Could not look up that product. Please try again.' });
  }
  if (!product) return json(404, { ok: false, error: 'That product could not be found' });
  if (product.active === false) return json(404, { ok: false, error: 'That product is not available' });

  const base = {
    productId,
    productName: product.name,
    vendorId: product.vendor_id,
    channels: { email: !!email, sms: !!phone },
    to: { email: email || null, phone: phone || null }
  };

  if (dryRun) {
    let tableReady = true;
    try { await sbGet(ctx, 'stock_alerts?select=id&limit=1'); } catch (e) { tableReady = !e.missingTable; }
    return json(200, Object.assign({ ok: true, dryRun: true, wouldWrite: false, tableReady }, base));
  }

  try {
    const open = await sbGet(ctx, 'stock_alerts?product_id=eq.' + productId + '&notified_at=is.null&select=id,customer_email,customer_phone&limit=1000');
    const dup = (Array.isArray(open) ? open : []).some(r =>
      (email && String(r.customer_email || '').toLowerCase() === email) ||
      (phone && normalizePhone(r.customer_phone) === phone)
    );
    if (dup) return json(200, Object.assign({ ok: true, alreadySubscribed: true, message: "You're already on the list. We'll let you know when it's back in stock." }, base));

    const row = {
      product_id: productId,
      vendor_id: product.vendor_id,
      product_name: product.name,
      customer_name: customerName || null,
      customer_email: email || null,
      customer_phone: phone || null
    };
    const res = await fetch(ctx.url + '/rest/v1/stock_alerts', {
      method: 'POST', headers: sbHeaders(ctx, { Prefer: 'return=representation' }), body: JSON.stringify(row)
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      if (isMissingTable(res.status, data)) return json(503, { ok: false, error: MISSING_TABLE_MSG, setupRequired: true });
      return json(502, { ok: false, error: 'Could not save your alert. Please try again.' });
    }
    return json(200, Object.assign({ ok: true, subscribed: true, message: "You're on the list! We'll let you know when it's back in stock." }, base));
  } catch (e) {
    if (e.missingTable) return json(503, { ok: false, error: MISSING_TABLE_MSG, setupRequired: true });
    return json(502, { ok: false, error: 'Could not save your alert. Please try again.' });
  }
}

// ---- notify ----
async function notify(event, b, ctx) {
  if (!ctx.key) return json(503, { ok: false, error: 'Alerts are not configured' });
  const caller = await verifyCaller(event, ctx);
  if (!caller.ok) return json(caller.status, { ok: false, error: caller.error });

  const raw = Array.isArray(b.productIds) ? b.productIds : (b.productId != null ? [b.productId] : []);
  const productIds = [...new Set(raw.map(parseId).filter(Boolean))].slice(0, 200);
  if (!productIds.length) return json(400, { ok: false, error: 'productIds is required' });
  const dryRun = b.dryRun === true;

  let products;
  try {
    products = await sbGet(ctx, 'products?id=in.(' + productIds.join(',') + ')&select=id,name,vendor_id,inventory,active');
  } catch (e) {
    return json(502, { ok: false, error: 'Could not look up products' });
  }
  // Producers may only alert shoppers for their own products, and only once the product is actually back (> 0).
  const eligible = (Array.isArray(products) ? products : []).filter(p =>
    (caller.role === 'admin' || Number(p.vendor_id) === caller.vendorId) &&
    p.active !== false &&
    Number(p.inventory || 0) > 0
  );
  if (!eligible.length) return json(200, { ok: true, dryRun: dryRun || undefined, notifiedCount: 0, emailsSent: 0, smsSent: 0, shoppers: 0 });

  const ids = eligible.map(p => Number(p.id));
  let alerts;
  try {
    alerts = await sbGet(ctx, 'stock_alerts?product_id=in.(' + ids.join(',') + ')&notified_at=is.null&select=id,product_id,vendor_id,product_name,customer_name,customer_email,customer_phone&limit=5000');
  } catch (e) {
    if (e.missingTable) return json(503, { ok: false, error: MISSING_TABLE_MSG, setupRequired: true, notifiedCount: 0 });
    return json(502, { ok: false, error: 'Could not look up waiting shoppers' });
  }
  alerts = Array.isArray(alerts) ? alerts : [];
  if (!alerts.length) return json(200, { ok: true, dryRun: dryRun || undefined, notifiedCount: 0, emailsSent: 0, smsSent: 0, shoppers: 0 });

  const vendorIds = [...new Set(eligible.map(p => p.vendor_id).filter(v => v != null))];
  const vendorNames = {};
  if (vendorIds.length) {
    try {
      const vs = await sbGet(ctx, 'vendors?id=in.(' + vendorIds.join(',') + ')&select=id,name');
      (Array.isArray(vs) ? vs : []).forEach(v => { vendorNames[v.id] = v.name; });
    } catch (_) {}
  }
  const prodMap = {};
  eligible.forEach(p => { prodMap[Number(p.id)] = p; });

  let emailsSent = 0, smsSent = 0;
  const notifiedIds = [];
  const shoppers = new Set();
  const preview = [];

  for (const a of alerts) {
    const p = prodMap[Number(a.product_id)];
    if (!p) continue;
    const email = a.customer_email && validEmail(String(a.customer_email).toLowerCase()) ? String(a.customer_email).toLowerCase() : '';
    const phone = a.customer_phone ? normalizePhone(a.customer_phone) : '';
    if (!email && !phone) continue;
    const alert = buildAlert(p.name || a.product_name, vendorNames[p.vendor_id], clean(a.customer_name, 80));
    if (dryRun) {
      preview.push({ productId: p.id, email: !!email, sms: !!phone, subject: alert.subject, smsText: alert.sms });
      notifiedIds.push(a.id);
      shoppers.add(email || phone);
      continue;
    }
    let anyOk = false;
    if (email) {
      try { const r = await sendEmail(email, alert); if (r.ok) { emailsSent++; anyOk = true; } } catch (_) {}
    }
    if (phone) {
      try { const r = await sendSms(phone, alert.sms); if (r.ok) { smsSent++; anyOk = true; } } catch (_) {}
    }
    if (anyOk) { notifiedIds.push(a.id); shoppers.add(email || phone); }
  }

  if (!dryRun && notifiedIds.length) {
    await fetch(ctx.url + '/rest/v1/stock_alerts?id=in.(' + notifiedIds.map(encodeURIComponent).join(',') + ')', {
      method: 'PATCH', headers: sbHeaders(ctx), body: JSON.stringify({ notified_at: new Date().toISOString() })
    }).catch(() => null);
  }

  const out = {
    ok: true,
    notifiedCount: notifiedIds.length,
    shoppers: shoppers.size,
    emailsSent: dryRun ? 0 : emailsSent,
    smsSent: dryRun ? 0 : smsSent
  };
  if (dryRun) { out.dryRun = true; out.wouldNotify = notifiedIds.length; out.preview = preview; }
  return json(200, out);
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: CORS, body: '' };
  if (event.httpMethod !== 'POST') return json(405, { ok: false, error: 'Method not allowed' });

  let b;
  try { b = JSON.parse(event.body || '{}'); } catch (_) { return json(400, { ok: false, error: 'Invalid JSON body' }); }
  if (!b || typeof b !== 'object') return json(400, { ok: false, error: 'Invalid request' });

  const action = String(b.action || '').toLowerCase();
  const ctx = sbCtx();
  try {
    if (action === 'subscribe') return await subscribe(event, b, ctx);
    if (action === 'notify') return await notify(event, b, ctx);
  } catch (e) {
    return json(500, { ok: false, error: 'Unexpected error' });
  }
  return json(400, { ok: false, error: "action must be 'subscribe' or 'notify'" });
};

exports._test = { normalizePhone, validEmail, buildAlert, parseId };
