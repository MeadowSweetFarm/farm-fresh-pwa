exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method not allowed' };
  }

  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeKey) {
    return { statusCode: 500, body: JSON.stringify({ error: 'Stripe not configured' }) };
  }

  const body = JSON.parse(event.body);
  const { total, locationId, locationName, customerEmail, successUrl, cancelUrl, saleId, orderNumber } = body;

  if (!total || total <= 0) {
    return { statusCode: 400, body: JSON.stringify({ error: 'Invalid total' }) };
  }

  try {
    const params = new URLSearchParams({
      'mode': 'payment',
      'success_url': successUrl || 'https://farmfreshmt.com/customer.html?success=1',
      'cancel_url': cancelUrl || 'https://farmfreshmt.com/customer.html?canceled=1',
      'line_items[0][price_data][currency]': 'usd',
      'line_items[0][price_data][product_data][name]': (locationName || 'Farm Fresh') + ' Order',
      'line_items[0][price_data][unit_amount]': Math.round(total * 100).toString(),
      'line_items[0][quantity]': '1',
      'metadata[location_id]': locationId || '',
      'metadata[sale_id]': saleId || '',
      'metadata[total]': total.toString(),
      'metadata[order_number]': orderNumber || ''
    });
    if (customerEmail) params.append('customer_email', customerEmail);

    const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + stripeKey,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: params.toString()
    });

    const data = await res.json();
    if (data.url) {
      return { statusCode: 200, body: JSON.stringify({ url: data.url, sessionId: data.id }) };
    } else {
      return { statusCode: 400, body: JSON.stringify({ error: data.error?.message || JSON.stringify(data) }) };
    }
  } catch (e) {
    return { statusCode: 500, body: JSON.stringify({ error: e.message }) };
  }
};
