const DEFAULT_SUPABASE_URL = 'https://hypkxnzjljqlryxsixyp.supabase.co';
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json'
};

function json(statusCode, body) {
  return { statusCode, headers: CORS, body: JSON.stringify(body) };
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

  const caller = await verifyCaller(event, ['admin', 'producer', 'location']);
  if (!caller.ok) return json(caller.status, { error: caller.error });

  let body;
  try { body = JSON.parse(event.body || '{}'); } catch (_) { return json(400, { error: 'Invalid JSON' }); }
  const { phone, message } = body;
  if (!phone || !message) {
    return json(400, { error: 'Missing phone or message' });
  }

  const SID = process.env.TWILIO_ACCOUNT_SID;
  const TOKEN = process.env.TWILIO_AUTH_TOKEN;
  const FROM = process.env.TWILIO_PHONE || process.env.TWILIO_PHONE_NUMBER || '+14066126383';
  if (!SID || !TOKEN) {
    return json(500, { error: 'Twilio not configured' });
  }

  const url = 'https://api.twilio.com/2010-04-01/Accounts/' + SID + '/Messages.json';
  const auth = Buffer.from(SID + ':' + TOKEN).toString('base64');

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: 'Basic ' + auth,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: new URLSearchParams({ To: phone, From: FROM, Body: message })
    });

    const data = await res.json().catch(() => ({}));
    return json(res.ok ? 200 : 400, { success: res.ok, sid: data.sid, body: data.body, error: data.message });
  } catch (e) {
    return json(500, { error: e.message });
  }
};
