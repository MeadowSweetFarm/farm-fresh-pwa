// Records a Location Checkout sale (cash or card) with the Supabase service key.
// Location Checkout runs on kiosks/tablets that are not signed in as the location,
// and sales / sale_items / cash_disbursements only allow admin or the matching
// location JWT, so the browser insert fails RLS. The writes happen here instead.
// Mirrors completeSale() / recordCardReturn() in location-checkout.html exactly:
// same columns, same 0.25% admin fee split, same disbursement statuses.

const DEFAULT_SUPABASE_URL = 'https://hypkxnzjljqlryxsixyp.supabase.co';

const json = (statusCode, body) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: JSON.stringify(body)
});
const fail = (statusCode, error) => json(statusCode, { ok: false, error });

const roundCents = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

// Same as calcAdminFeeSplit() in shared/config-mt.js
function adminSplit(gross, feePercent) {
  const g = Number(gross) || 0;
  let fp = (feePercent === null || feePercent === undefined || feePercent === '') ? 10 : Number(feePercent);
  if (!isFinite(fp)) fp = 10;
  const locationFee = roundCents(g * (fp / 100));
  const adminFeeTotal = roundCents(g * 0.0025);
  let adminFeeLocation = roundCents(locationFee * 0.0025);
  if (adminFeeLocation > adminFeeTotal) adminFeeLocation = adminFeeTotal;
  if (adminFeeLocation < 0) adminFeeLocation = 0;
  return {
    locationFee,
    adminFeeTotal,
    adminFeeLocation,
    adminFeeProducer: roundCents(adminFeeTotal - adminFeeLocation)
  };
}

function sb(ctx, path, opts = {}) {
  return fetch(ctx.url + '/rest/v1/' + path, {
    ...opts,
    headers: {
      apikey: ctx.key,
      Authorization: 'Bearer ' + ctx.key,
      'Content-Type': 'application/json',
      ...(opts.headers || {})
    }
  }).then(async r => {
    let data = null;
    try { data = await r.json(); } catch (e) { data = null; }
    return { ok: r.ok, status: r.status, data };
  }).catch(e => ({ ok: false, status: 0, data: { message: e.message } }));
}

function errText(res) {
  const d = res && res.data;
  if (!d || typeof d !== 'object') return '';
  return [d.message, d.details, d.hint, d.error].filter(Boolean).join(' ');
}

function missingColumn(res, col) {
  if (!res || res.ok || !res.data || typeof res.data !== 'object') return false;
  const code = String(res.data.code || '');
  const text = errText(res);
  if (!new RegExp(col, 'i').test(text)) return false;
  return res.status === 400 || code === '42703' || code === 'PGRST204' || /does not exist|could not find|schema cache/i.test(text);
}

function isMissingAdminFeeColumn(res) {
  return missingColumn(res, 'admin_fee');
}
function isMissingStripeSessionColumn(res) {
  if (!res || res.ok) return false;
  const code = String((res.data && res.data.code) || '');
  const text = errText(res);
  if (!/stripe_session_id/i.test(text)) return false;
  return code === '42703' || code === 'PGRST204' || /does not exist|could not find|schema cache/i.test(text);
}
function isDuplicateStripeSession(res) {
  if (!res || res.ok) return false;
  const code = String((res.data && res.data.code) || '');
  const text = res.data ? [res.data.message, res.data.details].filter(Boolean).join(' ') : '';
  if (code === '23505') return /stripe_session_id/i.test(text) || !text;
  return res.status === 409 && /stripe_session_id/i.test(text);
}

function stripAdminFee(body) {
  const copy = { ...body };
  delete copy.admin_fee; delete copy.admin_fee_producer; delete copy.admin_fee_location;
  return copy;
}

async function postWithAdminFeeFallback(ctx, path, body) {
  let res = await sb(ctx, path, { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(body) });
  if (!res.ok && isMissingAdminFeeColumn(res) && ('admin_fee' in body)) {
    res = await sb(ctx, path, { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(stripAdminFee(body)) });
  }
  return res;
}

