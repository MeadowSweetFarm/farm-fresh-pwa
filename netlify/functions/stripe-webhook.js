const crypto = require('crypto');

const DEFAULT_SUPABASE_URL = 'https://hypkxnzjljqlryxsixyp.supabase.co';
const ADMIN_FEE_RATE = 0.0025;
const SIGNATURE_TOLERANCE_SEC = 300;

const roundCents = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

function calcAdminFeeSplit(gross, feePercent) {
  const g = Number(gross) || 0;
  let fp = (feePercent === null || feePercent === undefined || feePercent === '') ? 10 : Number(feePercent);
  if (!isFinite(fp)) fp = 10;
  const locationFee = roundCents(g * (fp / 100));
  const adminFeeTotal = roundCents(g * ADMIN_FEE_RATE);
  let adminFeeLocation = roundCents(locationFee * ADMIN_FEE_RATE);
  if (adminFeeLocation > adminFeeTotal) adminFeeLocation = adminFeeTotal;
  if (adminFeeLocation < 0) adminFeeLocation = 0;
  const adminFeeProducer = roundCents(adminFeeTotal - adminFeeLocation);
  return { locationFee, adminFeeTotal, adminFeeLocation, adminFeeProducer };
}

function verifyStripeSignature(rawBody, sigHeader, secret) {
  if (!sigHeader || typeof sigHeader !== 'string') return { ok: false, error: 'Missing stripe-signature header' };
  const parts = sigHeader.split(',').map(p => p.trim()).filter(Boolean);
  let timestamp = null;
  const v1Sigs = [];
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k === 't') timestamp = Number(v);
    if (k === 'v1' && /^[0-9a-f]{64}$/i.test(v)) v1Sigs.push(v.toLowerCase());
  }
  if (!timestamp || !Number.isFinite(timestamp) || !v1Sigs.length) {
    return { ok: false, error: 'Malformed stripe-signature header' };
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - timestamp) > SIGNATURE_TOLERANCE_SEC) {
    return { ok: false, error: 'Stripe webhook timestamp outside tolerance' };
  }
  const signedPayload = timestamp + '.' + rawBody;
  const expected = crypto.createHmac('sha256', secret).update(signedPayload, 'utf8').digest('hex');
  const expectedBuf = Buffer.from(expected, 'hex');
  for (const sig of v1Sigs) {
    const sigBuf = Buffer.from(sig, 'hex');
    if (sigBuf.length === expectedBuf.length && crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return { ok: true };
    }
  }
  return { ok: false, error: 'Invalid stripe-signature' };
}

async function sbSelect(sbUrl, sbKey, path) {
  const res = await fetch(sbUrl + '/rest/v1/' + path, {
    headers: {
      apikey: sbKey,
      Authorization: 'Bearer ' + sbKey,
      'Content-Type': 'application/json'
    }
  });
  const data = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, data };
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method not allowed' };
  }

  const stripeKey = process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const sbUrl = (process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, '');
  const sbKey = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';

  if (!stripeKey) {
    return { statusCode: 500, body: JSON.stringify({ error: 'Stripe not configured' }) };
  }
  if (!webhookSecret) {
    return { statusCode: 500, body: JSON.stringify({ error: 'STRIPE_WEBHOOK_SECRET not configured' }) };
  }
  if (!sbKey) {
    return { statusCode: 500, body: JSON.stringify({ error: 'Supabase service key not configured' }) };
  }

  const rawBody = event.isBase64Encoded
    ? Buffer.from(event.body || '', 'base64').toString('utf8')
    : String(event.body || '');

  const headers = event.headers || {};
  const sigHeader = headers['stripe-signature'] || headers['Stripe-Signature'] || '';
  const check = verifyStripeSignature(rawBody, sigHeader, webhookSecret);
  if (!check.ok) {
    return { statusCode: 400, body: JSON.stringify({ error: check.error }) };
  }

  try {
    const body = JSON.parse(rawBody);

    if (body.type !== 'checkout.session.completed') {
      return { statusCode: 200, body: JSON.stringify({ received: true, ignored: body.type || 'unknown' }) };
    }

    const session = (body.data && body.data.object) || {};
    const meta = session.metadata || {};
    const saleId = meta.sale_id;
    const locationId = meta.location_id;

    if (!saleId) {
      return { statusCode: 200, body: JSON.stringify({ received: true, note: 'No sale_id' }) };
    }

    const itemsRes = await sbSelect(sbUrl, sbKey, 'sale_items?sale_id=eq.' + encodeURIComponent(saleId) + '&select=vendor_id,line_total');
    const items = Array.isArray(itemsRes.data) ? itemsRes.data : [];
    if (!itemsRes.ok || !items.length) {
      return { statusCode: 200, body: JSON.stringify({ received: true, note: 'No items' }) };
    }

    const byVendor = {};
    items.forEach(i => {
      if (!byVendor[i.vendor_id]) byVendor[i.vendor_id] = 0;
      byVendor[i.vendor_id] += parseFloat(i.line_total) || 0;
    });

    let feePercent = 10;
    if (locationId) {
      const locRes = await sbSelect(sbUrl, sbKey, 'locations?id=eq.' + encodeURIComponent(locationId) + '&select=fee_percent&limit=1');
      const loc = Array.isArray(locRes.data) ? locRes.data[0] : null;
      if (loc && loc.fee_percent !== null && loc.fee_percent !== undefined) feePercent = loc.fee_percent;
    }

    const transfers = [];
    for (const [vendorId, gross] of Object.entries(byVendor)) {
      const vendRes = await sbSelect(sbUrl, sbKey, 'vendors?id=eq.' + encodeURIComponent(vendorId) + '&select=stripe_account,name&limit=1');
      const vendor = Array.isArray(vendRes.data) ? vendRes.data[0] : null;
      if (!vendor || !vendor.stripe_account) continue;

      const split = calcAdminFeeSplit(gross, feePercent);
      const fee = split.locationFee;
      const net = Math.round((gross - fee - split.adminFeeProducer) * 100);
      if (net <= 0) continue;

      const params = new URLSearchParams({
        amount: net.toString(),
        currency: 'usd',
        destination: vendor.stripe_account,
        'metadata[sale_id]': String(saleId),
        'metadata[vendor_id]': String(vendorId),
        'metadata[gross]': gross.toString(),
        'metadata[fee]': fee.toFixed(2),
        'metadata[admin_fee_producer]': split.adminFeeProducer.toFixed(2),
        'metadata[admin_fee_location]': split.adminFeeLocation.toFixed(2),
        'metadata[admin_fee_total]': split.adminFeeTotal.toFixed(2)
      });

      const res = await fetch('https://api.stripe.com/v1/transfers', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + stripeKey,
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: params.toString()
      });

      const data = await res.json().catch(() => ({}));
      if (data.id) {
        transfers.push({ vendor: vendor.name, amount: net / 100, transferId: data.id });
      }
    }

    return { statusCode: 200, body: JSON.stringify({ transfers }) };
  } catch (e) {
    console.error(e);
    return { statusCode: 500, body: JSON.stringify({ error: e.message }) };
  }
};
