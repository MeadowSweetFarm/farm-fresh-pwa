exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method not allowed' };
  }

  const body = JSON.parse(event.body);
  const { type, to, phone, template } = body;
  const resendKey = process.env.RESEND_API_KEY || '';
  const twilioSid = process.env.TWILIO_ACCOUNT_SID;
  const twilioToken = process.env.TWILIO_AUTH_TOKEN;
  const twilioFrom = process.env.TWILIO_PHONE;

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
          headers: { 'Authorization': 'Bearer ' + resendKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from: 'Farm Fresh Montana <info@farmfreshmt.com>',
            to: [to || 'tfordkc@gmail.com'],
            subject: '[TEST] ' + tmpl.subject,
            html: tmpl.html
          })
        });
        const data = await res.json();
        results.push({ type: 'email', status: res.ok ? 'sent' : 'error', statusCode: res.status, keyPrefix: resendKey.substring(0, 10), fullError: data.message || data.error || JSON.stringify(data), data });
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
          headers: { 'Authorization': 'Basic ' + auth, 'Content-Type': 'application/x-www-form-urlencoded' },
          body: 'To=' + encodeURIComponent(phone || '+19737232472') + '&From=' + encodeURIComponent(twilioFrom) + '&Body=' + encodeURIComponent('[TEST] ' + msg)
        });
        const data = await res.json();
        results.push({ type: 'sms', status: res.ok ? 'sent' : 'error', statusCode: res.status, fullError: data.message || JSON.stringify(data), data });
      }
    }

    return { statusCode: 200, body: JSON.stringify({ results }) };
  } catch (e) {
    return { statusCode: 500, body: JSON.stringify({ error: e.message }) };
  }
};
