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

/* 0.25% admin fee (added 2026-12-24).
   Applies to card AND cash sales, paid by producers and locations in proportion to
   their cut of the sale BEFORE transaction/processing fees.
   adminFeeProducer is the remainder so adminFeeProducer + adminFeeLocation === adminFeeTotal
   to the exact cent (fee 0% -> location share 0; fee 100% -> producer share 0). */
const ADMIN_FEE_RATE = 0.0025;
function ffmRoundCents(n) { return Math.round((Number(n) + Number.EPSILON) * 100) / 100; }
function calcAdminFeeSplit(gross, feePercent) {
  const roundCents = ffmRoundCents;
  const g = Number(gross) || 0;
  let fp = (feePercent === null || feePercent === undefined || feePercent === '') ? 10 : Number(feePercent);
  if (!isFinite(fp)) fp = 10;
  const locationFee = roundCents(g * (fp / 100));
  const producerGrossShare = roundCents(g - locationFee);
  const adminFeeTotal = roundCents(g * ADMIN_FEE_RATE);
  let adminFeeLocation = roundCents(locationFee * ADMIN_FEE_RATE);
  if (adminFeeLocation > adminFeeTotal) adminFeeLocation = adminFeeTotal;
  if (adminFeeLocation < 0) adminFeeLocation = 0;
  const adminFeeProducer = roundCents(adminFeeTotal - adminFeeLocation);
  return {
    gross: roundCents(g),
    feePercent: fp,
    locationFee,
    producerGrossShare,
    adminFeeTotal,
    adminFeeLocation,
    adminFeeProducer,
    locationNet: roundCents(locationFee - adminFeeLocation)
  };
}
