const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method not allowed' };
  }

  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeKey) {
    return { statusCode: 500, body: 'Stripe not configured' };
  }

  try {
    const body = JSON.parse(event.body);
    
    // Only handle checkout.session.completed
    if (body.type !== 'checkout.session.completed') {
      return { statusCode: 200, body: 'Ignored' };
    }

    const session = body.data.object;
    const saleId = session.metadata?.sale_id;
    const locationId = session.metadata?.location_id;

    if (!saleId) {
      console.log('No sale_id in metadata');
      return { statusCode: 200, body: 'No sale_id' };
    }

    // Get sale items grouped by producer
    const { data: items, error: itemsErr } = await supabase
      .from('sale_items')
      .select('vendor_id, line_total')
      .eq('sale_id', saleId);

    if (itemsErr || !items?.length) {
      console.log('No sale items found');
      return { statusCode: 200, body: 'No items' };
    }

    // Group by vendor
    const byVendor = {};
    items.forEach(i => {
      if (!byVendor[i.vendor_id]) byVendor[i.vendor_id] = 0;
      byVendor[i.vendor_id] += parseFloat(i.line_total) || 0;
    });

    // Get location fee percent
    let feePercent = 10;
    if (locationId) {
      const { data: loc } = await supabase
        .from('locations')
        .select('fee_percent')
        .eq('id', locationId)
        .single();
      if (loc?.fee_percent) feePercent = loc.fee_percent;
    }

    // Transfer to each producer
    const transfers = [];
    for (const [vendorId, gross] of Object.entries(byVendor)) {
      // Get vendor's Stripe account
      const { data: vendor } = await supabase
        .from('vendors')
        .select('stripe_account, name')
        .eq('id', vendorId)
        .single();

      if (!vendor?.stripe_account) {
        console.log('No Stripe account for vendor ' + vendorId);
        continue;
      }

      const fee = gross * (feePercent / 100);
      const net = Math.round((gross - fee) * 100); // cents

      if (net <= 0) continue;

      // Create transfer
      const params = new URLSearchParams({
        amount: net.toString(),
        currency: 'usd',
        destination: vendor.stripe_account,
        'metadata[sale_id]': saleId,
        'metadata[vendor_id]': vendorId,
        'metadata[gross]': gross.toString(),
        'metadata[fee]': fee.toFixed(2)
      });

      const res = await fetch('https://api.stripe.com/v1/transfers', {
        method: 'POST',
        headers: {
          'Authorization': 'Bearer ' + stripeKey,
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: params.toString()
      });

      const data = await res.json();
      if (data.id) {
        transfers.push({ vendor: vendor.name, amount: net / 100, transferId: data.id });
        console.log('Transfer ' + data.id + ' to ' + vendor.name + ': $' + (net / 100));
      } else {
        console.log('Transfer failed for ' + vendor.name + ': ' + JSON.stringify(data.error));
      }
    }

    return { statusCode: 200, body: JSON.stringify({ transfers }) };
  } catch (e) {
    console.error(e);
    return { statusCode: 500, body: e.message };
  }
};
