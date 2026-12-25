const DEFAULT_SUPABASE_URL = 'https://hypkxnzjljqlryxsixyp.supabase.co';
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json'
};
const welcomeHits = new Map();

function json(statusCode, body) {
  return { statusCode, headers: CORS, body: JSON.stringify(body) };
}

function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function clientIp(event) {
  const h = event.headers || {};
  return h['x-nf-client-connection-ip'] || (h['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
}

function welcomeRateLimited(ip) {
  const now = Date.now();
  const list = (welcomeHits.get(ip) || []).filter(t => now - t < 60 * 60 * 1000);
  if (list.length >= 6) { welcomeHits.set(ip, list); return true; }
  list.push(now);
  welcomeHits.set(ip, list);
  if (welcomeHits.size > 2000) welcomeHits.clear();
  return false;
}

async function verifyCaller(event, allowedRoles) {
  const h = event.headers || {};
  const auth = String(h.authorization || h.Authorization || '');
  const m = auth.match(/^Bearer\s+(.+)$/i);
  if (!m) return { ok: false, status: 401, error: 'Authentication required' };
  const token = m[1].trim();
  const anon = process.env.SUPABASE_ANON_KEY || '';
  if (!token || token === anon || token.split('.').length !== 3) {
    return { ok: false, status: 401, error: 'Invalid or expired session' };
  }
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
    if (payload && payload.role === 'anon') return { ok: false, status: 401, error: 'Invalid or expired session' };
  } catch (_) {
    return { ok: false, status: 401, error: 'Invalid or expired session' };
  }

  const sbUrl = (process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, '');
  const sbKey = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!sbKey) return { ok: false, status: 500, error: 'Supabase service key not configured' };

  const res = await fetch(sbUrl + '/auth/v1/user', {
    headers: { apikey: sbKey, Authorization: 'Bearer ' + token }
  });
  if (!res.ok) return { ok: false, status: 401, error: 'Invalid or expired session' };
  const user = await res.json().catch(() => null);
  const meta = (user && user.app_metadata) || {};
  const role = String(meta.ffm_role || '').toLowerCase();
  if (!allowedRoles.includes(role)) {
    return { ok: false, status: 403, error: 'Forbidden for role' };
  }
  return { ok: true, role, user };
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: CORS, body: '' };
  if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return json(500, { error: 'RESEND_API_KEY not configured' });

  let body;
  try { body = JSON.parse(event.body || '{}'); } catch (_) { return json(400, { error: 'Invalid JSON' }); }

  // Safe scoped public action for customer signup welcome email (server-generated template only)
  if (body.action === 'customer_welcome') {
    const email = String(body.email || '').trim().toLowerCase();
    const name = String(body.name || 'Friend').trim().slice(0, 80);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json(400, { error: 'Valid email required' });
    if (welcomeRateLimited(clientIp(event))) return json(429, { error: 'Too many requests' });

    const sbUrl = (process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, '');
    const sbKey = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
    if (!sbKey) return json(500, { error: 'Supabase service key not configured' });

    const custRes = await fetch(sbUrl + '/rest/v1/customers?email=eq.' + encodeURIComponent(email) + '&select=id,name&limit=1', {
      headers: { apikey: sbKey, Authorization: 'Bearer ' + sbKey }
    });
    const rows = await custRes.json().catch(() => []);
    if (!custRes.ok || !Array.isArray(rows) || !rows.length) {
      return json(404, { error: 'Customer account not found' });
    }

    const displayName = esc(rows[0].name || name || 'Friend');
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
          from: 'Farm Fresh Montana <info@farmfreshmt.com>',
          to: [email],
          subject: 'Welcome to Farm Fresh Montana!',
          html: welcomeHtml
        })
      });
      const data = await res.json().catch(() => ({}));
      return json(res.ok ? 200 : 400, data);
    } catch (e) {
      return json(500, { error: e.message });
    }
  }

  const caller = await verifyCaller(event, ['admin', 'producer', 'location']);
  if (!caller.ok) return json(caller.status, { error: caller.error });

  const { to, subject, html } = body;
  if (!to || !subject || !html) return json(400, { error: 'Missing to, subject, or html' });

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + apiKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: 'Farm Fresh Montana <info@farmfreshmt.com>',
        to: Array.isArray(to) ? to : [to],
        subject,
        html
      })
    });

    const data = await res.json().catch(() => ({}));
    return json(res.ok ? 200 : 400, data);
  } catch (e) {
    return json(500, { error: e.message });
  }
};
