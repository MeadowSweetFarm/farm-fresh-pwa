// Walk-In Checkout Digital Receipts (email via Resend, SMS via Twilio) + Customer Marketing Opt-In.
// Cash receipts never show a processing/service fee: cash sales have ZERO processing fee.
// dryRun: true validates input and returns the formatted receipt preview without sending or writing anything.

const DEFAULT_SUPABASE_URL = 'https://hypkxnzjljqlryxsixyp.supabase.co';
const RATE_LIMIT = 60; // requests per IP per hour (warm memory)
const RATE_WINDOW_MS = 60 * 60 * 1000;
const hits = new Map();

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json'
};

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

function money(n) { return '$' + (Math.round((Number(n) || 0) * 100) / 100).toFixed(2); }
function num(n) { const x = Number(n); return isFinite(x) ? Math.round(x * 100) / 100 : 0; }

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

function denverNow() {
  return new Date().toLocaleString('en-US', {
    timeZone: 'America/Denver', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit'
  }) + ' MT';
}

const HOME_KITCHEN_NOTICE_HTML = '<strong>Informed Consumer Disclosure (MCA 50-49-203):</strong> Items marked with <strong>*</strong> were produced in a home kitchen that is not subject to state licensure or inspection under the Montana Local Food Choice Act (MCA 50-49-203). Marked items are not intended for resale.';
const HOME_KITCHEN_NOTICE_TEXT = 'Informed Consumer Disclosure (MCA 50-49-203): Items marked with * were produced in a home kitchen that is not subject to state licensure or inspection under the Montana Local Food Choice Act (MCA 50-49-203). Marked items are not intended for resale.';

// Some saved location addresses run the street straight into the city
// (e.g. "100 Riverside RdKalispell, MT 59901" or "6575 MT Highway 35Bigfork,  MT 59911").
function normalizeLocationAddress(addr) {
  let s = String(addr == null ? '' : addr).replace(/\s+/g, ' ').trim();
  if (!s) return '';
  s = s.replace(/\b(Rd|Road|St|Street|Ave|Avenue|Dr|Drive|Ln|Lane|Blvd|Boulevard|Ct|Court|Way|Hwy|Highway|Pl|Place|Trl|Trail|Cir|Circle|Pkwy|Parkway|Ter|Terrace|Loop|Pike)\.?(?=[A-Z][a-z])/g, '$1, ');
  s = s.replace(/(\d)(?=[A-Z][a-z]{2,})/g, '$1, ');
  s = s.replace(/\s*,\s*/g, ', ');
  return s;
}