async function findSaleByStripeSession(ctx, sessionId) {
  if (!sessionId) return { state: 'error' };
  const res = await sb(ctx, 'sales?select=id,stripe_session_id&stripe_session_id=eq.' + encodeURIComponent(sessionId) + '&limit=1');
  if (res.ok && Array.isArray(res.data)) {
    return res.data.length ? { state: 'found', saleId: res.data[0].id } : { state: 'none' };
  }
  if (isMissingStripeSessionColumn(res)) return { state: 'missing_column' };
  return { state: 'error', status: res.status };
}

async function insertCardSale(ctx, saleBody, sessionId) {
  if (sessionId) {
    const pre = await findSaleByStripeSession(ctx, sessionId);
    if (pre.state === 'found') return { alreadyRecorded: true, saleId: pre.saleId };
    if (pre.state !== 'missing_column') {
      const res = await postWithAdminFeeFallback(ctx, 'sales', { ...saleBody, stripe_session_id: sessionId });
      if (res.ok) return { sale: res.data };
      if (isDuplicateStripeSession(res)) {
        const again = await findSaleByStripeSession(ctx, sessionId);
        return { alreadyRecorded: true, saleId: again.saleId || null };
      }
      if (!isMissingStripeSessionColumn(res)) {
        return { error: errText(res) || ('sale could not be recorded (HTTP ' + res.status + ')') };
      }
    }
  }
  const res = await postWithAdminFeeFallback(ctx, 'sales', saleBody);
  if (!res.ok) return { error: errText(res) || 'sale could not be recorded' };
  return { sale: res.data };
}

async function feePercent(ctx, vid, locId) {
  let fp = 10;
  try {
    const pl = await sb(ctx, 'location_vendors?vendor_id=eq.' + encodeURIComponent(vid) + '&location_id=eq.' + encodeURIComponent(locId) + '&select=fee_percent');
    if (pl.ok && Array.isArray(pl.data) && pl.data.length > 0 && pl.data[0].fee_percent) fp = pl.data[0].fee_percent;
  } catch (e) {}
  return fp;
}

async function loadLocation(ctx, id) {
  let res = await sb(ctx, 'locations?id=eq.' + id + '&select=*&limit=1');
  if (!res.ok) return { error: errText(res) || ('location lookup failed (HTTP ' + res.status + ')') };
  if (!Array.isArray(res.data) || !res.data.length) return { missing: true };
  return { row: res.data[0] };
}

async function verifyStripePaid(sessionId) {
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeKey) return { ok: false, status: 500, error: 'Stripe not configured' };
  try {
    const r = await fetch('https://api.stripe.com/v1/checkout/sessions/' + encodeURIComponent(sessionId), {
      headers: { Authorization: 'Bearer ' + stripeKey }
    });
    let s = {};
    try { s = await r.json(); } catch (e) { s = {}; }
    if (!r.ok || s.error) return { ok: false, status: 400, error: (s.error && s.error.message) || 'Unable to verify Stripe session' };
    if (s.payment_status !== 'paid') return { ok: false, status: 402, error: 'Stripe payment is not paid (status: ' + (s.payment_status || 'unknown') + ')' };
    return { ok: true, session: s };
  } catch (e) {
    return { ok: false, status: 502, error: 'Stripe verification failed: ' + e.message };
  }
}

