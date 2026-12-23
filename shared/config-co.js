/**
 * Colorado site config for shared checkout
 */
const CO_CONFIG = {
  site: 'co',
  name: 'Farm Fresh Colorado',
  disclosure: 'This product was produced in a home kitchen that is not subject to state licensure or inspection. This product is not intended for resale.',
  taxRules: function(address, cart) {
    // Colorado Springs / El Paso County tax rules go here
    // Placeholder: no tax until local rules are configured
    return 0;
  },
  coloradoOnly: true,
  refrigeratedRules: {
    maxTypes: 1,
    maxVariations: 5,
    transportHours: 2
  }
};
