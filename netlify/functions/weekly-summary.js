const crypto = require('crypto');

const DEFAULT_SUPABASE_URL = 'https://hypkxnzjljqlryxsixyp.supabase.co';
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Cron-Secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json'
};

function json(statusCode, body) {
  return { statusCode, headers: CORS, body: JSON.stringify(body) };
}

function safeEqual(a, b) {
  const ba = Buffer.from(String(a || ''), 'utf8');
  const bb = Buffer.from(String(b || ''), 'utf8');
  if (!ba.length || ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

async function authorizeRequest(event, sbUrl, sbKey) {
  const h = event.headers || {};
  const cronSecret = process.env.CRON_SECRET || '';
  const cronHeader = h['x-cron-secret'] || h['X-Cron-Secret'] || '';
  const auth = String(h.authorization || h.Authorization || '');
  const bearerMatch = auth.match(/^Bearer\s+(.+)$/i);
  const bearer = bearerMatch ? bearerMatch[1].trim() : '';

  if (cronSecret && (safeEqual(cronHeader, cronSecret) || safeEqual(bearer, cronSecret))) {
    return { ok: true, mode: 'cron' };
  }

  if (!bearer) return { ok: false, status: 401, error: 'Admin JWT or CRON_SECRET required' };
  const anon = process.env.SUPABASE_ANON_KEY || '';
  if (bearer === anon || bearer.split('.').length !== 3) {
    return { ok: false, status: 401, error: 'Invalid or expired session' };
  }
  try {
    const payload = JSON.parse(Buffer.from(bearer.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
    if (payload && payload.role === 'anon') return { ok: false, status: 401, error: 'Invalid or expired session' };
  } catch (_) {
    return { ok: false, status: 401, error: 'Invalid or expired session' };
  }

  const res = await fetch(sbUrl + '/auth/v1/user', {
    headers: { apikey: sbKey, Authorization: 'Bearer ' + bearer }
  });
  if (!res.ok) return { ok: false, status: 401, error: 'Invalid or expired session' };
  const user = await res.json().catch(() => null);
  const role = String(((user && user.app_metadata) || {}).ffm_role || '').toLowerCase();
  if (role !== 'admin') return { ok: false, status: 403, error: 'Admin access required' };
  return { ok: true, mode: 'admin' };
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: CORS, body: '' };
  if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });

  const SUPABASE_URL = (process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, '');
  const SUPABASE_KEY = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  const RESEND_KEY = process.env.RESEND_API_KEY;

  if (!SUPABASE_KEY) return json(500, { error: 'Supabase service key not configured' });
  if (!RESEND_KEY) return json(500, { error: 'RESEND_API_KEY not set' });

  const authCheck = await authorizeRequest(event, SUPABASE_URL, SUPABASE_KEY);
  if (!authCheck.ok) return json(authCheck.status, { error: authCheck.error });

  const headers = { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY };

  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const from = weekAgo.toISOString().split('T')[0];
  const to = now.toISOString().split('T')[0];

  try {
    const producersRes = await fetch(SUPABASE_URL + '/rest/v1/vendors?select=id,name,email&email=not.is.null', { headers });
    const producers = await producersRes.json().catch(() => []);
    if (!Array.isArray(producers)) return json(500, { error: 'Failed to load producers' });

    let sent = 0;
    for (const p of producers) {
      if (!p.email) continue;

      const salesRes = await fetch(SUPABASE_URL + '/rest/v1/sale_items?vendor_id=eq.' + encodeURIComponent(p.id) + '&select=line_total,quantity', { headers });
      const sales = await salesRes.json().catch(() => []);
      if (!Array.isArray(sales) || !sales.length) continue;

      const totalSales = sales.reduce((s, i) => s + Number(i.line_total || 0), 0);
      const totalUnits = sales.reduce((s, i) => s + Number(i.quantity || 0), 0);

      const html = '<h2>Weekly Summary for ' + p.name + '</h2><p>Period: ' + from + ' to ' + to + '</p><p>Total Sales: $' + totalSales.toFixed(2) + '</p><p>Units Sold: ' + totalUnits + '</p>';

      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + RESEND_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: 'Farm Fresh Montana <info@farmfreshmt.com>',
          to: [p.email],
          subject: 'Weekly Sales Summary',
          html
        })
      });
      sent++;
    }

    return json(200, { sent });
  } catch (e) {
    return json(500, { error: e.message });
  }
};
