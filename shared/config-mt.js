/**
 * Montana site config for shared checkout
 */
const MT_CONFIG = {
  site: 'mt',
  name: 'Farm Fresh Montana',
  disclosure: 'This product was produced in a home kitchen that is not subject to state licensure or inspection. This product is not intended for resale.',
  taxRules: function(address, cart) {
    const isWhitefish = (address || '').toLowerCase().includes('whitefish');
    if (!isWhitefish) return 0;
    const taxable = cart.filter(i => i.taxable).reduce((s, i) => s + i.price * i.qty, 0);
    return taxable * 0.03; // Whitefish rate
  }
};
