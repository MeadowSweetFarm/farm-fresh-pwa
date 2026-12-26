// Farm Fresh Montana — Hotplate-Style Producer Drops
// Public actions:
//   - public_storefront   (GET/POST) producer storefront, active/upcoming drop, active products
//   - subscribe           (POST) 1-tap SMS/Email subscribe for a producer's drop alerts
//   - place_drop_order    (POST) submit a drop pre-order with strict batch-qty enforcement (no auto-charge)
// Producer/Admin actions (JWT required):
//   - list_drops          (POST) producer's drops, items, order counts, subscriber stats & list
//   - save_drop           (POST) create or update a drop + pickup windows + menu batch quantities
//   - update_drop_status  (POST) open, schedule, close, or complete a drop
//   - duplicate_drop      (POST) "Duplicate +1 Week" — clones drop with dates shifted +7 days
//   - get_prep_list       (POST) auto-generated prep list (Prepped / Total + customer notes)
//   - update_prep_qty     (POST) update tap-to-check prepped quantity on a drop item
//   - launch_drop         (POST) one-tap SMS + Email drop launch to producer's subscribers
//   - send_pickup_reminder(POST) one-tap SMS + Email "Send Tomorrow's Pickup Reminder"

const DEFAULT_SUPABASE_URL = 'https://hypkxnzjljqlryxsixyp.supabase.co';
const SITE_BASE_URL = 'https://farmfreshmt.com';
const RATE_LIMIT = 40;
const RATE_WINDOW_MS = 60 * 60 * 1000;
const hits = new Map();

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json'
};

const MISSING_TABLE_MSG = 'Producer Drops tables are not set up yet. Run the Producer Drops SQL update (sql/SUPABASE_PRODUCER_DROPS_2026-12-25.sql) in the Supabase SQL Editor.';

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

function normalizePhone(p) {
  let d = String(p || '').replace(/\D/g, '');
  if (d.length === 11 && d[0] === '1') d = d.slice(1);
  if (d.length !== 10) return '';
  if (d[0] === '0' || d[0] === '1') return '';
  return '+1' + d;
}

function parseIntId(v) {
  const s = String(v == null ? '' : v).trim();
  if (!/^[0-9]{1,18}$/.test(s)) return null;
  const n = Number(s);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

function parseUuid(v) {
  const s = String(v == null ? '' : v).trim();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s) ? s : null;
}

function sbCtx() {
  const key = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  return { url: (process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, ''), key };
}

function sbHeaders(ctx, extra) {
  return Object.assign({
    apikey: ctx.key,
    Authorization: 'Bearer ' + ctx.key,
    'Content-Type': 'application/json'
  }, extra || {});
}

function isMissingTableOrCol(status, data) {
  const code = data && data.code;
  const msg = String((data && (data.message || data.hint || data.details)) || '');
  return (
    code === '42P01' ||
    code === '42703' ||
    code === 'PGRST205' ||
    code === 'PGRST204' ||
    (status === 404 && /producer_drops|producer_drop_items|producer_subscribers/i.test(msg)) ||
    /Could not find the (table|column) .*(producer_drops|producer_drop_items|producer_subscribers|drop_id|pickup_window_label|drop_items_json)/i.test(msg)
  );
}

async function sbReq(ctx, path, opts) {
  const res = await fetch(ctx.url + '/rest/v1/' + path, Object.assign({
    headers: sbHeaders(ctx, opts && opts.headers)
  }, opts || {}, { headers: sbHeaders(ctx, opts && opts.headers) }));
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (_) { data = text; }
  if (!res.ok) {
    const err = new Error((data && data.message) || ('Supabase request failed (' + res.status + ')'));
    err.status = res.status;
    err.data = data;
    err.missingTable = isMissingTableOrCol(res.status, data);
    throw err;
  }
  return data;
}

async function sendEmail(to, subject, html, text) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return { ok: false, error: 'Email is not configured' };
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: 'Farm Fresh Montana <info@farmfreshmt.com>',
      to: [to],
      subject,
      html,
      text
    })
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

async function verifyCaller(event, ctx) {
  const h = event.headers || {};
  const auth = String(h.authorization || h.Authorization || '');
  const m = auth.match(/^Bearer\s+(.+)$/i);
  if (!m) return { ok: false, status: 401, error: 'Sign in as a producer to manage drops' };
  const token = m[1].trim();
  const anon = process.env.SUPABASE_ANON_KEY || '';
  if (!token || token === anon || token.split('.').length !== 3) return { ok: false, status: 401, error: 'Invalid or expired session' };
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
    const vid = parseIntId(meta.ffm_vendor_id);
    if (!vid) return { ok: false, status: 403, error: 'Producer account is not linked' };
    return { ok: true, role: 'producer', vendorId: vid };
  }
  return { ok: false, status: 403, error: 'Only producers or admins can manage drops' };
}

async function verifyCustomerCaller(event, ctx) {
  const h = event.headers || {};
  const auth = String(h.authorization || h.Authorization || '');
  const m = auth.match(/^Bearer\s+(.+)$/i);
  if (!m) return { ok: false, status: 401, authRequired: true, error: 'Customer account required to pre-order (no guest pre-ordering).' };
  const token = m[1].trim();
  const anon = process.env.SUPABASE_ANON_KEY || '';
  if (!token || token === anon || token.split('.').length !== 3) {
    return { ok: false, status: 401, authRequired: true, error: 'Customer account required to pre-order (no guest pre-ordering).' };
  }
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
    if (payload && payload.role === 'anon') {
      return { ok: false, status: 401, authRequired: true, error: 'Customer account required to pre-order (no guest pre-ordering).' };
    }
  } catch (_) {
    return { ok: false, status: 401, authRequired: true, error: 'Customer account required to pre-order (no guest pre-ordering).' };
  }

  const res = await fetch(ctx.url + '/auth/v1/user', {
    headers: { apikey: ctx.key, Authorization: 'Bearer ' + token }
  });
  if (!res.ok) {
    return { ok: false, status: 401, authRequired: true, error: 'Customer account required to pre-order (no guest pre-ordering).' };
  }
  const user = await res.json().catch(() => null);
  const meta = (user && user.app_metadata) || {};
  const role = String(meta.ffm_role || '').toLowerCase();
  if (role !== 'customer') {
    return { ok: false, status: 401, authRequired: true, error: 'Customer account required to pre-order (no guest pre-ordering).' };
  }
  const cid = parseIntId(meta.ffm_customer_id);
  const email = String(meta.ffm_email || (user && user.email) || '').toLowerCase();
  return { ok: true, role: 'customer', customerId: cid, email };
}


function resolveVendorId(caller, requestedVendorId) {
  if (caller.role === 'admin') return parseIntId(requestedVendorId) || caller.vendorId;
  return caller.vendorId;
}

function shiftDateStr(dateStr, days) {
  const s = String(dateStr || '').trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return s;
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days));
  return dt.toISOString().slice(0, 10);
}

function shiftIso(isoStr, days) {
  if (!isoStr) return null;
  const dt = new Date(isoStr);
  if (isNaN(dt.getTime())) return null;
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString();
}

function formatTime12(t) {
  const s = String(t || '').trim();
  const m = s.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return s;
  let hr = Number(m[1]);
  const min = m[2];
  const ap = hr >= 12 ? 'PM' : 'AM';
  hr = hr % 12 || 12;
  return hr + ':' + min + ' ' + ap;
}