function buildReceipt(b) {
  const method = b.paymentMethod === 'card' ? 'card' : 'cash';
  const items = (Array.isArray(b.items) ? b.items : []).slice(0, 200).map(i => {
    const qty = Math.max(0, Number(i && i.qty) || 0) || 1;
    const price = num(i && i.price);
    const total = i && i.total != null && isFinite(Number(i.total)) ? num(i.total) : Math.round(price * qty * 100) / 100;
    return { name: clean(i && i.name, 120) || 'Item', qty, price, total, home_kitchen: !!(i && i.home_kitchen === true) };
  });
  const subtotal = b.subtotal != null ? num(b.subtotal) : items.reduce((s, i) => s + i.total, 0);
  const tax = num(b.tax);
  // Standing rule: cash transactions have ZERO processing fee. Only card receipts may show a Service Fee.
  const serviceFee = method === 'card' ? num(b.serviceFee) : 0;
  const total = b.total != null ? num(b.total) : Math.round((subtotal + tax + serviceFee) * 100) / 100;
  const locationName = clean(b.locationName, 120) || 'Farm Fresh Montana';
  const locationAddress = normalizeLocationAddress(clean(b.locationAddress, 200));
  const hasHomeKitchen = items.some(i => i.home_kitchen);
  const itemLabel = i => i.name + (i.home_kitchen ? ' *' : '');
  const customerName = clean(b.customerName, 80);
  const when = denverNow();
  const methodLabel = method === 'card' ? 'Card' : 'Cash';
  const tendered = method === 'cash' && b.tendered != null ? num(b.tendered) : null;
  const change = method === 'cash' && b.change != null ? num(b.change) : null;
  const saleId = b.saleId != null ? clean(b.saleId, 40) : '';

  const rows = items.map(i =>
    '<tr><td style="padding:8px 4px;border-bottom:1px solid #eee">' + esc(itemLabel(i)) + '</td>' +
    '<td style="padding:8px 4px;border-bottom:1px solid #eee;text-align:center">' + esc(i.qty) + '</td>' +
    '<td style="padding:8px 4px;border-bottom:1px solid #eee;text-align:right">' + money(i.total) + '</td></tr>'
  ).join('');

  const line = (label, val, bold) =>
    '<tr><td colspan="2" style="padding:4px;' + (bold ? 'font-weight:700;color:#1B4D3E;font-size:1.15rem;border-top:2px solid #1B4D3E' : 'color:#374151') + '">' + label + '</td>' +
    '<td style="padding:4px;text-align:right;' + (bold ? 'font-weight:700;color:#1B4D3E;font-size:1.15rem;border-top:2px solid #1B4D3E' : '') + '">' + val + '</td></tr>';

  let totals = line('Subtotal', money(subtotal));
  if (tax > 0) totals += line('Sales Tax', money(tax));
  if (method === 'card' && serviceFee > 0) totals += line('Service Fee', money(serviceFee));
  totals += line('Total Paid', money(total), true);
  totals += line('Payment Method', methodLabel);
  if (tendered != null) totals += line('Cash Tendered', money(tendered));
  if (change != null) totals += line('Change', money(change));

  const html = '<div style="font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;max-width:520px;margin:0 auto;background:#FAF8F5;padding:16px;color:#1f2937">' +
    '<div style="background:#1B4D3E;color:#fff;border-radius:12px 12px 0 0;padding:20px;text-align:center">' +
      '<div style="font-size:1.35rem;font-weight:700">' + esc(locationName) + '</div>' +
      '<div style="font-size:0.9rem;opacity:.9;margin-top:4px">Farm Fresh Montana Walk-In Receipt</div>' +
    '</div>' +
    '<div style="background:#fff;border:1px solid #E5E7EB;border-top:none;border-radius:0 0 12px 12px;padding:18px">' +
      (customerName ? '<p style="margin:0 0 8px">Hi ' + esc(customerName) + ',</p>' : '') +
      '<p style="margin:0 0 4px;color:#6b7280;font-size:0.88rem">' + esc(when) + (saleId ? ' &middot; Sale #' + esc(saleId) : '') + '</p>' +
      '<table style="width:100%;border-collapse:collapse;font-size:0.95rem;margin-top:8px">' +
        '<tr><th style="text-align:left;padding:6px 4px;border-bottom:2px solid #1B4D3E;color:#1B4D3E">Item</th>' +
        '<th style="text-align:center;padding:6px 4px;border-bottom:2px solid #1B4D3E;color:#1B4D3E">Qty</th>' +
        '<th style="text-align:right;padding:6px 4px;border-bottom:2px solid #1B4D3E;color:#1B4D3E">Amount</th></tr>' +
        rows + totals +
      '</table>' +
      (locationAddress ? '<p style="margin:14px 0 0;color:#374151;font-size:0.9rem">' + esc(locationName) + '<br>' + esc(locationAddress) + '</p>' : '') +
      (hasHomeKitchen ? '<p style="margin:14px 0 0;padding:10px;background:#f5f5f5;border-left:3px solid #1B4D3E;font-size:0.78rem;color:#444;line-height:1.35">' + HOME_KITCHEN_NOTICE_HTML + '</p>' : '') +
      '<p style="text-align:center;margin:16px 0 4px;color:#1B4D3E">Thank you for supporting local Montana food!</p>' +
      '<p style="text-align:center;margin:0;color:#6b7280;font-size:0.82rem">Powered by Farm Fresh Montana &middot; <a href="https://www.farmfreshmt.com" style="color:#1B4D3E">www.farmfreshmt.com</a></p>' +
    '</div></div>';

  const textLines = [
    locationName + ' - Farm Fresh Montana Walk-In Receipt',
    when + (saleId ? ' - Sale #' + saleId : ''),
    customerName ? 'Hi ' + customerName + ',' : '',
    ''
  ].concat(items.map(i => i.qty + ' x ' + itemLabel(i) + '  ' + money(i.total)))
   .concat(['', 'Subtotal: ' + money(subtotal)]);
  if (tax > 0) textLines.push('Sales Tax: ' + money(tax));
  if (method === 'card' && serviceFee > 0) textLines.push('Service Fee: ' + money(serviceFee));
  textLines.push('Total Paid: ' + money(total), 'Payment Method: ' + methodLabel);
  if (tendered != null) textLines.push('Cash Tendered: ' + money(tendered));
  if (change != null) textLines.push('Change: ' + money(change));
  if (locationAddress) textLines.push('', locationName, locationAddress);
  if (hasHomeKitchen) textLines.push('', HOME_KITCHEN_NOTICE_TEXT);
  textLines.push('', 'Thank you for supporting local Montana food!', 'Powered by Farm Fresh Montana - www.farmfreshmt.com');
  const text = textLines.filter((l, idx) => l !== '' || idx > 2).join('\n');

  const count = items.reduce((s, i) => s + i.qty, 0);
  let sms = locationName + ' Receipt: ' + count + ' item' + (count === 1 ? '' : 's') + ', Total ' + money(total) +
    ' (' + methodLabel + '). Thanks for supporting local Montana food! - Farm Fresh Montana';
  if (hasHomeKitchen) {
    sms = locationName + ' Receipt: ' + items.map(i => i.qty + ' x ' + itemLabel(i)).join(', ') + '. Total ' + money(total) +
      ' (' + methodLabel + '). ' + HOME_KITCHEN_NOTICE_TEXT + ' - Farm Fresh Montana';
  }

  return { html, text, sms, subject: 'Your receipt from ' + locationName, method, total, serviceFee, itemCount: count };
}

