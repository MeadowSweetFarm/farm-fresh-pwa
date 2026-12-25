const DEFAULT_SUPABASE_URL = 'https://hypkxnzjljqlryxsixyp.supabase.co';
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json'
};
const hits = new Map();

function json(statusCode, body) {
  return { statusCode, headers: CORS, body: JSON.stringify(body) };
}

function clientIp(event) {
  const h = event.headers || {};
  return h['x-nf-client-connection-ip'] || (h['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
}

function rateLimited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter(t => now - t < 15 * 60 * 1000);
  if (list.length >= 60) { hits.set(ip, list); return true; }
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return false;
}

function cleanOrderNum(v) {
  const s = String(v || '').trim();
  return /^[A-Za-z0-9_-]{3,64}$/.test(s) ? s : '';
}

function cleanToken(v) {
  const s = String(v || '').trim();
  return /^[A-Za-z0-9_-]{6,128}$/.test(s) ? s : '';
}

async function sbFetch(sbUrl, sbKey, path, opts) {
  const res = await fetch(sbUrl + '/rest/v1/' + path, Object.assign({}, opts || {}, {
    headers: Object.assign({
      apikey: sbKey,
      Authorization: 'Bearer ' + sbKey,
      'Content-Type': 'application/json'
    }, (opts && opts.headers) || {})
  }));
  const data = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, data };
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: CORS, body: '' };
  if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });
  if (rateLimited(clientIp(event))) return json(429, { error: 'Too many requests' });

  const sbUrl = (process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, '');
  const sbKey = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!sbKey) return json(500, { error: 'Supabase service key not configured' });

  let body;
  try { body = JSON.parse(event.body || '{}'); } catch (_) { return json(400, { error: 'Invalid JSON' }); }
  const action = String(body.action || '');

  try {
    if (action === 'get_preorder') {
      const orderNum = cleanOrderNum(body.order_number);
      if (!orderNum) return json(400, { error: 'Valid order_number required' });

      const r = await sbFetch(sbUrl, sbKey,
        'predelivery_orders?order_number=eq.' + encodeURIComponent(orderNum)
        + '&select=id,order_number,vendor_id,location_id,requested_pickup_date,confirmed_pickup_date,status,items,total,disclosure_acknowledged,stripe_session_id&limit=1'
      );
      const order = Array.isArray(r.data) ? r.data[0] : null;
      if (!r.ok || !order) return json(404, { error: 'Order not found' });

      let location = null;
      if (order.location_id) {
        const lr = await sbFetch(sbUrl, sbKey, 'locations?id=eq.' + encodeURIComponent(order.location_id) + '&select=id,name,address&limit=1');
        if (lr.ok && Array.isArray(lr.data) && lr.data[0]) location = lr.data[0];
      }
      const ir = await sbFetch(sbUrl, sbKey, 'predelivery_order_items?order_id=eq.' + encodeURIComponent(order.id) + '&select=*,products(name,category)');
      const orderItems = (ir.ok && Array.isArray(ir.data)) ? ir.data : [];
      return json(200, { ok: true, order, location, items: orderItems });
    }

    if (action === 'ack_preorder') {
      const orderNum = cleanOrderNum(body.order_number);
      const id = Number(body.id);
      if (!orderNum || !Number.isSafeInteger(id) || id <= 0) return json(400, { error: 'Valid order_number and id required' });

      const r = await sbFetch(sbUrl, sbKey,
        'predelivery_orders?id=eq.' + id + '&order_number=eq.' + encodeURIComponent(orderNum),
        {
          method: 'PATCH',
          headers: { Prefer: 'return=minimal' },
          body: JSON.stringify({
            disclosure_acknowledged: true,
            disclosure_timestamp: new Date().toISOString()
          })
        }
      );
      return json(r.ok ? 200 : 400, { ok: r.ok });
    }

    if (action === 'mark_preorder_paid') {
      const orderNum = cleanOrderNum(body.order_number);
      const id = Number(body.id);
      const sessionId = String(body.session_id || '').trim();
      if (!orderNum || !Number.isSafeInteger(id) || id <= 0 || !sessionId.startsWith('cs_')) {
        return json(400, { error: 'Valid order_number, id, and Stripe session_id required' });
      }

      const stripeKey = process.env.STRIPE_SECRET_KEY;
      if (!stripeKey) return json(500, { error: 'Stripe not configured' });

      const sRes = await fetch('https://api.stripe.com/v1/checkout/sessions/' + encodeURIComponent(sessionId), {
        headers: { Authorization: 'Bearer ' + stripeKey }
      });
      const session = await sRes.json().catch(() => null);
      if (!sRes.ok || !session || session.payment_status !== 'paid') {
        return json(400, { error: 'Stripe session is not paid' });
      }

      const r = await sbFetch(sbUrl, sbKey,
        'predelivery_orders?id=eq.' + id + '&order_number=eq.' + encodeURIComponent(orderNum),
        {
          method: 'PATCH',
          headers: { Prefer: 'return=minimal' },
          body: JSON.stringify({
            status: 'ready for delivery',
            paid_at: new Date().toISOString(),
            disclosure_acknowledged: true,
            disclosure_timestamp: new Date().toISOString(),
            stripe_session_id: sessionId
          })
        }
      );
      if (!r.ok) {
        // Fallback if stripe_session_id column has not been added yet
        const r2 = await sbFetch(sbUrl, sbKey,
          'predelivery_orders?id=eq.' + id + '&order_number=eq.' + encodeURIComponent(orderNum),
          {
            method: 'PATCH',
            headers: { Prefer: 'return=minimal' },
            body: JSON.stringify({
              status: 'ready for delivery',
              paid_at: new Date().toISOString(),
              disclosure_acknowledged: true,
              disclosure_timestamp: new Date().toISOString()
            })
          }
        );
        return json(r2.ok ? 200 : 400, { ok: r2.ok, paid: true });
      }
      return json(200, { ok: true, paid: true });
    }

    if (action === 'get_invite') {
      const token = cleanToken(body.invite_token);
      if (!token) return json(400, { error: 'Valid invite_token required' });

      const r = await sbFetch(sbUrl, sbKey,
        'customer_connections?invite_token=eq.' + encodeURIComponent(token) + '&select=id,status,vendors(name),locations(name)&limit=1'
      );
      const row = Array.isArray(r.data) ? r.data[0] : null;
      if (!r.ok || !row) return json(404, { error: 'Invite not found' });

      return json(200, {
        ok: true,
        invite: {
          id: row.id,
          status: row.status,
          source_name: (row.vendors && row.vendors.name) || (row.locations && row.locations.name) || 'Farm Fresh Montana'
        }
      });
    }

    if (action === 'accept_invite') {
      const token = cleanToken(body.invite_token);
      const customerId = Number(body.customer_id);
      if (!token || !Number.isSafeInteger(customerId) || customerId <= 0) {
        return json(400, { error: 'Valid invite_token and customer_id required' });
      }

      const r = await sbFetch(sbUrl, sbKey,
        'customer_connections?invite_token=eq.' + encodeURIComponent(token),
        {
          method: 'PATCH',
          headers: { Prefer: 'return=minimal' },
          body: JSON.stringify({
            customer_id: customerId,
            status: 'accepted',
            responded_at: new Date().toISOString()
          })
        }
      );
      return json(r.ok ? 200 : 400, { ok: r.ok });
    }

    return json(400, { error: 'Unknown action' });
  } catch (e) {
    return json(500, { error: e.message });
  }
};