function formatDateNice(dateStr) {
  const m = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(dateStr || '');
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12));
  return dt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function formatWindowLabel(w) {
  if (!w) return '';
  const parts = [];
  if (w.location_name) parts.push(w.location_name);
  if (w.pickup_date) parts.push(formatDateNice(w.pickup_date));
  if (w.start_time && w.end_time) parts.push(formatTime12(w.start_time) + ' - ' + formatTime12(w.end_time));
  else if (w.start_time) parts.push(formatTime12(w.start_time));
  return parts.join(' · ');
}

function normalizePickupWindows(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const w of raw.slice(0, 10)) {
    if (!w || typeof w !== 'object') continue;
    const locId = parseIntId(w.location_id);
    const locName = clean(w.location_name, 120);
    const pDate = clean(w.pickup_date, 20);
    const startTime = clean(w.start_time, 10);
    const endTime = clean(w.end_time, 10);
    const notes = clean(w.notes, 200);
    if (!locId && !locName) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(pDate)) continue;
    out.push({
      location_id: locId,
      location_name: locName || ('Location #' + locId),
      pickup_date: pDate,
      start_time: startTime || '09:00',
      end_time: endTime || '12:00',
      notes
    });
  }
  return out;
}

function computeDropWindowState(drop) {
  const now = Date.now();
  const openAt = drop.orders_open_at ? new Date(drop.orders_open_at).getTime() : null;
  const closeAt = drop.orders_close_at ? new Date(drop.orders_close_at).getTime() : null;
  if (drop.status === 'closed' || drop.status === 'completed' || drop.status === 'draft') {
    return { canOrder: false, reason: 'closed' };
  }
  if (openAt && !isNaN(openAt) && now < openAt) {
    return { canOrder: false, reason: 'not_open_yet' };
  }
  if (closeAt && !isNaN(closeAt) && now > closeAt) {
    return { canOrder: false, reason: 'window_closed' };
  }
  return { canOrder: drop.status === 'open' || drop.status === 'scheduled', reason: 'open' };
}

// ---- PUBLIC: storefront ----
async function publicStorefront(b, ctx) {
  const vendorId = parseIntId(b.vendorId);
  if (!vendorId) return json(400, { ok: false, error: 'Valid producer id is required' });

  const vendors = await sbReq(ctx, 'vendors?id=eq.' + vendorId + '&select=id,name,address,phone,website,allow_predelivery,photo1_url,photo2_url,photo3_url,photo4_url,about_story&limit=1');
  const vendor = Array.isArray(vendors) && vendors[0];
  if (!vendor) return json(404, { ok: false, error: 'Producer not found' });

  const [locVendors, allLocs, products] = await Promise.all([
    sbReq(ctx, 'location_vendors?vendor_id=eq.' + vendorId + '&select=location_id').catch(() => []),
    sbReq(ctx, 'locations?select=id,name,address').catch(() => []),
    sbReq(ctx, 'products?vendor_id=eq.' + vendorId + '&active=eq.true&select=id,name,category,price,inventory,image_url&order=name').catch(() => [])
  ]);

  const locMap = {};
  (Array.isArray(allLocs) ? allLocs : []).forEach(l => { locMap[l.id] = l; });
  const locations = (Array.isArray(locVendors) ? locVendors : [])
    .map(lv => locMap[lv.location_id])
    .filter(Boolean);

  let tableReady = true;
  let activeDrop = null;
  let upcomingDrop = null;
  let subscriberCount = 0;

  try {
    const requestedDropId = parseUuid(b.dropId);
    const dropQuery = requestedDropId
      ? 'producer_drops?id=eq.' + requestedDropId + '&vendor_id=eq.' + vendorId + '&status=in.(open,scheduled,closed)&select=*&limit=1'
      : 'producer_drops?vendor_id=eq.' + vendorId + '&status=in.(open,scheduled)&select=*&order=created_at.desc&limit=5';
    const drops = await sbReq(ctx, dropQuery);
    const list = Array.isArray(drops) ? drops : [];
    const openMatch = list.find(d => d.status === 'open') || (requestedDropId ? list[0] : null);
    const schedMatch = list.find(d => d.status === 'scheduled' && (!openMatch || d.id !== openMatch.id)) || null;

    if (openMatch) {
      const items = await sbReq(ctx, 'producer_drop_items?drop_id=eq.' + openMatch.id + '&select=*&order=sort_order.asc,created_at.asc');
      activeDrop = Object.assign({}, openMatch, {
        items: Array.isArray(items) ? items : [],
        windowState: computeDropWindowState(openMatch)
      });
    }
    if (schedMatch) {
      const items = await sbReq(ctx, 'producer_drop_items?drop_id=eq.' + schedMatch.id + '&select=*&order=sort_order.asc,created_at.asc');
      upcomingDrop = Object.assign({}, schedMatch, {
        items: Array.isArray(items) ? items : [],
        windowState: computeDropWindowState(schedMatch)
      });
    }
    const subs = await sbReq(ctx, 'producer_subscribers?vendor_id=eq.' + vendorId + '&subscribed=eq.true&select=id');
    subscriberCount = Array.isArray(subs) ? subs.length : 0;
  } catch (e) {
    if (e.missingTable) {
      tableReady = false;
    } else {
      throw e;
    }
  }

  return json(200, {
    ok: true,
    tableReady,
    vendor,
    locations,
    products: Array.isArray(products) ? products : [],
    activeDrop,
    upcomingDrop,
    subscriberCount,
    storefrontUrl: SITE_BASE_URL + '/producer-public.html?id=' + vendorId
  });
}

// ---- PUBLIC: subscribe ----
async function subscribe(event, b, ctx) {
  if (rateLimited(clientIp(event))) return json(429, { ok: false, error: 'Too many requests. Please try again later.' });

  const vendorId = parseIntId(b.vendorId);
  if (!vendorId) return json(400, { ok: false, error: 'A valid producer is required' });

  const rawEmail = clean(b.customerEmail || caller.email, 254).toLowerCase();
  const rawPhone = clean(b.customerPhone, 40);
  const email = rawEmail && validEmail(rawEmail) ? rawEmail : '';
  const phone = rawPhone ? normalizePhone(rawPhone) : '';
  if (rawEmail && !email) return json(400, { ok: false, error: 'Please enter a valid email address' });
  if (rawPhone && !phone) return json(400, { ok: false, error: 'Please enter a valid 10-digit US phone number' });
  if (!email && !phone) return json(400, { ok: false, error: 'Enter a phone number (SMS) or email address to get drop alerts' });

  const customerName = clean(b.customerName, 80);
  const source = clean(b.source || 'storefront', 40) || 'storefront';
  const dryRun = b.dryRun === true;

  const vendors = await sbReq(ctx, 'vendors?id=eq.' + vendorId + '&select=id,name&limit=1');
  const vendor = Array.isArray(vendors) && vendors[0];
  if (!vendor) return json(404, { ok: false, error: 'Producer not found' });

  if (dryRun) {
    let tableReady = true;
    try { await sbReq(ctx, 'producer_subscribers?select=id&limit=1'); } catch (e) { tableReady = !e.missingTable; }
    return json(200, {
      ok: true,
      dryRun: true,
      tableReady,
      vendorId,
      vendorName: vendor.name,
      channels: { sms: !!phone, email: !!email },
      to: { phone: phone || null, email: email || null }
    });
  }

  try {
    const existing = await sbReq(ctx, 'producer_subscribers?vendor_id=eq.' + vendorId + '&select=id,customer_name,customer_email,customer_phone,subscribed&limit=2000');
    const match = (Array.isArray(existing) ? existing : []).find(r =>
      (email && String(r.customer_email || '').toLowerCase() === email) ||
      (phone && normalizePhone(r.customer_phone) === phone)
    );

    if (match) {
      const patch = { subscribed: true, updated_at: new Date().toISOString() };
      if (customerName && !match.customer_name) patch.customer_name = customerName;
      if (email && !match.customer_email) patch.customer_email = email;
      if (phone && !match.customer_phone) patch.customer_phone = phone;
      await sbReq(ctx, 'producer_subscribers?id=eq.' + match.id, {
        method: 'PATCH',
        body: JSON.stringify(patch)
      });
      return json(200, {
        ok: true,
        alreadySubscribed: true,
        vendorName: vendor.name,
        channels: { sms: !!(phone || match.customer_phone), email: !!(email || match.customer_email) },
        message: "You're on " + vendor.name + "'s drop alert list! We'll notify you as soon as the next drop opens."
      });
    }

    await sbReq(ctx, 'producer_subscribers', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        vendor_id: vendorId,
        customer_name: customerName || null,
        customer_email: email || null,
        customer_phone: phone || null,
        source,
        subscribed: true
      })
    });

    return json(200, {
      ok: true,
      subscribed: true,
      vendorName: vendor.name,
      channels: { sms: !!phone, email: !!email },
      message: "Subscribed! You'll get a " + (phone && email ? 'text and email' : phone ? 'text' : 'email') + ' when ' + vendor.name + ' opens their next drop.'
    });
  } catch (e) {
    if (e.missingTable) return json(503, { ok: false, setupRequired: true, error: MISSING_TABLE_MSG });
    throw e;
  }
}