// Returns { productId: boolean } or null if the lookup failed.
// products.home_kitchen true/false wins; null or column missing inherits from vendors.producer_type.
const HOME_KITCHEN_TYPES = ['cottage_food', 'mlfca_homemade'];
async function lookupHomeKitchen(ctx, items) {
  try {
    const ids = [...new Set(items.map(i => Number(i.id)).filter(n => Number.isInteger(n) && n > 0))];
    if (!ids.length) return {};
    let res = await sb(ctx, 'products?id=in.(' + ids.join(',') + ')&select=id,vendor_id,home_kitchen');
    if (!res.ok && missingColumn(res, 'home_kitchen')) {
      res = await sb(ctx, 'products?id=in.(' + ids.join(',') + ')&select=id,vendor_id');
    }
    if (!res.ok || !Array.isArray(res.data)) return null;
    const vendorIds = [...new Set(res.data.map(p => Number(p.vendor_id)).filter(n => Number.isInteger(n) && n > 0))];
    const types = {};
    if (vendorIds.length) {
      const vr = await sb(ctx, 'vendors?id=in.(' + vendorIds.join(',') + ')&select=id,producer_type');
      if (vr.ok && Array.isArray(vr.data)) vr.data.forEach(v => { types[String(v.id)] = v.producer_type; });
    }
    const out = {};
    res.data.forEach(p => {
      const hk = p.home_kitchen;
      out[String(p.id)] = hk === true ? true : hk === false ? false : HOME_KITCHEN_TYPES.includes(String(types[String(p.vendor_id)] || ''));
    });
    return out;
  } catch (e) {
    return null;
  }
}

const SIGNIN_REQUIRED = 'Location Admin or System Admin sign-in required';

