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

async function verifyAdmin(event) {
  const h = event.headers || {};
  const auth = String(h.authorization || h.Authorization || '');
  const m = auth.match(/^Bearer\s+(.+)$/i);
  if (!m) return { ok: false, status: 401, error: 'Admin authentication required' };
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
  if (role !== 'admin') return { ok: false, status: 403, error: 'Admin access required' };
  return { ok: true, user };
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: CORS, body: '' };
  if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });

  const caller = await verifyAdmin(event);
  if (!caller.ok) return json(caller.status, { error: caller.error });

  let body;
  try { body = JSON.parse(event.body || '{}'); } catch (_) { return json(400, { error: 'Invalid JSON' }); }
  const { type, to, phone, template } = body;
  const resendKey = process.env.RESEND_API_KEY || '';
  const twilioSid = process.env.TWILIO_ACCOUNT_SID;
  const twilioToken = process.env.TWILIO_AUTH_TOKEN;
  const twilioFrom = process.env.TWILIO_PHONE || process.env.TWILIO_PHONE_NUMBER;

  const results = [];

  const emails = {
    welcome: { subject: 'Welcome to Farm Fresh Montana', html: '<h2>Welcome!</h2><p>Thank you for creating an account.</p>' },
    receipt: { subject: 'Order Receipt', html: '<h2>Order Receipt</h2><p>Order #TEST123 - Total: $13.01</p>' },
    preorder_confirm: { subject: 'Pre-Delivery Order Confirmed', html: '<h2>Order Confirmed</h2><p>Order #PD-TEST confirmed.</p>' },
    preorder_ready: { subject: 'Order Ready for Pickup', html: '<h2>Ready for Pickup</h2><p>Order #PD-TEST is ready.</p>' },
    password_reset: { subject: 'Password Reset', html: '<h2>Reset Password</h2><p><a href="https://farmfreshmt.com/reset">Click here</a></p>' },
    producer_request: { subject: 'Producer Request', html: '<h2>New Request</h2><p>Test Producer requested to join.</p>' },
    weekly_summary: { subject: 'Weekly Summary', html: '<h2>Weekly Summary</h2><p>Sales: $150.00</p>' },
    customer_invitation: { subject: 'You are invited to Farm Fresh Montana', html: '<h2>You have been invited!</h2><p>MeadowSweet Farm has invited you to join Farm Fresh Montana.</p><p><a href="https://farmfreshmt.com/login?invite=TEST-TOKEN">Click here to create your account</a></p><p>Once you sign up, you will be connected to MeadowSweet Farm for order updates and promotions.</p>' },
    connection_request: { subject: 'Connection Request from MeadowSweet Farm', html: '<h2>Connection Request</h2><p>MeadowSweet Farm would like to connect with you on Farm Fresh Montana.</p><p>Accepting this connection will allow them to send you order updates and promotions.</p><p><a href="https://farmfreshmt.com/login?invite=TEST-TOKEN">Click here to accept</a></p>' },
    connection_accepted: { subject: 'Connection Accepted', html: '<h2>Connection Confirmed</h2><p>You are now connected with MeadowSweet Farm.</p><p>You will receive order updates and promotions from this producer.</p>' }
  };

  const smsMessages = {
    order_ready: 'Farm Fresh Montana: Order #TEST123 ready for pickup.',
    order_confirm: 'Farm Fresh Montana: Order #TEST123 confirmed. Total: $13.01',
    promo: 'Farm Fresh Montana: 10% off wheat products this week!',
    connection_invite: 'Farm Fresh Montana: MeadowSweet Farm invited you to connect. Visit farmfreshmt.com to accept.'
  };

  try {
    if (type === 'email' || type === 'all') {
      if (!resendKey) {
        results.push({ type: 'email', status: 'error', message: 'RESEND_API_KEY not set' });
      } else {
        const tmpl = emails[template] || emails.welcome;
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + resendKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from: 'Farm Fresh Montana <info@farmfreshmt.com>',
            to: [to || 'tford@mktlinc.com'],
            subject: '[TEST] ' + tmpl.subject,
            html: tmpl.html
          })
        });
        const data = await res.json().catch(() => ({}));
        results.push({ type: 'email', status: res.ok ? 'sent' : 'error', statusCode: res.status, fullError: data.message || data.error || undefined, data });
      }
    }

    if (type === 'sms' || type === 'all') {
      if (!twilioSid || !twilioToken || !twilioFrom) {
        results.push({ type: 'sms', status: 'error', message: 'Twilio not configured' });
      } else {
        const msg = smsMessages[template] || smsMessages.order_confirm;
        const auth = Buffer.from(twilioSid + ':' + twilioToken).toString('base64');
        const res = await fetch('https://api.twilio.com/2010-04-01/Accounts/' + twilioSid + '/Messages.json', {
          method: 'POST',
          headers: { Authorization: 'Basic ' + auth, 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ To: phone || '+19737232472', From: twilioFrom, Body: '[TEST] ' + msg })
        });
        const data = await res.json().catch(() => ({}));
        results.push({ type: 'sms', status: res.ok ? 'sent' : 'error', statusCode: res.status, fullError: data.message || undefined, data });
      }
    }

    return json(200, { results });
  } catch (e) {
    return json(500, { error: e.message });
  }
};