// ---- PUBLIC: place_drop_order ----
async function placeDropOrder(event, b, ctx) {
  if (rateLimited(clientIp(event))) return json(429, { ok: false, error: 'Too many order requests. Please try again in a moment.' });

  const caller = await verifyCustomerCaller(event, ctx);
  if (!caller.ok) {
    return json(401, { ok: false, authRequired: true, error: 'Customer account required to pre-order (no guest pre-ordering).' });
  }

  const dropId = parseUuid(b.dropId);
  if (!dropId) return json(400, { ok: false, error: 'Valid drop is required' });

  const customerName = clean(b.customerName, 100);
  const rawEmail = clean(b.customerEmail, 254).toLowerCase();
  const rawPhone = clean(b.customerPhone, 40);
  const email = rawEmail && validEmail(rawEmail) ? rawEmail : '';
  const phone = rawPhone ? normalizePhone(rawPhone) : '';
  if (!customerName) return json(400, { ok: false, error: 'Please enter your name' });
  if (!email) return json(400, { ok: false, error: 'Please enter a valid email address so we can send your confirmation and payment link' });
  if (rawPhone && !phone) return json(400, { ok: false, error: 'Please enter a valid 10-digit US phone number or leave phone blank' });

  const notes = clean(b.notes, 500);
  const recFreq = (b.recurrenceFrequency === 'weekly' || b.recurrenceFrequency === 'biweekly') ? b.recurrenceFrequency : 'none';
  const dryRun = b.dryRun === true;
  const reqItems = Array.isArray(b.items) ? b.items : [];
  if (!reqItems.length) return json(400, { ok: false, error: 'Select at least one item to order' });

  let drop;
  let dropItems;
  try {
    const drops = await sbReq(ctx, 'producer_drops?id=eq.' + dropId + '&select=*&limit=1');
    drop = Array.isArray(drops) && drops[0];
    if (!drop) return json(404, { ok: false, error: 'Drop not found' });
    dropItems = await sbReq(ctx, 'producer_drop_items?drop_id=eq.' + dropId + '&select=*');
    if (!Array.isArray(dropItems)) dropItems = [];
  } catch (e) {
    if (e.missingTable) return json(503, { ok: false, setupRequired: true, error: MISSING_TABLE_MSG });
    throw e;
  }

  const winState = computeDropWindowState(drop);
  if (!winState.canOrder) {
    const msg = winState.reason === 'not_open_yet'
      ? 'This drop has not opened for orders yet. Subscribe above to be notified when it opens.'
      : 'Ordering for this drop is closed. Subscribe above for the next drop!';
    return json(409, { ok: false, error: msg, reason: winState.reason });
  }

  const windows = Array.isArray(drop.pickup_windows) ? drop.pickup_windows : [];
  const winIdx = Number.isInteger(Number(b.pickupWindowIndex)) ? Number(b.pickupWindowIndex) : 0;
  const chosenWin = windows[winIdx] || windows[0];
  if (!chosenWin) return json(400, { ok: false, error: 'Please choose a pickup location and window' });

  const itemMap = {};
  dropItems.forEach(it => { itemMap[it.id] = it; });

  const lineItems = [];
  let total = 0;
  for (const r of reqItems) {
    const itemId = parseUuid(r && r.dropItemId);
    const qty = Math.floor(Number(r && r.qty) || 0);
    if (!itemId || qty <= 0) continue;
    const item = itemMap[itemId];
    if (!item) return json(400, { ok: false, error: 'One of the selected items is no longer in this drop' });
    const remaining = Math.max(0, Number(item.batch_qty || 0) - Number(item.ordered_qty || 0));
    if (remaining <= 0) {
      return json(409, { ok: false, soldOut: true, itemId, error: item.product_name + ' is sold out for this drop.' });
    }
    if (qty > remaining) {
      return json(409, { ok: false, soldOut: true, itemId, remaining, error: 'Only ' + remaining + ' left of ' + item.product_name + '.' });
    }
    const price = Number(item.unit_price || 0);
    lineItems.push({
      drop_item_id: item.id,
      product_id: item.product_id,
      name: item.product_name,
      qty,
      price,
      prev_ordered_qty: Number(item.ordered_qty || 0)
    });
    total += qty * price;
  }

  if (!lineItems.length) return json(400, { ok: false, error: 'Select at least one item with quantity greater than 0' });

  const windowLabel = formatWindowLabel(chosenWin);
  if (dryRun) {
    return json(200, {
      ok: true,
      dryRun: true,
      dropId,
      pickupWindow: windowLabel,
      items: lineItems.map(l => ({ name: l.name, qty: l.qty, price: l.price })),
      total: Number(total.toFixed(2)),
      recurrenceFrequency: recFreq
    });
  }

  // Reserve batch quantities atomically with optimistic concurrency check
  const reserved = [];
  for (const li of lineItems) {
    const newQty = li.prev_ordered_qty + li.qty;
    const updated = await sbReq(
      ctx,
      'producer_drop_items?id=eq.' + li.drop_item_id + '&ordered_qty=eq.' + li.prev_ordered_qty,
      {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ ordered_qty: newQty })
      }
    );
    if (!Array.isArray(updated) || !updated.length) {
      // Roll back earlier reservations
      for (const prev of reserved) {
        await sbReq(ctx, 'producer_drop_items?id=eq.' + prev.drop_item_id, {
          method: 'PATCH',
          body: JSON.stringify({ ordered_qty: prev.prev_ordered_qty })
        }).catch(() => {});
      }
      return json(409, { ok: false, soldOut: true, error: li.name + ' was just claimed by another shopper. Refresh to see remaining quantities.' });
    }
    reserved.push(li);
  }

  const orderNum = 'DRP-' + Date.now().toString(36).toUpperCase();
  const orderPayload = {
    order_number: orderNum,
    vendor_id: drop.vendor_id,
    location_id: chosenWin.location_id || null,
    customer_name: customerName,
    ...(caller.customerId ? { customer_id: caller.customerId } : {}),
    customer_email: email,
    customer_phone: phone || null,
    requested_pickup_date: chosenWin.pickup_date || null,
    status: 'pending',
    total: Number(total.toFixed(2)),
    notes: notes || null,
    drop_id: drop.id,
    pickup_window_label: windowLabel,
    drop_items_json: lineItems.map(l => ({ drop_item_id: l.drop_item_id, product_id: l.product_id, name: l.name, qty: l.qty, price: l.price })),
    recurrence_frequency: recFreq,
    recurrence_active: recFreq !== 'none'
  };

  let createdOrder;
  try {
    const rows = await sbReq(ctx, 'predelivery_orders', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(orderPayload)
    });
    createdOrder = Array.isArray(rows) && rows[0];
  } catch (e) {
    // Fallback if recurrence columns are not yet present in Supabase
    const msg = String((e.data && JSON.stringify(e.data)) || e.message || '').toLowerCase();
    if (/recurrence_|parent_order_id|next_order_created/.test(msg)) {
      const stripped = Object.assign({}, orderPayload);
      delete stripped.recurrence_frequency;
      delete stripped.recurrence_active;
      const rows = await sbReq(ctx, 'predelivery_orders', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify(stripped)
      });
      createdOrder = Array.isArray(rows) && rows[0];
    } else {
      for (const prev of reserved) {
        await sbReq(ctx, 'producer_drop_items?id=eq.' + prev.drop_item_id, {
          method: 'PATCH',
          body: JSON.stringify({ ordered_qty: prev.prev_ordered_qty })
        }).catch(() => {});
      }
      throw e;
    }
  }

  // Also write predelivery_order_items so producer.html viewOrder displays every line item
  if (createdOrder && createdOrder.id) {
    const itemRows = lineItems
      .filter(l => l.product_id)
      .map(l => ({
        order_id: createdOrder.id,
        product_id: l.product_id,
        inventory: l.qty,
        unit_price: l.price
      }));
    if (itemRows.length) {
      await sbReq(ctx, 'predelivery_order_items', {
        method: 'POST',
        body: JSON.stringify(itemRows)
      }).catch(() => {});
    }
  }

  // Optionally subscribe customer to future drops if they checked the box
  if (b.subscribeToDrops === true) {
    await subscribe(event, {
      vendorId: drop.vendor_id,
      customerName,
      customerEmail: email,
      customerPhone: phone,
      source: 'drop_order'
    }, ctx).catch(() => {});
  }

  // Send standard confirmation emails (no auto-charge)
  const vendors = await sbReq(ctx, 'vendors?id=eq.' + drop.vendor_id + '&select=name,email&limit=1').catch(() => []);
  const vendor = Array.isArray(vendors) && vendors[0] ? vendors[0] : { name: 'Producer' };
  const itemsSummaryHtml = lineItems.map(l => '<li>' + esc(l.name) + ' &times; ' + l.qty + ' ($' + (l.qty * l.price).toFixed(2) + ')</li>').join('');
  const itemsSummaryText = lineItems.map(l => '- ' + l.name + ' x' + l.qty + ' ($' + (l.qty * l.price).toFixed(2) + ')').join('\n');

  await sendEmail(
    email,
    'Drop Order ' + orderNum + ' Submitted — ' + vendor.name,
    '<p>Hi ' + esc(customerName) + ',</p>' +
    '<p>Your order for <strong>' + esc(drop.title) + '</strong> from <strong>' + esc(vendor.name) + '</strong> has been submitted and is awaiting producer confirmation.</p>' +
    '<p><strong>Order #:</strong> ' + esc(orderNum) + '<br><strong>Pickup:</strong> ' + esc(windowLabel) + '<br><strong>Estimated Total:</strong> $' + total.toFixed(2) + '</p>' +
    '<ul>' + itemsSummaryHtml + '</ul>' +
    (notes ? '<p><strong>Your Notes:</strong> ' + esc(notes) + '</p>' : '') +
    '<p>No card has been charged yet. ' + esc(vendor.name) + ' will confirm your order and send you an email or text link to confirm and process payment.</p>',
    'Hi ' + customerName + ',\n\nYour order for ' + drop.title + ' from ' + vendor.name + ' (' + orderNum + ') is submitted.\nPickup: ' + windowLabel + '\nTotal: $' + total.toFixed(2) + '\n\nItems:\n' + itemsSummaryText + '\n\nNo card has been charged yet. The producer will confirm your order and send your payment link.'
  ).catch(() => {});

  if (vendor.email) {
    await sendEmail(
      vendor.email,
      'New Drop Order ' + orderNum + ' — ' + drop.title,
      '<p>You have a new drop order for <strong>' + esc(drop.title) + '</strong>.</p>' +
      '<p><strong>Order #:</strong> ' + esc(orderNum) + '<br><strong>Customer:</strong> ' + esc(customerName) + ' (' + esc(email) + (phone ? ' · ' + esc(phone) : '') + ')<br><strong>Pickup:</strong> ' + esc(windowLabel) + '<br><strong>Total:</strong> $' + total.toFixed(2) + '</p>' +
      '<ul>' + itemsSummaryHtml + '</ul>' +
      (notes ? '<p><strong>Customer Notes:</strong> ' + esc(notes) + '</p>' : '') +
      '<p>Open your Prep List or Pre-Delivery Orders in Farm Fresh Montana to confirm.</p>',
      'New drop order ' + orderNum + ' from ' + customerName + ' for ' + drop.title + '. Pickup: ' + windowLabel + '. Total: $' + total.toFixed(2)
    ).catch(() => {});
  }

  return json(200, {
    ok: true,
    orderNumber: orderNum,
    orderId: createdOrder ? createdOrder.id : null,
    pickupWindow: windowLabel,
    total: Number(total.toFixed(2)),
    message: 'Order ' + orderNum + ' submitted! No card was charged today — ' + vendor.name + ' will confirm and send your payment link.'
  });
}