// Same JWT verification pattern as send-email.js / send-sms.js: ask Supabase Auth who the token belongs to,
// then read the role from app_metadata (set server-side by auth-login.js).
async function verifyCaller(event) {
  const h = event.headers || {};
  const auth = String(h.authorization || h.Authorization || '');
  const m = auth.match(/^Bearer\s+(.+)$/i);
  if (!m) return { ok: false, status: 401, error: SIGNIN_REQUIRED };
  const token = m[1].trim();
  const anon = process.env.SUPABASE_ANON_KEY || '';
  if (!token || token === anon || token.split('.').length !== 3) return { ok: false, status: 401, error: SIGNIN_REQUIRED };
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
    if (payload && payload.role === 'anon') return { ok: false, status: 401, error: SIGNIN_REQUIRED };
  } catch (_) {
    return { ok: false, status: 401, error: SIGNIN_REQUIRED };
  }
  const sbUrl = (process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, '');
  const sbKey = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!sbKey) return { ok: false, status: 500, error: 'Sale recording is not configured on the server (SUPABASE_SERVICE_KEY missing)' };
  let res;
  try {
    res = await fetch(sbUrl + '/auth/v1/user', { headers: { apikey: sbKey, Authorization: 'Bearer ' + token } });
  } catch (e) {
    return { ok: false, status: 502, error: 'Could not verify sign-in: ' + e.message };
  }
  if (!res.ok) return { ok: false, status: 401, error: SIGNIN_REQUIRED };
  const user = await res.json().catch(() => null);
  const meta = (user && user.app_metadata) || {};
  const role = String(meta.ffm_role || '').toLowerCase();
  if (role !== 'admin' && role !== 'location') return { ok: false, status: 403, error: SIGNIN_REQUIRED };
  return { ok: true, role, locationId: meta.ffm_location_id };
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return fail(405, 'Method not allowed');

  // Location Checkout requires a Location Admin or System Admin sign-in
  const caller = await verifyCaller(event);
  if (!caller.ok) return fail(caller.status, caller.error);

  let body;
  try {
    let raw = event.body || '{}';
    if (event.isBase64Encoded) raw = Buffer.from(raw, 'base64').toString('utf8');
    body = JSON.parse(raw);
  } catch (e) {
    return fail(400, 'Invalid JSON body');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return fail(400, 'Invalid request body');

  const locationId = Number(body.location_id);
  if (!Number.isInteger(locationId) || locationId <= 0) return fail(400, 'location_id must be a valid location');
  if (caller.role === 'location' && Number(caller.locationId) !== locationId) {
    return fail(403, 'This Location Admin can only record sales for their own location');
  }

  const method = body.payment_method;
  if (method !== 'cash' && method !== 'card') return fail(400, "payment_method must be 'cash' or 'card'");

  if (!Array.isArray(body.items) || body.items.length === 0) return fail(400, 'Cart is empty');
  const items = [];
  for (const it of body.items) {
    if (!it || typeof it !== 'object') return fail(400, 'Invalid cart item');
    const qty = Number(it.qty);
    const price = Number(it.price);
    if (!Number.isFinite(qty) || qty <= 0) return fail(400, 'Each item must have a positive quantity');
    if (!Number.isFinite(price) || price < 0) return fail(400, 'Each item must have a valid price');
    if (it.id === undefined || it.id === null || it.id === '') return fail(400, 'Each item must have a product id');
    items.push({
      id: it.id,
      qty,
      price,
      vendor_id: it.vendor_id,
      name: it.name,
      category: it.category,
      fee_pass_percent: it.fee_pass_percent
    });
  }


  const total = Number(body.total_amount);
  if (!Number.isFinite(total) || total < 0) return fail(400, 'total_amount must be a valid amount');

  let customerId = null;
  if (body.customer_id !== undefined && body.customer_id !== null && body.customer_id !== '') {
    const c = Number(body.customer_id);
    if (!Number.isInteger(c) || c <= 0) return fail(400, 'customer_id is invalid');
    customerId = c;
  }

  const sessionId = typeof body.stripe_session_id === 'string' ? body.stripe_session_id.trim() : '';
  if (method === 'card' && (!sessionId.startsWith('cs_') || sessionId.includes('{'))) {
    return fail(400, 'A valid Stripe session ID is required for card sales');
  }

  const serviceKey = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!serviceKey) return fail(500, 'Sale recording is not configured on the server (SUPABASE_SERVICE_KEY missing)');
  const ctx = { url: (process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, ''), key: serviceKey };

  // Home Kitchen Disclosure (MCA 50-49-203) is item-level. The acknowledgment is required only when
  // at least one item is a home-kitchen item. The flag is recomputed from the database
  // (products.home_kitchen, else the producer's vendors.producer_type) so it cannot be skipped by
  // omitting it; the register's own home_kitchen flag is also honored.
  const dbHomeKitchen = await lookupHomeKitchen(ctx, items);
  const hasHomeKitchen = items.some((i, idx) => {
    if (body.items[idx] && body.items[idx].home_kitchen === true) return true;
    return dbHomeKitchen ? dbHomeKitchen[String(i.id)] === true : false;
  });
  if (hasHomeKitchen && body.disclosure_acknowledged !== true) {
    return fail(400, 'Customer must acknowledge items marked with * were produced in a home kitchen (MCA 50-49-203)');
  }
  const disclosureAcknowledged = hasHomeKitchen && body.disclosure_acknowledged === true;

  try {
    const loc = await loadLocation(ctx, locationId);
    if (loc.error) return fail(500, loc.error);
    if (loc.missing) return fail(400, 'Location not found');
    const location = loc.row;
    if (Object.prototype.hasOwnProperty.call(location, 'active') && location.active === false) {
      return fail(403, 'This location is not active');
    }

    // Card: database duplicate check first, then confirm Stripe says paid
    let stripePaid = false;
    if (method === 'card') {
      const pre = await findSaleByStripeSession(ctx, sessionId);
      if (pre.state === 'found') return json(200, { ok: true, alreadyRecorded: true, saleId: pre.saleId });
      const v = await verifyStripePaid(sessionId);
      if (!v.ok) return fail(v.status, v.error);
      stripePaid = true;
    }

    // Location payment mode (column may not exist yet -> treat as 'both')
    const mode = Object.prototype.hasOwnProperty.call(location, 'payment_mode') ? String(location.payment_mode || 'both') : 'both';
    if (method === 'cash' && mode === 'card_only') return fail(403, 'This location accepts card payments only');
    if (method === 'card' && mode === 'cash_only' && !stripePaid) return fail(403, 'This location accepts cash payments only');

    // Group by producer (same as completeSale / recordCardReturn)
    const byProducer = {};
    for (const i of items) {
      const vid = i.vendor_id || 1;
      if (!byProducer[vid]) byProducer[vid] = { items: [], sub: 0 };
      byProducer[vid].items.push(i);
      byProducer[vid].sub += i.price * i.qty;
    }

    // Sale-level admin fee = sum of each producer's admin fee
    let adminFee = 0;
    const feePercents = {};
    for (const vid of Object.keys(byProducer)) {
      feePercents[vid] = await feePercent(ctx, vid, locationId);
      adminFee += adminSplit(byProducer[vid].sub, feePercents[vid]).adminFeeTotal;
    }
    adminFee = roundCents(adminFee);

    const saleBody = {
      total_amount: total,
      payment_method: method,
      location_id: locationId,
      disclosure_acknowledged: disclosureAcknowledged,
      disclosure_timestamp: disclosureAcknowledged ? new Date().toISOString() : null
    };
    if (customerId) saleBody.customer_id = customerId;
    saleBody.admin_fee = adminFee;

    let sale;
    if (method === 'card') {
      const ins = await insertCardSale(ctx, saleBody, sessionId);
      if (ins.alreadyRecorded) return json(200, { ok: true, alreadyRecorded: true, saleId: ins.saleId || null });
      if (ins.error) return fail(500, 'sale could not be recorded: ' + ins.error);
      sale = ins.sale;
    } else {
      const res = await postWithAdminFeeFallback(ctx, 'sales', saleBody);
      if (!res.ok) return fail(500, 'sale could not be recorded: ' + (errText(res) || ('HTTP ' + res.status)));
      sale = res.data;
    }
    if (!Array.isArray(sale) || !sale[0] || !sale[0].id) return fail(500, 'sale could not be recorded');
    const saleId = sale[0].id;
    const warnings = [];

    for (const vid of Object.keys(byProducer)) {
      const group = byProducer[vid];
      for (const i of group.items) {
        const r = await sb(ctx, 'sale_items', { method: 'POST', body: JSON.stringify({
          sale_id: saleId,
          product_id: i.id,
          vendor_id: method === 'cash' ? parseInt(vid) : vid,
          quantity: i.qty,
          unit_price: i.price,
          line_total: i.price * i.qty
        }) });
        if (!r.ok) warnings.push('sale_items: ' + (errText(r) || ('HTTP ' + r.status)));
      }

      const gross = group.sub;
      const split = adminSplit(gross, feePercents[vid]);
      const fee = split.locationFee;
      // Producer's share of processing fee. Card only: cash sales have NO processing fee.
      const pass = group.items[0]?.fee_pass_percent || 0;
      const producerFeeShare = method === 'card' ? roundCents(gross * 0.029 * (1 - pass / 100)) : 0;
      const net = roundCents(gross - fee - producerFeeShare - split.adminFeeProducer);

      const d = await postWithAdminFeeFallback(ctx, 'cash_disbursements', {
        sale_id: saleId,
        vendor_id: parseInt(vid),
        location_id: locationId,
        gross_amount: gross,
        location_fee: fee,
        net_amount: net,
        status: method === 'cash' ? 'open' : 'pending',
        product_fee_share: producerFeeShare,
        payment_method: method,
        admin_fee: split.adminFeeTotal,
        admin_fee_producer: split.adminFeeProducer,
        admin_fee_location: split.adminFeeLocation
      });
      if (!d.ok) warnings.push('cash_disbursements: ' + (errText(d) || ('HTTP ' + d.status)));

      try {
        const prodList = group.items.map(i => i.name + ' x' + i.qty).join(', ');
        const catList = [...new Set(group.items.map(i => i.category).filter(Boolean))].join(', ');
        await sb(ctx, 'market_registration_log', { method: 'POST', body: JSON.stringify({
          location_id: locationId,
          vendor_id: parseInt(vid),
          sale_date: new Date().toISOString().slice(0, 10),
          products_sold: prodList,
          product_categories: catList || 'Walk-In Market',
          notes: method === 'card' ? ('Card Sale #' + saleId) : ('Sale #' + saleId + ' (' + method + ')')
        }) });
      } catch (e) { /* non-fatal, same as location-checkout.html */ }
    }

    const out = { ok: true, alreadyRecorded: false, saleId, sale };
    if (warnings.length) out.warnings = warnings;
    return json(200, out);
  } catch (e) {
    return fail(500, e.message || 'sale could not be recorded');
  }
};
