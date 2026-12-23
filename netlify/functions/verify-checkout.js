exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method not allowed' };
  }

  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeKey) {
    return { statusCode: 500, body: JSON.stringify({ error: 'Stripe not configured' }) };
  }

  try {
    const body = JSON.parse(event.body || '{}');
    const { sessionId, orderNumber } = body;

    if (!sessionId || typeof sessionId !== 'string' || !sessionId.startsWith('cs_')) {
      return { statusCode: 400, body: JSON.stringify({ paid: false, error: 'Invalid session ID' }) };
    }

    const res = await fetch('https://api.stripe.com/v1/checkout/sessions/' + encodeURIComponent(sessionId), {
      method: 'GET',
      headers: {
        'Authorization': 'Bearer ' + stripeKey
      }
    });

    const session = await res.json();
    if (!res.ok || session.error) {
      return { statusCode: 400, body: JSON.stringify({ paid: false, error: session.error?.message || 'Unable to verify session' }) };
    }

    const metaOrder = session.metadata?.order_number || '';
    if (orderNumber && metaOrder && metaOrder !== orderNumber) {
      return { statusCode: 403, body: JSON.stringify({ paid: false, error: 'Session does not match order' }) };
    }

    const paid = session.payment_status === 'paid';
    return {
      statusCode: 200,
      body: JSON.stringify({
        paid,
        paymentStatus: session.payment_status || 'unknown',
        orderNumber: metaOrder || orderNumber || ''
      })
    };
  } catch (e) {
    return { statusCode: 500, body: JSON.stringify({ paid: false, error: e.message }) };
  }
};
