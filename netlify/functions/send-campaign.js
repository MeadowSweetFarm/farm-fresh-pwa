exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method not allowed' };
  }

  const { campaign_id, channels, headline, message, discount, link } = JSON.parse(event.body);
  const resendKey = process.env.RESEND_API_KEY;
  const twilioSid = process.env.TWILIO_ACCOUNT_SID;
  const twilioToken = process.env.TWILIO_AUTH_TOKEN;
  const twilioFrom = process.env.TWILIO_PHONE;

  const results = { email: null, sms: null };

  // For now, send to test addresses. In production, query customers by audience.
  const testEmail = 'tfordkc@gmail.com';
  const testPhone = '+19737232472';

  try {
    if (channels.includes('email') && resendKey) {
      const html = `<div style="font-family:sans-serif;max-width:500px;margin:0 auto;padding:20px">
        <h2 style="color:#1B4D3E">${headline || 'Special Offer'}</h2>
        ${discount ? `<p style="font-size:1.5rem;color:#1B4D3E;font-weight:bold">${discount}</p>` : ''}
        <p>${message || ''}</p>
        <p><a href="${link}" style="background:#1B4D3E;color:white;padding:12px 24px;text-decoration:none;border-radius:6px;display:inline-block">View Offer</a></p>
        <p style="color:#666;font-size:0.85rem;margin-top:20px">Farm Fresh Montana</p>
      </div>`;
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + resendKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: 'Farm Fresh Montana <info@farmfreshmt.com>',
          to: [testEmail],
          subject: headline || 'Special Offer from Farm Fresh Montana',
          html
        })
      });
      results.email = res.ok ? 'sent' : 'error';
    }

    if (channels.includes('sms') && twilioSid && twilioToken && twilioFrom) {
      const smsBody = `Farm Fresh Montana: ${headline || 'Special Offer'}${discount ? ' - ' + discount : ''}. ${link}`;
      const auth = Buffer.from(twilioSid + ':' + twilioToken).toString('base64');
      const res = await fetch('https://api.twilio.com/2010-04-01/Accounts/' + twilioSid + '/Messages.json', {
        method: 'POST',
        headers: { 'Authorization': 'Basic ' + auth, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'To=' + encodeURIComponent(testPhone) + '&From=' + encodeURIComponent(twilioFrom) + '&Body=' + encodeURIComponent(smsBody)
      });
      results.sms = res.ok ? 'sent' : 'error';
    }

    return { statusCode: 200, body: JSON.stringify({ success: true, results }) };
  } catch (e) {
    return { statusCode: 500, body: JSON.stringify({ error: e.message }) };
  }
};