// ---- PRODUCER: list_drops ----
async function listDrops(event, b, ctx) {
  const caller = await verifyCaller(event, ctx);
  if (!caller.ok) return json(caller.status, { ok: false, error: caller.error });
  const vendorId = resolveVendorId(caller, b.vendorId);
  if (!vendorId) return json(400, { ok: false, error: 'Producer id is required' });

  const vendors = await sbReq(ctx, 'vendors?id=eq.' + vendorId + '&select=id,name,email,phone&limit=1');
  const vendor = Array.isArray(vendors) && vendors[0] ? vendors[0] : { id: vendorId, name: 'Producer' };

  try {
    const [drops, subs] = await Promise.all([
      sbReq(ctx, 'producer_drops?vendor_id=eq.' + vendorId + '&select=*&order=created_at.desc&limit=50'),
      sbReq(ctx, 'producer_subscribers?vendor_id=eq.' + vendorId + '&subscribed=eq.true&select=id,customer_name,customer_email,customer_phone,source,created_at&order=created_at.desc&limit=1000')
    ]);
    const dropList = Array.isArray(drops) ? drops : [];
    const dropIds = dropList.map(d => d.id);

    let allItems = [];
    let allOrders = [];
    if (dropIds.length) {
      const inList = '(' + dropIds.join(',') + ')';
      [allItems, allOrders] = await Promise.all([
        sbReq(ctx, 'producer_drop_items?drop_id=in.' + inList + '&select=*&order=sort_order.asc,created_at.asc'),
        sbReq(ctx, 'predelivery_orders?drop_id=in.' + inList + '&select=id,drop_id,status,total,requested_pickup_date&limit=2000').catch(() => [])
      ]);
    }

    const itemsByDrop = {};
    (Array.isArray(allItems) ? allItems : []).forEach(it => {
      if (!itemsByDrop[it.drop_id]) itemsByDrop[it.drop_id] = [];
      itemsByDrop[it.drop_id].push(it);
    });
    const ordersByDrop = {};
    (Array.isArray(allOrders) ? allOrders : []).forEach(o => {
      if ((o.status || '').toLowerCase() === 'cancelled') return;
      if (!ordersByDrop[o.drop_id]) ordersByDrop[o.drop_id] = [];
      ordersByDrop[o.drop_id].push(o);
    });

    const enriched = dropList.map(d => {
      const items = itemsByDrop[d.id] || [];
      const orders = ordersByDrop[d.id] || [];
      const totalBatch = items.reduce((s, i) => s + Number(i.batch_qty || 0), 0);
      const totalOrdered = items.reduce((s, i) => s + Number(i.ordered_qty || 0), 0);
      const totalPrepped = items.reduce((s, i) => s + Number(i.prepped_qty || 0), 0);
      const totalRevenue = orders.reduce((s, o) => s + Number(o.total || 0), 0);
      return Object.assign({}, d, {
        items,
        orderCount: orders.length,
        totalBatch,
        totalOrdered,
        totalPrepped,
        totalRevenue: Number(totalRevenue.toFixed(2)),
        windowState: computeDropWindowState(d)
      });
    });

    const subList = Array.isArray(subs) ? subs : [];
    const smsCount = subList.filter(s => !!s.customer_phone).length;
    const emailCount = subList.filter(s => !!s.customer_email).length;

    return json(200, {
      ok: true,
      tableReady: true,
      vendor,
      storefrontUrl: SITE_BASE_URL + '/producer-public.html?id=' + vendorId,
      drops: enriched,
      subscriberStats: { total: subList.length, sms: smsCount, email: emailCount },
      subscribers: subList
    });
  } catch (e) {
    if (e.missingTable) {
      return json(200, {
        ok: true,
        tableReady: false,
        setupMessage: MISSING_TABLE_MSG,
        vendor,
        storefrontUrl: SITE_BASE_URL + '/producer-public.html?id=' + vendorId,
        drops: [],
        subscriberStats: { total: 0, sms: 0, email: 0 },
        subscribers: []
      });
    }
    throw e;
  }
}

