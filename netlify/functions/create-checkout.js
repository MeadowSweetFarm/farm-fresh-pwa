exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method not allowed' };
  }

  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeKey) {
    return { statusCode: 500, body: JSON.stringify({ error: 'Stripe not configured' }) };
  }

  const body = JSON.parse(event.body);
  const { items, total, locationId, locationName, customerEmail, successUrl, cancelUrl } = body;

  const lineItems = items.map(item => ({
    price_data: {
      currency: 'usd',
      product_data: { name: item.name },
      unit_amount: Math.round(item.price * 100)
    },
    quantity: item.qty
  }));

  try {
    const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + stripeKey,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: new URLSearchParams({
        'mode': 'payment',
        'success_url': successUrl || 'https://farmfreshmt.com/customer.html?success=1',
        'cancel_url': cancelUrl || 'https://farmfreshmt.com/customer.html?canceled=1',
        'customer_email': customerEmail || '',
        'line_items[0][price_data][currency]': 'usd',
        'line_items[0][price_data][product_data][name]': locationName + ' Order',
        'line_items[0][price_data][unit_amount]': Math.round(total * 100).toString(),
        'line_items[0][quantity]': '1',
        'metadata[location_id]': locationId || '',
        'metadata[total]': total.toString()
      }).toString()
    });

    const data = await res.json();
    if (data.url) {
      return { statusCode: 200, body: JSON.stringify({ url: data.url, sessionId: data.id }) };
    } else {
      return { statusCode: 400, body: JSON.stringify({ error: data.error?.message || 'Stripe error' }) };
    }
  } catch (e) {
    return { statusCode: 500, body: JSON.stringify({ error: e.message }) };
  }
};
