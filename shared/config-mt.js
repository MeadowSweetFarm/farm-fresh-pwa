/**
 * Montana site config for shared checkout
 */
const MT_CONFIG = {
  site: 'mt',
  name: 'Farm Fresh Montana',
  disclosure: 'This product was produced in a home kitchen that is not subject to state licensure or inspection. This product is not intended for resale.',
  taxRules: function(address, cart) {
    // Matches location-checkout.html: 6% Whitefish resort tax, only when the
    // location address contains "Whitefish", only on taxable items (taxable !== false),
    // rounded to exact cents.
    const isWhitefish = (address || '').toLowerCase().includes('whitefish');
    if (!isWhitefish) return 0;
    const taxable = (cart || []).filter(i => i.taxable !== false).reduce((s, i) => s + Number(i.price || 0) * Number(i.qty || 0), 0);
    return Math.round((taxable * 0.06 + Number.EPSILON) * 100) / 100; // Whitefish resort tax 6%
  }
};