// ---- PRODUCER: save_drop ----
async function saveDrop(event, b, ctx) {
  const caller = await verifyCaller(event, ctx);
  if (!caller.ok) return json(caller.status, { ok: false, error: caller.error });
  const vendorId = resolveVendorId(caller, b.vendorId);
  if (!vendorId) return json(400, { ok: false, error: 'Producer id is required' });

  const title = clean(b.title, 120);
  if (!title) return json(400, { ok: false, error: 'Please enter a drop title' });
  const subtitle = clean(b.subtitle, 400);
  const allowedStatuses = ['draft', 'scheduled', 'open', 'closed', 'completed'];
  const status = allowedStatuses.includes(b.status) ? b.status : 'open';
  const ordersOpenAt = b.ordersOpenAt ? new Date(b.ordersOpenAt).toISOString() : null;
  const ordersCloseAt = b.ordersCloseAt ? new Date(b.ordersCloseAt).toISOString() : null;
  const pickupWindows = normalizePickupWindows(b.pickupWindows);
  if (!pickupWindows.length) return json(400, { ok: false, error: 'Add at least one drop-off location and pickup date/time window' });

  const rawItems = Array.isArray(b.items) ? b.items : [];
  const items = [];
  for (let i = 0; i < rawItems.length; i++) {
    const it = rawItems[i];
    const prodId = parseIntId(it && it.product_id);
    const name = clean(it && it.product_name, 120);
    const price = Math.max(0, Number(it && it.unit_price) || 0);
    const batchQty = Math.max(1, Math.floor(Number(it && it.batch_qty) || 0));
    if (!name) continue;
    items.push({
      id: parseUuid(it && it.id),
      product_id: prodId,
      product_name: name,
      unit_price: Number(price.toFixed(2)),
      batch_qty: batchQty,
      sort_order: i
    });
  }
  if (!items.length) return json(400, { ok: false, error: 'Select at least one menu item with a batch quantity' });

  const dropId = parseUuid(b.dropId);
  try {
    let savedDrop;
    if (dropId) {
      const existing = await sbReq(ctx, 'producer_drops?id=eq.' + dropId + '&vendor_id=eq.' + vendorId + '&select=id&limit=1');
      if (!Array.isArray(existing) || !existing.length) return json(404, { ok: false, error: 'Drop not found' });

      const updated = await sbReq(ctx, 'producer_drops?id=eq.' + dropId, {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({
          title,
          subtitle: subtitle || null,
          status,
          orders_open_at: ordersOpenAt,
          orders_close_at: ordersCloseAt,
          pickup_windows: pickupWindows,
          updated_at: new Date().toISOString()
        })
      });
      savedDrop = Array.isArray(updated) && updated[0];

      // Preserve ordered_qty & prepped_qty on existing items
      const oldItems = await sbReq(ctx, 'producer_drop_items?drop_id=eq.' + dropId + '&select=*');
      const oldById = {};
      (Array.isArray(oldItems) ? oldItems : []).forEach(o => { oldById[o.id] = o; });
      const keepIds = new Set();

      for (const it of items) {
        if (it.id && oldById[it.id]) {
          keepIds.add(it.id);
          await sbReq(ctx, 'producer_drop_items?id=eq.' + it.id, {
            method: 'PATCH',
            body: JSON.stringify({
              product_id: it.product_id,
              product_name: it.product_name,
              unit_price: it.unit_price,
              batch_qty: Math.max(it.batch_qty, Number(oldById[it.id].ordered_qty || 0)),
              sort_order: it.sort_order
            })
          });
        } else {
          await sbReq(ctx, 'producer_drop_items', {
            method: 'POST',
            body: JSON.stringify({
              drop_id: dropId,
              product_id: it.product_id,
              product_name: it.product_name,
              unit_price: it.unit_price,
              batch_qty: it.batch_qty,
              ordered_qty: 0,
              prepped_qty: 0,
              sort_order: it.sort_order
            })
          });
        }
      }
      for (const old of (Array.isArray(oldItems) ? oldItems : [])) {
        if (!keepIds.has(old.id) && Number(old.ordered_qty || 0) === 0) {
          await sbReq(ctx, 'producer_drop_items?id=eq.' + old.id, { method: 'DELETE' }).catch(() => {});
        }
      }
    } else {
      const inserted = await sbReq(ctx, 'producer_drops', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({
          vendor_id: vendorId,
          title,
          subtitle: subtitle || null,
          status,
          orders_open_at: ordersOpenAt,
          orders_close_at: ordersCloseAt,
          pickup_windows: pickupWindows
        })
      });
      savedDrop = Array.isArray(inserted) && inserted[0];
      if (!savedDrop) return json(502, { ok: false, error: 'Could not create drop' });

      await sbReq(ctx, 'producer_drop_items', {
        method: 'POST',
        body: JSON.stringify(items.map(it => ({
          drop_id: savedDrop.id,
          product_id: it.product_id,
          product_name: it.product_name,
          unit_price: it.unit_price,
          batch_qty: it.batch_qty,
          ordered_qty: 0,
          prepped_qty: 0,
          sort_order: it.sort_order
        })))
      });
    }

    const finalItems = await sbReq(ctx, 'producer_drop_items?drop_id=eq.' + savedDrop.id + '&select=*&order=sort_order.asc');
    return json(200, {
      ok: true,
      drop: Object.assign({}, savedDrop, { items: Array.isArray(finalItems) ? finalItems : [] }),
      storefrontUrl: SITE_BASE_URL + '/producer-public.html?id=' + vendorId + '&drop=' + savedDrop.id
    });
  } catch (e) {
    if (e.missingTable) return json(503, { ok: false, setupRequired: true, error: MISSING_TABLE_MSG });
    throw e;
  }
}