async function sendEmail(to, r) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return { ok: false, error: 'Email is not configured' };
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: 'Farm Fresh Montana <info@farmfreshmt.com>', to: [to], subject: r.subject, html: r.html, text: r.text })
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

// ---- Marketing opt-in (server-side with SUPABASE_SERVICE_KEY; anon RLS stays strict) ----
function sbCtx() {
  const key = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  return { url: (process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, ''), key };
}
function sbHeaders(ctx, extra) {
  return Object.assign({ apikey: ctx.key, Authorization: 'Bearer ' + ctx.key, 'Content-Type': 'application/json' }, extra || {});
}
async function sbGet(ctx, path) {
  const res = await fetch(ctx.url + '/rest/v1/' + path, { headers: sbHeaders(ctx) });
  if (!res.ok) throw new Error('lookup failed (' + res.status + ')');
  return res.json();
}
async function sbInsert(ctx, table, row) {
  const res = await fetch(ctx.url + '/rest/v1/' + table, {
    method: 'POST', headers: sbHeaders(ctx, { Prefer: 'return=representation' }), body: JSON.stringify(row)
  });
  const data = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, data };
}

// customers columns: id, name, email, phone, address, vendor_id, source, suspended, created_at
// customer_connections columns: id, customer_id, producer_id, location_id, status, invite_token, ...
async function saveOptIn(b, email, phone) {
  const ctx = sbCtx();
  if (!ctx.key) return { saved: false, error: 'Customer list is not configured' };
  const locationId = parseInt(b.locationId, 10);
  const name = clean(b.customerName, 80);
  try {
    let customer = null;
    if (email) {
      const rows = await sbGet(ctx, 'customers?email=ilike.' + encodeURIComponent(email.replace(/[%_]/g, '')) + '&select=id,name,email,phone&limit=1');
      if (Array.isArray(rows) && rows.length) customer = rows[0];
    }
    if (!customer && phone) {
      const d = phone.slice(2); // 10 digits
      const variants = [phone, d, '1' + d];
      const or = variants.map(v => 'phone.eq.' + encodeURIComponent(v)).join(',');
      const rows = await sbGet(ctx, 'customers?or=(' + or + ')&select=id,name,email,phone&limit=1');
      if (Array.isArray(rows) && rows.length) customer = rows[0];
      if (!customer) {
        // Phones saved with formatting, e.g. (406) 555-1234
        const loose = await sbGet(ctx, 'customers?phone=ilike.' + encodeURIComponent('*' + d.slice(0, 3) + '*' + d.slice(3, 6) + '*' + d.slice(6) + '*') + '&select=id,name,email,phone&limit=5');
        if (Array.isArray(loose)) customer = loose.find(c => normalizePhone(c.phone) === phone) || null;
      }
    }

    let created = false;
    if (!customer) {
      const row = { name: name || (email ? email.split('@')[0] : 'Walk-in customer'), source: 'walk_in_checkout_opt_in' };
      if (email) row.email = email;
      if (phone) row.phone = phone;
      const ins = await sbInsert(ctx, 'customers', row);
      if (ins.ok && Array.isArray(ins.data) && ins.data[0]) { customer = ins.data[0]; created = true; }
      else {
        // Duplicate (e.g. unique email race) - look it up again, never fail the receipt
        if (email) {
          const rows = await sbGet(ctx, 'customers?email=ilike.' + encodeURIComponent(email) + '&select=id,name,email,phone&limit=1').catch(() => []);
          if (Array.isArray(rows) && rows.length) customer = rows[0];
        }
        if (!customer) return { saved: false, error: 'Could not save customer' };
      }
    } else {
      // Fill in missing contact details on an existing customer without overwriting anything
      const patch = {};
      if (email && !customer.email) patch.email = email;
      if (phone && !customer.phone) patch.phone = phone;
      if (name && !customer.name) patch.name = name;
      if (Object.keys(patch).length) {
        await fetch(ctx.url + '/rest/v1/customers?id=eq.' + customer.id, {
          method: 'PATCH', headers: sbHeaders(ctx), body: JSON.stringify(patch)
        }).catch(() => null);
      }
    }

    // Link the opted-in customer to this location so the location's customer list includes them
    let linked = false;
    if (locationId && customer && customer.id) {
      const existing = await sbGet(ctx, 'customer_connections?customer_id=eq.' + customer.id + '&location_id=eq.' + locationId + '&select=id,status&limit=1').catch(() => []);
      if (Array.isArray(existing) && existing.length) linked = true;
      else {
        const ins = await sbInsert(ctx, 'customer_connections', { customer_id: customer.id, location_id: locationId, status: 'accepted' });
        linked = ins.ok || ins.status === 409;
      }
    }
    return { saved: true, created, linked, customerId: customer.id };
  } catch (e) {
    return { saved: false, error: e.message };
  }
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: CORS, body: '' };
  if (event.httpMethod !== 'POST') return json(405, { ok: false, error: 'Method not allowed' });

  let b;
  try { b = JSON.parse(event.body || '{}'); } catch (_) { return json(400, { ok: false, error: 'Invalid JSON body' }); }
  if (!b || typeof b !== 'object') return json(400, { ok: false, error: 'Invalid request' });

  if (rateLimited(clientIp(event))) return json(429, { ok: false, error: 'Too many receipts requested. Please try again later.' });

  const method = String(b.paymentMethod || '').toLowerCase();
  if (method !== 'cash' && method !== 'card') return json(400, { ok: false, error: 'paymentMethod must be cash or card' });
  b.paymentMethod = method;

  const rawEmail = clean(b.customerEmail, 254).toLowerCase();
  const rawPhone = clean(b.customerPhone, 40);
  const email = rawEmail && validEmail(rawEmail) ? rawEmail : '';
  const phone = rawPhone ? normalizePhone(rawPhone) : '';
  if (rawEmail && !email) return json(400, { ok: false, error: 'Please enter a valid email address' });
  if (rawPhone && !phone) return json(400, { ok: false, error: 'Please enter a valid 10-digit US phone number' });
  if (!email && !phone) return json(400, { ok: false, error: 'Enter a customer phone number or email to send the receipt' });

  const receipt = buildReceipt(b);
  const optIn = b.marketingOptIn === true;
  const dryRun = b.dryRun === true;

  if (dryRun) {
    return json(200, {
      ok: true, dryRun: true,
      wouldSend: { email: !!email, sms: !!phone },
      to: { email: email || null, phone: phone || null },
      marketingOptIn: optIn,
      optInWouldWrite: optIn ? { customers: true, customer_connections: !!parseInt(b.locationId, 10) } : false,
      preview: { subject: receipt.subject, emailHtml: receipt.html, emailText: receipt.text, sms: receipt.sms, smsLength: receipt.sms.length },
      receipt: { paymentMethod: receipt.method, total: receipt.total, serviceFeeShown: receipt.method === 'card' && receipt.serviceFee > 0 }
    });
  }

  const results = {};
  if (email) { try { results.email = await sendEmail(email, receipt); } catch (e) { results.email = { ok: false, error: e.message }; } }
  if (phone) { try { results.sms = await sendSms(phone, receipt.sms); } catch (e) { results.sms = { ok: false, error: e.message }; } }

  let optInResult = null;
  if (optIn) optInResult = await saveOptIn(b, email, phone);

  const sentAny = Object.values(results).some(r => r && r.ok);
  return json(sentAny ? 200 : 502, {
    ok: sentAny,
    email: results.email ? { sent: !!results.email.ok, error: results.email.error } : null,
    sms: results.sms ? { sent: !!results.sms.ok, error: results.sms.error } : null,
    marketingOptIn: optIn ? optInResult : null,
    error: sentAny ? undefined : 'The receipt could not be sent. Please try again.'
  });
};

exports._test = { buildReceipt, normalizePhone, validEmail, normalizeLocationAddress };
