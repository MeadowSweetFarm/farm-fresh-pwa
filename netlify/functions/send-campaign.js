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

  const channels = Array.isArray(body.channels) ? body.channels : [];
  const { headline, message, discount, link } = body;
  const resendKey = process.env.RESEND_API_KEY;
  const twilioSid = process.env.TWILIO_ACCOUNT_SID;
  const twilioToken = process.env.TWILIO_AUTH_TOKEN;
  const twilioFrom = process.env.TWILIO_PHONE || process.env.TWILIO_PHONE_NUMBER;

  const results = { email: null, sms: null };
  const sent = { email: 0, sms: 0 };

  const testEmail = 'tford@mktlinc.com';
  const testPhone = '+19737232472';
  const offerLink = link || 'https://farmfreshmt.com/market.html';

  try {
    if (channels.includes('email') && resendKey) {
      const html = '<div style="font-family:sans-serif;max-width:500px;margin:0 auto;padding:20px">'
        + '<h2 style="color:#1B4D3E">' + (headline || 'Special Offer') + '</h2>'
        + (discount ? '<p style="font-size:1.5rem;color:#1B4D3E;font-weight:bold">' + discount + '</p>' : '')
        + '<p>' + (message || '') + '</p>'
        + '<p><a href="' + offerLink + '" style="background:#1B4D3E;color:white;padding:12px 24px;text-decoration:none;border-radius:6px;display:inline-block">View Offer</a></p>'
        + '<p style="color:#666;font-size:0.85rem;margin-top:20px">Farm Fresh Montana</p>'
        + '</div>';
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + resendKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: 'Farm Fresh Montana <info@farmfreshmt.com>',
          to: [testEmail],
          subject: headline || 'Special Offer from Farm Fresh Montana',
          html
        })
      });
      results.email = res.ok ? 'sent' : 'error';
      if (res.ok) sent.email = 1;
    }

    if (channels.includes('sms') && twilioSid && twilioToken && twilioFrom) {
      const smsBody = 'Farm Fresh Montana: ' + (headline || 'Special Offer') + (discount ? ' - ' + discount : '') + '. ' + offerLink;
      const auth = Buffer.from(twilioSid + ':' + twilioToken).toString('base64');
      const res = await fetch('https://api.twilio.com/2010-04-01/Accounts/' + twilioSid + '/Messages.json', {
        method: 'POST',
        headers: { Authorization: 'Basic ' + auth, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ To: testPhone, From: twilioFrom, Body: smsBody })
      });
      results.sms = res.ok ? 'sent' : 'error';
      if (res.ok) sent.sms = 1;
    }

    return json(200, { success: true, results, sent });
  } catch (e) {
    return json(500, { error: e.message });
  }
};