// ---- PRODUCER: update_drop_status ----
async function updateDropStatus(event, b, ctx) {
  const caller = await verifyCaller(event, ctx);
  if (!caller.ok) return json(caller.status, { ok: false, error: caller.error });
  const vendorId = resolveVendorId(caller, b.vendorId);
  const dropId = parseUuid(b.dropId);
  const allowedStatuses = ['draft', 'scheduled', 'open', 'closed', 'completed'];
  if (!dropId || !allowedStatuses.includes(b.status)) return json(400, { ok: false, error: 'Valid dropId and status are required' });

  const filter = caller.role === 'admin' ? ('id=eq.' + dropId) : ('id=eq.' + dropId + '&vendor_id=eq.' + vendorId);
  const updated = await sbReq(ctx, 'producer_drops?' + filter, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ status: b.status, updated_at: new Date().toISOString() })
  });
  if (!Array.isArray(updated) || !updated.length) return json(404, { ok: false, error: 'Drop not found' });
  return json(200, { ok: true, drop: updated[0] });
}

// ---- PRODUCER: duplicate_drop (+1 Week) ----
async function duplicateDrop(event, b, ctx) {
  const caller = await verifyCaller(event, ctx);
  if (!caller.ok) return json(caller.status, { ok: false, error: caller.error });
  const vendorId = resolveVendorId(caller, b.vendorId);
  const dropId = parseUuid(b.dropId);
  if (!dropId) return json(400, { ok: false, error: 'Valid dropId is required' });

  const filter = caller.role === 'admin' ? ('id=eq.' + dropId) : ('id=eq.' + dropId + '&vendor_id=eq.' + vendorId);
  const rows = await sbReq(ctx, 'producer_drops?' + filter + '&select=*&limit=1');
  const src = Array.isArray(rows) && rows[0];
  if (!src) return json(404, { ok: false, error: 'Drop not found' });

  const srcItems = await sbReq(ctx, 'producer_drop_items?drop_id=eq.' + src.id + '&select=*&order=sort_order.asc');
  const shiftedWindows = (Array.isArray(src.pickup_windows) ? src.pickup_windows : []).map(w => Object.assign({}, w, {
    pickup_date: shiftDateStr(w.pickup_date, 7)
  }));

  const newStatus = b.openImmediately === true ? 'open' : 'scheduled';
  const inserted = await sbReq(ctx, 'producer_drops', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({
      vendor_id: src.vendor_id,
      title: src.title,
      subtitle: src.subtitle,
      status: newStatus,
      orders_open_at: shiftIso(src.orders_open_at, 7),
      orders_close_at: shiftIso(src.orders_close_at, 7),
      pickup_windows: shiftedWindows,
      duplicated_from_id: src.id
    })
  });
  const created = Array.isArray(inserted) && inserted[0];
  if (!created) return json(502, { ok: false, error: 'Could not duplicate drop' });

  const newItems = (Array.isArray(srcItems) ? srcItems : []).map((it, idx) => ({
    drop_id: created.id,
    product_id: it.product_id,
    product_name: it.product_name,
    unit_price: it.unit_price,
    batch_qty: it.batch_qty,
    ordered_qty: 0,
    prepped_qty: 0,
    sort_order: idx
  }));
  let savedItems = [];
  if (newItems.length) {
    savedItems = await sbReq(ctx, 'producer_drop_items', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(newItems)
    });
  }

  return json(200, {
    ok: true,
    drop: Object.assign({}, created, { items: Array.isArray(savedItems) ? savedItems : [] }),
    message: 'Duplicated "' + src.title + '" for +1 week (' + (shiftedWindows[0] ? formatDateNice(shiftedWindows[0].pickup_date) : 'next week') + ')!'
  });
}

// ---- PRODUCER: get_prep_list ----
async function getPrepList(event, b, ctx) {
  const caller = await verifyCaller(event, ctx);
  if (!caller.ok) return json(caller.status, { ok: false, error: caller.error });
  const vendorId = resolveVendorId(caller, b.vendorId);
  const dropId = parseUuid(b.dropId);
  if (!dropId) return json(400, { ok: false, error: 'Valid dropId is required' });

  const filter = caller.role === 'admin' ? ('id=eq.' + dropId) : ('id=eq.' + dropId + '&vendor_id=eq.' + vendorId);
  const drops = await sbReq(ctx, 'producer_drops?' + filter + '&select=*&limit=1');
  const drop = Array.isArray(drops) && drops[0];
  if (!drop) return json(404, { ok: false, error: 'Drop not found' });

  const [items, orders] = await Promise.all([
    sbReq(ctx, 'producer_drop_items?drop_id=eq.' + drop.id + '&select=*&order=sort_order.asc,created_at.asc'),
    sbReq(ctx, 'predelivery_orders?drop_id=eq.' + drop.id + '&select=id,order_number,customer_name,customer_email,customer_phone,status,total,notes,requested_pickup_date,pickup_window_label,drop_items_json,created_at&order=created_at.asc&limit=500').catch(() => [])
  ]);

  const activeOrders = (Array.isArray(orders) ? orders : []).filter(o => (o.status || '').toLowerCase() !== 'cancelled');
  const orderedByItem = {};
  activeOrders.forEach(o => {
    const arr = Array.isArray(o.drop_items_json) ? o.drop_items_json : [];
    arr.forEach(li => {
      if (li && li.drop_item_id) {
        orderedByItem[li.drop_item_id] = (orderedByItem[li.drop_item_id] || 0) + (Number(li.qty) || 0);
      }
    });
  });

  const prepItems = (Array.isArray(items) ? items : []).map(it => {
    const computedOrdered = orderedByItem[it.id] != null ? orderedByItem[it.id] : Number(it.ordered_qty || 0);
    return Object.assign({}, it, {
      to_prep_qty: computedOrdered,
      prepped_qty: Math.min(Number(it.prepped_qty || 0), Math.max(computedOrdered, Number(it.batch_qty || 0)))
    });
  });

  return json(200, {
    ok: true,
    drop,
    items: prepItems,
    orders: activeOrders
  });
}

// ---- PRODUCER: update_prep_qty ----
async function updatePrepQty(event, b, ctx) {
  const caller = await verifyCaller(event, ctx);
  if (!caller.ok) return json(caller.status, { ok: false, error: caller.error });
  const vendorId = resolveVendorId(caller, b.vendorId);
  const itemId = parseUuid(b.dropItemId);
  if (!itemId) return json(400, { ok: false, error: 'Valid dropItemId is required' });

  const items = await sbReq(ctx, 'producer_drop_items?id=eq.' + itemId + '&select=*&limit=1');
  const item = Array.isArray(items) && items[0];
  if (!item) return json(404, { ok: false, error: 'Drop item not found' });

  const filter = caller.role === 'admin' ? ('id=eq.' + item.drop_id) : ('id=eq.' + item.drop_id + '&vendor_id=eq.' + vendorId);
  const drops = await sbReq(ctx, 'producer_drops?' + filter + '&select=id&limit=1');
  if (!Array.isArray(drops) || !drops.length) return json(403, { ok: false, error: 'Not authorized for this drop' });

  const maxCap = Math.max(Number(item.ordered_qty || 0), Number(item.batch_qty || 0), 0);
  const nextQty = Math.max(0, Math.min(maxCap, Math.floor(Number(b.preppedQty) || 0)));

  const updated = await sbReq(ctx, 'producer_drop_items?id=eq.' + itemId, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ prepped_qty: nextQty })
  });
  return json(200, { ok: true, item: Array.isArray(updated) && updated[0] ? updated[0] : Object.assign({}, item, { prepped_qty: nextQty }) });
}

