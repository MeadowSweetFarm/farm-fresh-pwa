/**
 * Farm Fresh Shared Checkout Module
 * Used by both farmfreshmt.com and farmfreshco.com
 */
const FarmFreshCheckout = (function() {
  const STRIPE_PCT = 0.029;
  const STRIPE_FIXED = 0.30;

  let config = {};
  let locationId = null;
  let locationAddress = '';
  let allProducts = [];
  let cart = [];
  let currentCustomer = null;

  function init(cfg) {
    config = { stripePct: STRIPE_PCT, stripeFixed: STRIPE_FIXED, ...cfg };
    return { loadLocation, addProduct, renderCart, renderTotals, payCash, setCustomer };
  }

  async function api(path, opts = {}) {
    const res = await fetch(config.supabaseUrl + '/rest/v1/' + path, {
      headers: {
        'apikey': config.supabaseKey,
        'Authorization': 'Bearer ' + config.supabaseKey,
        'Content-Type': 'application/json',
        'Prefer': 'return=representation',
        ...opts.headers
      },
      ...opts
    });
    return res.json();
  }

  async function loadLocation(id, address) {
    locationId = id;
    locationAddress = address || '';
    localStorage.setItem('ffm_location_id', id);

    const locVendors = await api('location_vendors?location_id=eq.' + id + '&select=vendor_id') || [];
    const vendorIds = locVendors.map(v => v.vendor_id).join(',');
    if (!vendorIds) { allProducts = []; return []; }

    const products = await api('products?vendor_id=in.(' + vendorIds + ')&active=eq.true&select=*,vendors(name,fee_pass_percent)') || [];
    const today = new Date().toISOString().slice(0, 10);
    const campaigns = await api('marketing_campaigns?location_id=eq.' + id + '&active=eq.true&select=*') || [];

    allProducts = products.map(p => {
      const promo = campaigns.find(c => c.product_id === p.id && c.start_date <= today && c.end_date >= today);
      const price = promo ? (promo.discount_type === 'percent' ? p.price * (1 - promo.discount_value / 100) : p.price - promo.discount_value) : p.price;
      return { ...p, price, original_price: p.price, promo: !!promo, fee_pass_percent: p.vendors?.fee_pass_percent || 0 };
    });
    return allProducts;
  }

  function addProduct(productId) {
    const p = allProducts.find(x => x.id === productId);
    if (!p) return;
    const existing = cart.find(i => i.id === productId);
    if (existing) existing.qty++;
    else cart.push({ ...p, qty: 1 });
    renderCart();
    renderTotals();
  }

  function renderCart() {
    const el = document.getElementById('cart-items');
    if (!el) return;
    if (!cart.length) { el.innerHTML = '<p class="empty">Cart is empty</p>'; return; }

    const byProducer = {};
    cart.forEach(i => {
      const name = i.vendors?.name || 'Producer';
      if (!byProducer[name]) byProducer[name] = [];
      byProducer[name].push(i);
    });

    let html = '';
    for (const name in byProducer) {
      const sub = byProducer[name].reduce((s, i) => s + i.price * i.qty, 0);
      html += '<div class="producer-group"><strong>' + name + '</strong> <span>$' + sub.toFixed(2) + '</span>';
      byProducer[name].forEach(i => {
        html += '<div class="cart-line">' + i.name + ' × ' + i.qty + ' <span>$' + (i.price * i.qty).toFixed(2) + '</span></div>';
      });
      html += '</div>';
    }
    el.innerHTML = html;
  }

  function calcSurcharge() {
    let pctFee = 0;
    let hasPass = false;
    cart.forEach(i => {
      const linePct = i.price * i.qty * config.stripePct;
      pctFee += linePct * ((i.fee_pass_percent || 0) / 100);
      if ((i.fee_pass_percent || 0) > 0) hasPass = true;
    });
    return hasPass ? pctFee + config.stripeFixed : 0;
  }

  function renderTotals() {
    const el = document.getElementById('totals');
    if (!el) return 0;
    // Round money to exact cents so displayed and recorded amounts always agree
    // (same rounding as location-checkout.html)
    const roundCents = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
    const subtotal = roundCents(cart.reduce((s, i) => s + i.price * i.qty, 0));
    const tax = roundCents(config.taxRules ? config.taxRules(locationAddress, cart) : 0);
    const surcharge = roundCents(calcSurcharge());
    const total = roundCents(subtotal + tax + surcharge);

    let html = '<div class="total-line">Subtotal <span>$' + subtotal.toFixed(2) + '</span></div>';
    if (tax > 0) html += '<div class="total-line">Tax <span>$' + tax.toFixed(2) + '</span></div>';
    if (surcharge > 0) html += '<div class="total-line">Processing Fee <span>$' + surcharge.toFixed(2) + '</span></div>';
    html += '<div class="total-line pickup">Pickup Total <span>$' + total.toFixed(2) + '</span></div>';
    el.innerHTML = html;
    return total;
  }

  async function payCash() {
    const total = renderTotals();
    if (!cart.length) return;
    const body = {
      total_amount: total,
      payment_method: 'cash',
      location_id: parseInt(locationId),
      disclosure_acknowledged: true,
      disclosure_timestamp: new Date().toISOString(),
      processing_surcharge: calcSurcharge()
    };
    if (currentCustomer) body.customer_id = currentCustomer.id;
    const sale = await api('sales', { method: 'POST', body: JSON.stringify(body) });
    await completeSale(total, 'cash', sale);
  }

  async function completeSale(total, method, sale) {
    if (!sale || !sale[0] || !sale[0].id) return;
    const saleId = sale[0].id;

    const byProducer = {};
    cart.forEach(i => {
      const vid = i.vendor_id || 1;
      if (!byProducer[vid]) byProducer[vid] = { items: [], sub: 0 };
      byProducer[vid].items.push(i);
      byProducer[vid].sub += i.price * i.qty;
    });

    for (const vid in byProducer) {
      for (const i of byProducer[vid].items) {
        await api('sale_items', { method: 'POST', body: JSON.stringify({
          sale_id: saleId, product_id: i.id, vendor_id: parseInt(vid),
          quantity: i.qty, unit_price: i.price, line_total: i.price * i.qty
        })});
      }

      let feePercent = 10;
      try {
        const pl = await api('location_vendors?vendor_id=eq.' + vid + '&location_id=eq.' + locationId + '&select=fee_percent');
        if (Array.isArray(pl) && pl.length && pl[0].fee_percent) feePercent = pl[0].fee_percent;
      } catch (e) {}

      const gross = byProducer[vid].sub;
      const fee = gross * (feePercent / 100);
      const pass = byProducer[vid].items[0]?.fee_pass_percent || 0;
      const producerFeeShare = gross * config.stripePct * (1 - pass / 100);
      const net = gross - fee - producerFeeShare;

      if (method === 'cash') {
        await api('cash_disbursements', { method: 'POST', body: JSON.stringify({
          sale_id: saleId, vendor_id: parseInt(vid), location_id: parseInt(locationId),
          gross_amount: gross, location_fee: fee, product_fee_share: producerFeeShare,
          net_amount: net, status: 'open'
        })});
      }
    }
    cart = [];
    renderCart();
    renderTotals();
  }

  function setCustomer(c) { currentCustomer = c; }

  return { init };
})();
