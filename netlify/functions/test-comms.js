exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method not allowed' };
  }

  const { type, to, phone } = JSON.parse(event.body);
  const resendKey = process.env.RESEND_API_KEY;
  const twilioSid = process.env.TWILIO_ACCOUNT_SID;
  const twilioToken = process.env.TWILIO_AUTH_TOKEN;
  const twilioFrom = process.env.TWILIO_PHONE_NUMBER;

  const results = [];

  // Email templates
  const emails = {
    welcome: {
      subject: 'Welcome to Farm Fresh Montana',
      html: '<h2>Welcome!</h2><p>Thank you for creating an account with Farm Fresh Montana.</p><p>You can now browse local producers, place orders, and pick up fresh products at nearby markets.</p><p>Visit <a href="https://farmfreshmt.com">farmfreshmt.com</a> to get started.</p>'
    },
    receipt: {
      subject: 'Order Receipt - Farm Fresh Montana',
      html: '<h2>Order Receipt</h2><p>Order #TEST123</p><p>Location: PlowGirl Farm</p><p>Items:</p><ul><li>Hard Red Winter Wheat - 3lb x 1 = $13.01</li></ul><p><strong>Total: $13.01</strong></p><p>Thank you for your purchase!</p>'
    },
    preorder_confirm: {
      subject: 'Pre-Delivery Order Confirmed',
      html: '<h2>Order Confirmed</h2><p>Your pre-delivery order #PD-TEST has been confirmed.</p><p>Pickup Location: PlowGirl Farm</p><p>Pickup Date: Tomorrow</p><p>Please confirm your order by clicking the link in your email.</p>'
    },
    preorder_ready: {
      subject: 'Order Ready for Pickup',
      html: '<h2>Your Order is Ready</h2><p>Order #PD-TEST is ready for pickup at PlowGirl Farm.</p><p>Pickup Date: Today</p><p>Please bring your order confirmation.</p>'
    },
    password_reset: {
      subject: 'Password Reset - Farm Fresh Montana',
      html: '<h2>Password Reset</h2><p>Click the link below to reset your password:</p><p><a href="https://farmfreshmt.com/reset">Reset Password</a></p><p>This link expires in 24 hours.</p>'
    },
    producer_request: {
      subject: 'Producer Request - Test Producer',
      html: '<h2>New Producer Request</h2><p>Test Producer has requested to join your location.</p><p>Log in to review and approve.</p>'
    },
    weekly_summary: {
      subject: 'Weekly Sales Summary',
      html: '<h2>Weekly Summary</h2><p>Period: Last 7 days</p><p>Total Sales: $150.00</p><p>Units Sold: 12</p><p>Open Pre-Delivery Orders: 2</p>'
    }
  };

  // SMS templates
  const smsMessages = {
    order_ready: 'Farm Fresh Montana: Your order #TEST123 is ready for pickup at PlowGirl Farm.',
    order_confirm: 'Farm Fresh Montana: Order #TEST123 confirmed. Total: $13.01. Pickup at PlowGirl Farm.',
    promo: 'Farm Fresh Montana: Special this week - 10% off all wheat products at PlowGirl Farm!'
  };

  try {
    // Send email test
    if (type === 'email' || type === 'all') {
      if (!resendKey) {
        results.push({ type: 'email', status: 'error', message: 'RESEND_API_KEY not configured' });
      } else {
        const template = emails[event.body.includes('template') ? JSON.parse(event.body).template : 'welcome'] || emails.welcome;
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { 'Authorization': 'Bearer ' + resendKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from: 'Farm Fresh Montana <info@farmfreshmt.com>',
            to: [to || 'tfordkc@gmail.com'],
            subject: '[TEST] ' + template.subject,
            html: template.html,
            reply_to: "info@farmfreshmt.com"
          })
        });
        const data = await res.json();
        results.push({ type: 'email', status: res.ok ? 'sent' : 'error', data, statusCode: res.status });
      }
    }

    // Send SMS test
    if (type === 'sms' || type === 'all') {
      if (!twilioSid || !twilioToken || !twilioFrom) {
        results.push({ type: 'sms', status: 'error', message: 'Twilio credentials not configured' });
      } else {
        const msg = smsMessages[event.body.includes('template') ? JSON.parse(event.body).template : 'order_confirm'] || smsMessages.order_confirm;
        const auth = Buffer.from(twilioSid + ':' + twilioToken).toString('base64');
        const res = await fetch('https://api.twilio.com/2010-04-01/Accounts/' + twilioSid + '/Messages.json', {
          method: 'POST',
          headers: { 'Authorization': 'Basic ' + auth, 'Content-Type': 'application/x-www-form-urlencoded' },
          body: 'To=' + encodeURIComponent(phone || '+19737232472') + '&From=' + encodeURIComponent(twilioFrom) + '&Body=' + encodeURIComponent('[TEST] ' + msg)
        });
        const data = await res.json();
        results.push({ type: 'sms', status: res.ok ? 'sent' : 'error', data });
      }
    }

    return { statusCode: 200, body: JSON.stringify({ results }) };
  } catch (e) {
    return { statusCode: 500, body: JSON.stringify({ error: e.message }) };
  }
};