// ---- PRODUCER: launch_drop (One-Tap SMS + Email to subscribers) ----
async function launchDrop(event, b, ctx) {
  const caller = await verifyCaller(event, ctx);
  if (!caller.ok) return json(caller.status, { ok: false, error: caller.error });
  const vendorId = resolveVendorId(caller, b.vendorId);
  const dropId = parseUuid(b.dropId);
  if (!dropId) return json(400, { ok: false, error: 'Valid dropId is required' });

  const filter = caller.role === 'admin' ? ('id=eq.' + dropId) : ('id=eq.' + dropId + '&vendor_id=eq.' + vendorId);
  const drops = await sbReq(ctx, 'producer_drops?' + filter + '&select=*&limit=1');
  const drop = Array.isArray(drops) && drops[0];
  if (!drop) return json(404, { ok: false, error: 'Drop not found' });

  const [vendors, items, subs] = await Promise.all([
    sbReq(ctx, 'vendors?id=eq.' + drop.vendor_id + '&select=id,name&limit=1'),
    sbReq(ctx, 'producer_drop_items?drop_id=eq.' + drop.id + '&select=product_name,unit_price,batch_qty,ordered_qty&order=sort_order.asc'),
    sbReq(ctx, 'producer_subscribers?vendor_id=eq.' + drop.vendor_id + '&subscribed=eq.true&select=id,customer_name,customer_email,customer_phone&limit=1000')
  ]);
  const vendorName = (Array.isArray(vendors) && vendors[0] && vendors[0].name) || 'Local Producer';
  const dropUrl = SITE_BASE_URL + '/producer-public.html?id=' + drop.vendor_id + '&drop=' + drop.id;
  const windows = Array.isArray(drop.pickup_windows) ? drop.pickup_windows : [];
  const winSummary = windows.map(formatWindowLabel).filter(Boolean).join(' | ');
  const customNote = clean(b.customMessage, 280);
  const menuPreview = (Array.isArray(items) ? items : []).slice(0, 6).map(i => i.product_name + ' ($' + Number(i.unit_price || 0).toFixed(2) + ')').join(', ');

  const smsText = vendorName + ' drop is OPEN: ' + drop.title + (winSummary ? ' — Pickup: ' + winSummary : '') + (customNote ? '. ' + customNote : '') + '. Order before batches sell out: ' + dropUrl + ' Reply STOP to opt out.';
  const emailSubject = vendorName + ' Drop Is Open: ' + drop.title;
  const emailHtml =
    '<div style="font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;max-width:520px;margin:0 auto;color:#2c2c2c">' +
    '<div style="background:#1B4D3E;color:#fff;padding:18px 20px;border-radius:10px 10px 0 0"><h2 style="margin:0;font-size:1.25rem">' + esc(vendorName) + ' — Drop Is Open!</h2></div>' +
    '<div style="background:#fff;border:1px solid #e5e7eb;border-top:none;padding:20px;border-radius:0 0 10px 10px">' +
    '<h3 style="margin:0 0 8px;color:#1B4D3E">' + esc(drop.title) + '</h3>' +
    (drop.subtitle ? '<p style="margin:0 0 12px;color:#4b5563">' + esc(drop.subtitle) + '</p>' : '') +
    (customNote ? '<p style="margin:0 0 12px;background:#f0f7f4;padding:10px 12px;border-radius:8px">' + esc(customNote) + '</p>' : '') +
    (winSummary ? '<p style="margin:0 0 10px"><strong>Pickup:</strong> ' + esc(winSummary) + '</p>' : '') +
    (menuPreview ? '<p style="margin:0 0 14px"><strong>On the menu:</strong> ' + esc(menuPreview) + '</p>' : '') +
    '<p style="margin:18px 0"><a href="' + esc(dropUrl) + '" style="display:inline-block;background:#1B4D3E;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600">Order Now Before Sold Out</a></p>' +
    '<p style="font-size:0.8rem;color:#6b7280;margin-top:18px">You received this because you subscribed to drop alerts from ' + esc(vendorName) + ' on Farm Fresh Montana.</p>' +
    '</div></div>';
  const emailText = vendorName + ' drop is open: ' + drop.title + '\nPickup: ' + winSummary + (menuPreview ? '\nMenu: ' + menuPreview : '') + '\nOrder now: ' + dropUrl;

  const subList = Array.isArray(subs) ? subs : [];
  const smsTargets = [...new Set(subList.map(s => normalizePhone(s.customer_phone)).filter(Boolean))];
  const emailTargets = [...new Set(subList.map(s => String(s.customer_email || '').trim().toLowerCase()).filter(validEmail))];

  if (b.dryRun === true) {
    return json(200, {
      ok: true,
      dryRun: true,
      dropId: drop.id,
      dropTitle: drop.title,
      recipientCounts: { subscribers: subList.length, sms: smsTargets.length, email: emailTargets.length },
      alreadyNotifiedAt: drop.launch_notified_at || null,
      preview: { smsText, emailSubject, dropUrl }
    });
  }

  // Test send mode: send ONLY to testTo email/phone, never to subscribers
  if (b.testTo && (b.testTo.email || b.testTo.phone)) {
    const testEmail = validEmail(clean(b.testTo.email, 254).toLowerCase()) ? clean(b.testTo.email, 254).toLowerCase() : '';
    const testPhone = normalizePhone(b.testTo.phone);
    if (!testEmail && !testPhone) return json(400, { ok: false, error: 'Enter a valid test email or 10-digit US phone number' });
    const results = {};
    if (testEmail) results.email = await sendEmail(testEmail, '[TEST] ' + emailSubject, emailHtml, emailText);
    if (testPhone) results.sms = await sendSms(testPhone, '[TEST] ' + smsText);
    return json(200, { ok: true, testMode: true, results });
  }

  let smsSent = 0, smsFailed = 0, emailSent = 0, emailFailed = 0;
  for (const phone of smsTargets) {
    const r = await sendSms(phone, smsText);
    if (r.ok) smsSent++; else smsFailed++;
  }
  for (const email of emailTargets) {
    const r = await sendEmail(email, emailSubject, emailHtml, emailText);
    if (r.ok) emailSent++; else emailFailed++;
  }

  const nowIso = new Date().toISOString();
  await sbReq(ctx, 'producer_drops?id=eq.' + drop.id, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'open', launch_notified_at: nowIso, updated_at: nowIso })
  }).catch(() => {});

  return json(200, {
    ok: true,
    launchNotifiedAt: nowIso,
    sent: { sms: smsSent, email: emailSent },
    failed: { sms: smsFailed, email: emailFailed },
    message: 'Drop launch sent: ' + smsSent + ' text(s) and ' + emailSent + ' email(s).'
  });
}

