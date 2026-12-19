exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method not allowed' };
  }
  
  const { phone, message } = JSON.parse(event.body);
  if (!phone || !message) {
    return { statusCode: 400, body: JSON.stringify({ error: 'Missing phone or message' }) };
  }
  
  const SID = process.env.TWILIO_ACCOUNT_SID;
  const TOKEN = process.env.TWILIO_AUTH_TOKEN;
  const FROM = process.env.TWILIO_PHONE_NUMBER || '+14066126383';
  
  const url = `https://api.twilio.com/2010-04-01/Accounts/${SID}/Messages.json`;
  const auth = Buffer.from(`${SID}:${TOKEN}`).toString('base64');
  
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: new URLSearchParams({ To: phone, From: FROM, Body: message })
    });
    
    const data = await res.json();
    return {
      statusCode: res.ok ? 200 : 400,
      body: JSON.stringify({ success: res.ok, sid: data.sid, body: data.body, error: data.message })
    };
  } catch (e) {
    return { statusCode: 500, body: JSON.stringify({ error: e.message }) };
  }
};