// ---- PRODUCER: send_pickup_reminder ("Send Tomorrow's Pickup Reminder") ----
async function sendPickupReminder(event, b, ctx) {
  const caller = await verifyCaller(event, ctx);
  if (!caller.ok) return json(caller.status, { ok: false, error: caller.error });
  const vendorId = resolveVendorId(caller, b.vendorId);
  const dropId = parseUuid(b.dropId);
  if (!dropId) return json(400, { ok: false, error: 'Valid dropId is required' });

  const filter = caller.role === 'admin' ? ('id=eq.' + dropId) : ('id=eq.' + dropId + '&vendor_id=eq.' + vendorId);
  const drops = await sbReq(ctx, 'producer_drops?' + filter + '&select=*&limit=1');
  const drop = Array.isArray(drops) && drops[0];
  if (!drop) return json(404, { ok: false, error: 'Drop not found' });

  const [vendors, orders] = await Promise.all([
    sbReq(ctx, 'vendors?id=eq.' + drop.vendor_id + '&select=id,name&limit=1'),
    sbReq(ctx, 'predelivery_orders?drop_id=eq.' + drop.id + '&select=id,order_number,customer_name,customer_email,customer_phone,status,requested_pickup_date,pickup_window_label,drop_items_json&limit=500').catch(() => [])
  ]);
  const vendorName = (Array.isArray(vendors) && vendors[0] && vendors[0].name) || 'Local Producer';
  const customNote = clean(b.customMessage, 240);

  const openOrders = (Array.isArray(orders) ? orders : []).filter(o => {
    const st = String(o.status || '').toLowerCase();
    return st !== 'cancelled' && st !== 'picked up';
  });

  const buildOrderMsg = (o) => {
    const win = o.pickup_window_label || (o.requested_pickup_date ? formatDateNice(o.requested_pickup_date) : 'your scheduled pickup window');
    const itemsList = Array.isArray(o.drop_items_json)
      ? o.drop_items_json.map(i => i.qty + 'x ' + i.name).join(', ')
      : '';
    const sms = 'Reminder from ' + vendorName + ': Your drop pickup is coming up (' + win + '). Order #' + (o.order_number || o.id) + (itemsList ? ' — ' + itemsList : '') + (customNote ? '. ' + customNote : '') + '. See you there!';
    const subject = 'Pickup Reminder: ' + vendorName + ' — ' + drop.title;
    const html =
      '<div style="font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;max-width:520px;margin:0 auto;color:#2c2c2c">' +
      '<div style="background:#1B4D3E;color:#fff;padding:16px 20px;border-radius:10px 10px 0 0"><h2 style="margin:0;font-size:1.15rem">Pickup Reminder — ' + esc(vendorName) + '</h2></div>' +
      '<div style="background:#fff;border:1px solid #e5e7eb;border-top:none;padding:20px;border-radius:0 0 10px 10px">' +
      '<p>Hi ' + esc(o.customer_name || 'there') + ',</p>' +
      '<p>Just a friendly reminder that your order for <strong>' + esc(drop.title) + '</strong> is ready for pickup soon:</p>' +
      '<p style="background:#f0f7f4;padding:12px;border-radius:8px"><strong>Pickup:</strong> ' + esc(win) + '<br><strong>Order #:</strong> ' + esc(o.order_number || o.id) + (itemsList ? '<br><strong>Items:</strong> ' + esc(itemsList) : '') + '</p>' +
      (customNote ? '<p>' + esc(customNote) + '</p>' : '') +
      '<p style="color:#4b5563;font-size:0.9rem">Thank you for supporting local Montana producers!</p>' +
      '</div></div>';
    return { sms, subject, html, text: sms };
  };

  const smsCount = openOrders.filter(o => !!normalizePhone(o.customer_phone)).length;
  const emailCount = openOrders.filter(o => validEmail(String(o.customer_email || '').trim().toLowerCase())).length;

  const sampleOrder = openOrders[0] || {
    order_number: 'DRP-SAMPLE',
    customer_name: 'Shopper',
    pickup_window_label: (Array.isArray(drop.pickup_windows) && drop.pickup_windows[0]) ? formatWindowLabel(drop.pickup_windows[0]) : 'Tomorrow'
  };
  const sampleMsg = buildOrderMsg(sampleOrder);

  if (b.dryRun === true) {
    return json(200, {
      ok: true,
      dryRun: true,
      dropId: drop.id,
      dropTitle: drop.title,
      recipientCounts: { orders: openOrders.length, sms: smsCount, email: emailCount },
      alreadyRemindedAt: drop.reminder_sent_at || null,
      preview: { smsText: sampleMsg.sms, emailSubject: sampleMsg.subject }
    });
  }

  if (b.testTo && (b.testTo.email || b.testTo.phone)) {
    const testEmail = validEmail(clean(b.testTo.email, 254).toLowerCase()) ? clean(b.testTo.email, 254).toLowerCase() : '';
    const testPhone = normalizePhone(b.testTo.phone);
    if (!testEmail && !testPhone) return json(400, { ok: false, error: 'Enter a valid test email or 10-digit US phone number' });
    const results = {};
    if (testEmail) results.email = await sendEmail(testEmail, '[TEST] ' + sampleMsg.subject, sampleMsg.html, sampleMsg.text);
    if (testPhone) results.sms = await sendSms(testPhone, '[TEST] ' + sampleMsg.sms);
    return json(200, { ok: true, testMode: true, results });
  }

  let smsSent = 0, smsFailed = 0, emailSent = 0, emailFailed = 0;
  for (const o of openOrders) {
    const msg = buildOrderMsg(o);
    const phone = normalizePhone(o.customer_phone);
    const email = String(o.customer_email || '').trim().toLowerCase();
    if (phone) {
      const r = await sendSms(phone, msg.sms);
      if (r.ok) smsSent++; else smsFailed++;
    }
    if (validEmail(email)) {
      const r = await sendEmail(email, msg.subject, msg.html, msg.text);
      if (r.ok) emailSent++; else emailFailed++;
    }
  }

  const nowIso = new Date().toISOString();
  await sbReq(ctx, 'producer_drops?id=eq.' + drop.id, {
    method: 'PATCH',
    body: JSON.stringify({ reminder_sent_at: nowIso, updated_at: nowIso })
  }).catch(() => {});

  return json(200, {
    ok: true,
    reminderSentAt: nowIso,
    orderCount: openOrders.length,
    sent: { sms: smsSent, email: emailSent },
    failed: { sms: smsFailed, email: emailFailed },
    message: 'Pickup reminders sent: ' + smsSent + ' text(s) and ' + emailSent + ' email(s) across ' + openOrders.length + ' open order(s).'
  });
}

// ---- HANDLER ----
exports.handler = async function (event) {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: CORS, body: '' };
  if (event.httpMethod !== 'POST') return json(405, { ok: false, error: 'Method not allowed' });

  let body;
  try { body = JSON.parse(event.body || '{}'); } catch (_) { return json(400, { ok: false, error: 'Invalid JSON body' }); }

  const ctx = sbCtx();
  if (!ctx.key) return json(503, { ok: false, error: 'Service is not configured' });

  const action = clean(body.action, 40);
  try {
    switch (action) {
      case 'public_storefront': return await publicStorefront(body, ctx);
      case 'subscribe': return await subscribe(event, body, ctx);
      case 'place_drop_order': return await placeDropOrder(event, body, ctx);
      case 'list_drops': return await listDrops(event, body, ctx);
      case 'save_drop': return await saveDrop(event, body, ctx);
      case 'update_drop_status': return await updateDropStatus(event, body, ctx);
      case 'duplicate_drop': return await duplicateDrop(event, body, ctx);
      case 'get_prep_list': return await getPrepList(event, body, ctx);
      case 'update_prep_qty': return await updatePrepQty(event, body, ctx);
      case 'launch_drop': return await launchDrop(event, body, ctx);
      case 'send_pickup_reminder': return await sendPickupReminder(event, body, ctx);
      default: return json(400, { ok: false, error: 'Unknown action: ' + action });
    }
  } catch (err) {
    if (err && err.missingTable) return json(503, { ok: false, setupRequired: true, error: MISSING_TABLE_MSG });
    return json(500, { ok: false, error: (err && err.message) || 'Unexpected error' });
  }
};
