/**
 * Farm Fresh Montana — Shared Producer Marketing Templates Engine
 * Supports all 13 seasonal/holiday templates across Social (4:5, 1:1, 9:16),
 * Email (600px responsive HTML), and Print (8.5x11 Flyer, 5.5x8.5 Sign, 4x6 Table Tent).
 * Pure client-side JS with built-in QR code generator (works 100% offline).
 */
(function (global) {
  'use strict';

  const SITE_URL = 'https://www.farmfreshmt.com';
  const FOOTER_ATTRIBUTION = 'Powered by Farm Fresh Montana · www.farmfreshmt.com';

  // =========================================================================
  // 1. ALL 13 TEMPLATES (Matched to Supabase campaign_templates 1..13)
  // =========================================================================
  const TEMPLATES = [
    {
      id: 1, key: 'standard', name: 'Standard', shortName: 'Standard',
      headerBg: '#1B4D3E', headerGradEnd: '#12362B', headerText: '#FAF6F0',
      accent: '#6B2D3C', accentText: '#FFFFFF',
      gold: '#C9A227', bodyBg: '#FAF6F0', cardBg: '#FFFFFF', cardBorder: '#E5DDD0',
      textDark: '#1E2421', textMuted: '#5C645E', priceColor: '#1B4D3E',
      footerBg: '#1B4D3E', footerText: '#FAF6F0', badgeStyle: 'pill',
      ornament: 'wheat_mountain'
    },
    {
      id: 2, key: 'valentines', name: "Valentine's Day", shortName: "Valentine's",
      headerBg: '#8B1E3F', headerGradEnd: '#5E1128', headerText: '#FFF8F9',
      accent: '#B83254', accentText: '#FFFFFF',
      gold: '#F2B8C6', bodyBg: '#FDF7F8', cardBg: '#FFFFFF', cardBorder: '#F0D9DF',
      textDark: '#2A181D', textMuted: '#6E4C55', priceColor: '#8B1E3F',
      footerBg: '#741734', footerText: '#FFF8F9', badgeStyle: 'pill',
      ornament: 'hearts_roses'
    },
    {
      id: 3, key: 'stpatricks', name: "St. Patrick's Day", shortName: "St. Patrick's",
      headerBg: '#125937', headerGradEnd: '#0A3B23', headerText: '#F6FBF7',
      accent: '#1E7E4E', accentText: '#FFFFFF',
      gold: '#D8B442', bodyBg: '#F6FAF7', cardBg: '#FFFFFF', cardBorder: '#D8E8DD',
      textDark: '#18291F', textMuted: '#4D6656', priceColor: '#125937',
      footerBg: '#0E482C', footerText: '#F6FBF7', badgeStyle: 'pill',
      ornament: 'shamrocks'
    },
    {
      id: 4, key: 'easter', name: 'Easter', shortName: 'Easter',
      headerBg: '#5C4B8A', headerGradEnd: '#413366', headerText: '#FAF8FD',
      accent: '#4A7C59', accentText: '#FFFFFF',
      gold: '#E8C55A', bodyBg: '#FAF8FD', cardBg: '#FFFFFF', cardBorder: '#E5DFF0',
      textDark: '#241F33', textMuted: '#635C75', priceColor: '#5C4B8A',
      footerBg: '#4C3D75', footerText: '#FAF8FD', badgeStyle: 'pill',
      ornament: 'spring_tulips'
    },
    {
      id: 5, key: 'mothers', name: "Mother's Day", shortName: "Mother's Day",
      headerBg: '#9B3058', headerGradEnd: '#6E1E3C', headerText: '#FFF9FB',
      accent: '#C45379', accentText: '#FFFFFF',
      gold: '#E8C38E', bodyBg: '#FDF8FA', cardBg: '#FFFFFF', cardBorder: '#EEDCE3',
      textDark: '#2B1B22', textMuted: '#6E525E', priceColor: '#9B3058',
      footerBg: '#822548', footerText: '#FFF9FB', badgeStyle: 'pill',
      ornament: 'floral_peony'
    },
    {
      id: 6, key: 'fathers', name: "Father's Day", shortName: "Father's Day",
      headerBg: '#1A365D', headerGradEnd: '#10233E', headerText: '#F7F9FC',
      accent: '#7C4D2B', accentText: '#FFFFFF',
      gold: '#CFA448', bodyBg: '#F7F8FA', cardBg: '#FFFFFF', cardBorder: '#DCE2EB',
      textDark: '#1A2433', textMuted: '#536073', priceColor: '#1A365D',
      footerBg: '#152C4D', footerText: '#F7F9FC', badgeStyle: 'pill',
      ornament: 'pines_crest'
    },
    {
      id: 7, key: 'july4', name: 'Fourth of July', shortName: '4th of July',
      headerBg: '#162F5B', headerGradEnd: '#0D1E3D', headerText: '#FFFFFF',
      accent: '#A62639', accentText: '#FFFFFF',
      gold: '#E2BE5B', bodyBg: '#F9F9FB', cardBg: '#FFFFFF', cardBorder: '#DDE1EB',
      textDark: '#182133', textMuted: '#535D70', priceColor: '#162F5B',
      footerBg: '#13284D', footerText: '#FFFFFF', badgeStyle: 'pill',
      ornament: 'stars_fireworks'
    },
    {
      id: 8, key: 'halloween', name: 'Halloween', shortName: 'Halloween',
      headerBg: '#2C1E35', headerGradEnd: '#1B1122', headerText: '#FFF8F0',
      accent: '#C85A17', accentText: '#FFFFFF',
      gold: '#EC9F2E', bodyBg: '#FCF8F3', cardBg: '#FFFFFF', cardBorder: '#EADCCF',
      textDark: '#261C18', textMuted: '#69554C', priceColor: '#B54E10',
      footerBg: '#2C1E35', footerText: '#FFF8F0', badgeStyle: 'pill',
      ornament: 'autumn_pumpkin'
    },
    {
      id: 9, key: 'thanksgiving', name: 'Thanksgiving', shortName: 'Thanksgiving',
      headerBg: '#6B3410', headerGradEnd: '#472108', headerText: '#FFF9F0',
      accent: '#8E2934', accentText: '#FFFFFF',
      gold: '#DEA53B', bodyBg: '#FCF8F2', cardBg: '#FFFFFF', cardBorder: '#E8DBC8',
      textDark: '#291D14', textMuted: '#6B5848', priceColor: '#6B3410',
      footerBg: '#572A0C', footerText: '#FFF9F0', badgeStyle: 'pill',
      ornament: 'harvest_leaves'
    },
    {
      id: 10, key: 'christmas', name: 'Christmas', shortName: 'Christmas',
      headerBg: '#184231', headerGradEnd: '#0E2B1F', headerText: '#FAF7F0',
      accent: '#9B1D26', accentText: '#FFFFFF',
      gold: '#D8B24A', bodyBg: '#FAF7F2', cardBg: '#FFFFFF', cardBorder: '#E6DDD0',
      textDark: '#1E2421', textMuted: '#5B635E', priceColor: '#184231',
      footerBg: '#153A2B', footerText: '#FAF7F0', badgeStyle: 'pill',
      ornament: 'holly_pine'
    },
    {
      id: 11, key: 'newyear', name: 'New Year', shortName: 'New Year',
      headerBg: '#181A20', headerGradEnd: '#0D0E12', headerText: '#FBF7EC',
      accent: '#9A7420', accentText: '#FFFFFF',
      gold: '#E5C36B', bodyBg: '#FAF9F5', cardBg: '#FFFFFF', cardBorder: '#E6E0D0',
      textDark: '#1B1C20', textMuted: '#5D5E66', priceColor: '#181A20',
      footerBg: '#181A20', footerText: '#FBF7EC', badgeStyle: 'pill',
      ornament: 'starbursts'
    },
    {
      id: 12, key: 'presidents', name: "President's Day", shortName: "President's",
      headerBg: '#1B3258', headerGradEnd: '#10203B', headerText: '#F8FAFC',
      accent: '#8C2332', accentText: '#FFFFFF',
      gold: '#D0A83F', bodyBg: '#F8F9FB', cardBg: '#FFFFFF', cardBorder: '#DCE1EB',
      textDark: '#192233', textMuted: '#556073', priceColor: '#1B3258',
      footerBg: '#16294A', footerText: '#F8FAFC', badgeStyle: 'pill',
      ornament: 'laurel_stars'
    },
    {
      id: 13, key: 'veterans', name: 'Veterans Day', shortName: 'Veterans Day',
      headerBg: '#172B4D', headerGradEnd: '#0D1B33', headerText: '#F8FAFC',
      accent: '#8B1E2D', accentText: '#FFFFFF',
      gold: '#D5AA3E', bodyBg: '#F8F9FA', cardBg: '#FFFFFF', cardBorder: '#DCE0E8',
      textDark: '#182130', textMuted: '#545E6E', priceColor: '#172B4D',
      footerBg: '#132442', footerText: '#F8FAFC', badgeStyle: 'pill',
      ornament: 'honor_stars'
    }
  ];

  function resolveTemplate(ref) {
    if (!ref) return TEMPLATES[0];
    if (typeof ref === 'object' && ref.key) return ref;
    const num = Number(ref);
    if (!isNaN(num) && num >= 1 && num <= TEMPLATES.length) {
      return TEMPLATES.find(t => t.id === num) || TEMPLATES[0];
    }
    const s = String(ref).toLowerCase().trim().replace(/[^a-z0-9]/g, '');
    return TEMPLATES.find(t =>
      t.key === s ||
      t.name.toLowerCase().replace(/[^a-z0-9]/g, '') === s ||
      t.shortName.toLowerCase().replace(/[^a-z0-9]/g, '') === s
    ) || TEMPLATES[0];
  }

  // =========================================================================
  // 2. FULFILLMENT NORMALIZATION & DATE FORMATTING
  // =========================================================================
  function normalizeFulfillment(type) {
    const s = String(type || 'both').toLowerCase().trim();
    if (s === 'predelivery' || s === 'predelivery_only' || s === 'pre-delivery' || s === 'pre_delivery') {
      return 'predelivery';
    }
    if (s === 'pickup' || s === 'location_pickup' || s === 'location_only' || s === 'location') {
      return 'pickup';
    }
    return 'both';
  }

  function toDbPromotionType(type) {
    const n = normalizeFulfillment(type);
    if (n === 'predelivery') return 'predelivery_only';
    if (n === 'pickup') return 'location_only';
    return 'both';
  }

  function getFulfillmentMeta(type) {
    const kind = normalizeFulfillment(type);
    if (kind === 'predelivery') {
      return {
        kind: 'predelivery',
        badgeText: 'PRE-DELIVERY',
        ctaText: 'Pre-Order Now →',
        qrLabel: 'Scan to Pre-Order',
        shortLabel: 'Pre-Delivery'
      };
    }
    if (kind === 'pickup') {
      return {
        kind: 'pickup',
        badgeText: 'LOCATION PICK-UP',
        ctaText: 'Shop the Offer →',
        qrLabel: 'Scan to Shop',
        shortLabel: 'Location Pick-Up'
      };
    }
    return {
      kind: 'both',
      badgeText: 'PRE-DELIVERY & LOCATION PICK-UP',
      ctaText: 'Pre-Order or Shop Pickup →',
      qrLabel: 'Scan to Order',
      shortLabel: 'Pre-Delivery & Pick-Up'
    };
  }

  const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function parseLocalDate(str) {
    if (!str) return null;
    if (str instanceof Date && !isNaN(str.getTime())) {
      return new Date(str.getFullYear(), str.getMonth(), str.getDate());
    }
    const clean = String(str).trim().split('T')[0];
    const m = clean.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (m) {
      return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    }
    const d = new Date(str);
    return isNaN(d.getTime()) ? null : new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }

  function formatSingleDate(d, includeYear) {
    const m = MONTHS_SHORT[d.getMonth()];
    const day = d.getDate();
    return includeYear ? (m + ' ' + day + ', ' + d.getFullYear()) : (m + ' ' + day);
  }

  function formatDateRange(startStr, endStr) {
    const s = parseLocalDate(startStr);
    const e = parseLocalDate(endStr);
    if (s && e) {
      if (s.getTime() === e.getTime()) {
        return 'Available ' + formatSingleDate(s, true);
      }
      if (s.getFullYear() === e.getFullYear()) {
        return 'Available ' + formatSingleDate(s, false) + ' – ' + formatSingleDate(e, true);
      }
      return 'Available ' + formatSingleDate(s, true) + ' – ' + formatSingleDate(e, true);
    }
    if (s) return 'Available starting ' + formatSingleDate(s, true);
    if (e) return 'Available through ' + formatSingleDate(e, true);
    return 'Limited-Time Offer';
  }

  function formatShortCutoff(endStr) {
    const e = parseLocalDate(endStr);
    if (!e) return 'Order Online · Local Delivery';
    return 'Order by ' + formatSingleDate(e, false) + ' · Local Delivery';
  }

  // =========================================================================
  // 3. PRODUCT PRICING & NORMALIZATION
  // =========================================================================
  function computeProductPricing(prod, defaultDiscountType, defaultDiscountValue) {
    const reg = Number(prod.price || prod.regular_price || 0);
    const dtype = prod.discount_type || defaultDiscountType || 'none';
    const dval = Number(prod.discount_value !== undefined ? prod.discount_value : (defaultDiscountValue || 0));
    let sale = reg;
    let badge = '';

    if (dtype === 'percent' && dval > 0) {
      sale = Math.max(0, reg * (1 - dval / 100));
      const pct = Math.round(dval * 10) / 10;
      badge = pct + '% OFF';
    } else if (dtype === 'fixed' && dval > 0) {
      sale = Math.max(0, reg - dval);
      badge = '$' + (Number.isInteger(dval) ? dval : dval.toFixed(2)) + ' OFF';
    } else if (dtype === 'sale' && dval > 0 && dval < reg) {
      sale = dval;
      const pct = Math.round(((reg - sale) / reg) * 100);
      badge = pct > 0 ? (pct + '% OFF') : 'SPECIAL';
    }

    const hasDiscount = badge !== '' && sale < reg - 0.001;
    return {
      name: prod.name || 'Farm Product',
      unit: prod.unit || prod.unit_type || '',
      imageUrl: prod.image_url || prod.imageUrl || '',
      regPrice: reg,
      salePrice: hasDiscount ? sale : reg,
      hasDiscount: hasDiscount,
      badge: badge
    };
  }

  function normalizeCampaignData(raw) {
    const d = raw || {};
    const tpl = resolveTemplate(d.template || d.template_id || d.templateKey || 1);
    const fulfillment = getFulfillmentMeta(d.fulfillment || d.promotion_type || 'both');
    const startDate = d.startDate || d.orders_open_date || d.start_date || '';
    const endDate = d.endDate || d.orders_close_date || d.end_date || '';
    const dateLabel = formatDateRange(startDate, endDate);
    const producerName = (d.producerName || d.vendorName || (d.vendor && d.vendor.name) || 'Local Producer').trim();
    const producerLogo = d.producerLogo || (d.vendor && d.vendor.logo_url) || '';
    const headline = (d.headline || 'Seasonal Farm Special').trim();
    const message = (d.message || '').trim();
    const locations = Array.isArray(d.locations) ? d.locations : (d.location ? [d.location] : []);
    const discountType = d.discountType || d.discount_type || 'none';
    const discountValue = Number(d.discountValue !== undefined ? d.discountValue : (d.discount_value || 0));
    const products = (Array.isArray(d.products) ? d.products : []).slice(0, 6).map(p =>
      computeProductPricing(p, discountType, discountValue)
    );
    const campaignId = d.campaignId || d.id || '';
    const promoUrl = d.promoUrl || (campaignId ? (SITE_URL + '/promo.html?c=' + encodeURIComponent(campaignId)) : SITE_URL);
    const predeliveryNote = d.predeliveryNote || formatShortCutoff(endDate);

    return {
      template: tpl,
      fulfillment: fulfillment,
      startDate: startDate,
      endDate: endDate,
      dateLabel: dateLabel,
      producerName: producerName,
      producerLogo: producerLogo,
      headline: headline,
      message: message,
      locations: locations,
      products: products,
      discountType: discountType,
      discountValue: discountValue,
      campaignId: campaignId,
      promoUrl: promoUrl,
      predeliveryNote: predeliveryNote
    };
  }

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // =========================================================================
  // 4. PURE-JS QR CODE GENERATOR (Byte mode, Versions 1..10, ECC Level M)
  // =========================================================================
  const QR = (function () {
    const EXP = new Uint8Array(512);
    const LOG = new Uint8Array(256);
    let x = 1;
    for (let i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11D;
    }
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];

    function gfMul(a, b) {
      return (a === 0 || b === 0) ? 0 : EXP[LOG[a] + LOG[b]];
    }

    function rsPoly(ecCount) {
      let poly = [1];
      for (let i = 0; i < ecCount; i++) {
        const next = new Array(poly.length + 1).fill(0);
        const factor = EXP[i];
        for (let j = 0; j < poly.length; j++) {
          next[j] ^= poly[j];
          next[j + 1] ^= gfMul(poly[j], factor);
        }
        poly = next;
      }
      return poly;
    }

    function rsRemainder(data, ecCount) {
      const gen = rsPoly(ecCount);
      const res = new Array(ecCount).fill(0);
      for (let i = 0; i < data.length; i++) {
        const factor = data[i] ^ res[0];
        res.shift();
        res.push(0);
        for (let j = 0; j < ecCount; j++) {
          res[j] ^= gfMul(gen[j + 1], factor);
        }
      }
      return res;
    }

    // ECC Level M table for Versions 1..10:
    // [version, totalCodewords, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data, alignCenters]
    const VER_M = [
      null,
      [1,  26, 10, 1, 16, 0,  0, []],
      [2,  44, 16, 1, 28, 0,  0, [6, 18]],
      [3,  70, 26, 1, 44, 0,  0, [6, 22]],
      [4, 100, 18, 2, 32, 0,  0, [6, 26]],
      [5, 134, 24, 2, 43, 0,  0, [6, 30]],
      [6, 172, 16, 4, 27, 0,  0, [6, 34]],
      [7, 196, 18, 4, 31, 0,  0, [6, 22, 38]],
      [8, 242, 22, 2, 38, 2, 39, [6, 24, 42]],
      [9, 292, 22, 3, 36, 2, 37, [6, 26, 46]],
      [10,346, 26, 4, 43, 1, 44, [6, 28, 50]]
    ];

    function utf8Bytes(str) {
      const out = [];
      for (let i = 0; i < str.length; i++) {
        let c = str.charCodeAt(i);
        if (c < 0x80) out.push(c);
        else if (c < 0x800) { out.push(0xC0 | (c >> 6), 0x80 | (c & 0x3F)); }
        else { out.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 0x3F), 0x80 | (c & 0x3F)); }
      }
      return out;
    }

    function encode(text) {
      const bytes = utf8Bytes(String(text || SITE_URL));
      let ver = 1;
      for (; ver <= 10; ver++) {
        const info = VER_M[ver];
        const dataCap = info[3] * info[4] + info[5] * info[6];
        const headerBits = 4 + (ver <= 9 ? 8 : 16);
        const maxBytes = Math.floor((dataCap * 8 - headerBits) / 8);
        if (bytes.length <= maxBytes) break;
      }
      if (ver > 10) {
        ver = 10;
        bytes.length = 213;
      }
      const info = VER_M[ver];
      const ecPerBlock = info[2];
      const g1Blocks = info[3], g1Data = info[4];
      const g2Blocks = info[5], g2Data = info[6];
      const dataCap = g1Blocks * g1Data + g2Blocks * g2Data;

      // Bit buffer
      const bits = [];
      function pushBits(val, len) {
        for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
      }
      pushBits(0b0100, 4); // Byte mode
      pushBits(bytes.length, ver <= 9 ? 8 : 16);
      for (let i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);
      const maxBits = dataCap * 8;
      const term = Math.min(4, maxBits - bits.length);
      for (let i = 0; i < term; i++) bits.push(0);
      while (bits.length % 8 !== 0) bits.push(0);

      const dataCW = [];
      for (let i = 0; i < bits.length; i += 8) {
        let b = 0;
        for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
        dataCW.push(b);
      }
      const pads = [0xEC, 0x11];
      let pi = 0;
      while (dataCW.length < dataCap) dataCW.push(pads[(pi++) & 1]);

      // Split into blocks + compute RS
      const blocks = [];
      const ecBlocks = [];
      let offset = 0;
      for (let b = 0; b < g1Blocks; b++) {
        const blk = dataCW.slice(offset, offset + g1Data);
        offset += g1Data;
        blocks.push(blk);
        ecBlocks.push(rsRemainder(blk, ecPerBlock));
      }
      for (let b = 0; b < g2Blocks; b++) {
        const blk = dataCW.slice(offset, offset + g2Data);
        offset += g2Data;
        blocks.push(blk);
        ecBlocks.push(rsRemainder(blk, ecPerBlock));
      }

      // Interleave
      const finalCW = [];
      const maxDataLen = Math.max(g1Data, g2Data);
      for (let i = 0; i < maxDataLen; i++) {
        for (let b = 0; b < blocks.length; b++) {
          if (i < blocks[b].length) finalCW.push(blocks[b][i]);
        }
      }
      for (let i = 0; i < ecPerBlock; i++) {
        for (let b = 0; b < ecBlocks.length; b++) {
          finalCW.push(ecBlocks[b][i]);
        }
      }

      // Build matrix
      const size = ver * 4 + 17;
      const mat = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
      const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

      function setFunc(r, c, val) {
        if (r >= 0 && r < size && c >= 0 && c < size) {
          mat[r][c] = val ? 1 : 0;
          isFunc[r][c] = 1;
        }
      }

      function drawFinder(r, c) {
        for (let dr = -1; dr <= 7; dr++) {
          for (let dc = -1; dc <= 7; dc++) {
            const rr = r + dr, cc = c + dc;
            if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
            const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
            const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
            const inCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
            setFunc(rr, cc, inOuter && (onBorder || inCenter) ? 1 : 0);
          }
        }
      }

      drawFinder(0, 0);
      drawFinder(0, size - 7);
      drawFinder(size - 7, 0);

      // Timing patterns
      for (let i = 8; i < size - 8; i++) {
        setFunc(6, i, (i & 1) === 0 ? 1 : 0);
        setFunc(i, 6, (i & 1) === 0 ? 1 : 0);
      }

      // Alignment patterns
      const centers = info[7];
      for (let i = 0; i < centers.length; i++) {
        for (let j = 0; j < centers.length; j++) {
          const cr = centers[i], cc = centers[j];
          if ((cr === 6 && cc === 6) || (cr === 6 && cc === size - 7) || (cr === size - 7 && cc === 6)) continue;
          for (let dr = -2; dr <= 2; dr++) {
            for (let dc = -2; dc <= 2; dc++) {
              const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
              setFunc(cr + dr, cc + dc, dark ? 1 : 0);
            }
          }
        }
      }

      // Reserve format info + dark module
      for (let i = 0; i <= 8; i++) {
        if (i !== 6) { setFunc(8, i, 0); setFunc(i, 8, 0); }
      }
      for (let i = 0; i < 8; i++) setFunc(8, size - 1 - i, 0);
      for (let i = 0; i < 7; i++) setFunc(size - 1 - i, 8, 0);
      setFunc(size - 8, 8, 1);

      // Version info for ver >= 7
      if (ver >= 7) {
        let vInfo = ver << 12;
        for (let i = 0; i < 6; i++) {
          if (vInfo & (1 << (17 - i))) vInfo ^= 0x1F25 << (5 - i);
        }
        vInfo = (ver << 12) | vInfo;
        for (let i = 0; i < 18; i++) {
          const bit = (vInfo >> i) & 1;
          const r = Math.floor(i / 3);
          const c = size - 11 + (i % 3);
          setFunc(r, c, bit);
          setFunc(c, r, bit);
        }
      }

      // Place data bits
      let bitIdx = 0;
      const totalDataBits = finalCW.length * 8;
      for (let right = size - 1; right >= 1; right -= 2) {
        if (right === 6) right = 5;
        const upward = (((size - 1 - right) >> 1) & 1) === 0;
        for (let vert = 0; vert < size; vert++) {
          const r = upward ? (size - 1 - vert) : vert;
          for (let j = 0; j < 2; j++) {
            const c = right - j;
            if (!isFunc[r][c]) {
              let bit = 0;
              if (bitIdx < totalDataBits) {
                bit = (finalCW[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
              }
              bitIdx++;
              mat[r][c] = bit;
            }
          }
        }
      }

      // Format info bits for ECC M (00) + mask (0..7)
      function formatBits(mask) {
        const data = (0b00 << 3) | mask; // ECC M = 00
        let rem = data << 10;
        for (let i = 0; i < 5; i++) {
          if (rem & (1 << (14 - i))) rem ^= 0x537 << (4 - i);
        }
        return ((data << 10) | rem) ^ 0x5412;
      }

      function applyMask(mask) {
        const m = mat.map(row => Int8Array.from(row));
        for (let r = 0; r < size; r++) {
          for (let c = 0; c < size; c++) {
            if (isFunc[r][c]) continue;
            let inv = false;
            switch (mask) {
              case 0: inv = ((r + c) & 1) === 0; break;
              case 1: inv = (r & 1) === 0; break;
              case 2: inv = (c % 3) === 0; break;
              case 3: inv = ((r + c) % 3) === 0; break;
              case 4: inv = (((r >> 1) + Math.floor(c / 3)) & 1) === 0; break;
              case 5: inv = ((r * c) % 2 + (r * c) % 3) === 0; break;
              case 6: inv = ((((r * c) % 2) + ((r * c) % 3)) & 1) === 0; break;
              case 7: inv = ((((r + c) % 2) + ((r * c) % 3)) & 1) === 0; break;
            }
            if (inv) m[r][c] ^= 1;
          }
        }
        const fb = formatBits(mask);
        const coords1 = [
          [8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[8,7],[8,8],
          [7,8],[5,8],[4,8],[3,8],[2,8],[1,8],[0,8]
        ];
        for (let i = 0; i < 15; i++) {
          const bit = (fb >> (14 - i)) & 1;
          m[coords1[i][0]][coords1[i][1]] = bit;
          if (i < 7) m[size - 1 - i][8] = bit;
          else m[8][size - 15 + i] = bit;
        }
        return m;
      }

      function penalty(m) {
        let p = 0;
        for (let r = 0; r < size; r++) {
          let run = 1;
          for (let c = 1; c < size; c++) {
            if (m[r][c] === m[r][c - 1]) { run++; if (run === 5) p += 3; else if (run > 5) p += 1; }
            else run = 1;
          }
        }
        for (let c = 0; c < size; c++) {
          let run = 1;
          for (let r = 1; r < size; r++) {
            if (m[r][c] === m[r - 1][c]) { run++; if (run === 5) p += 3; else if (run > 5) p += 1; }
            else run = 1;
          }
        }
        for (let r = 0; r < size - 1; r++) {
          for (let c = 0; c < size - 1; c++) {
            const v = m[r][c];
            if (v === m[r][c + 1] && v === m[r + 1][c] && v === m[r + 1][c + 1]) p += 3;
          }
        }
        return p;
      }

      let best = null, bestScore = Infinity;
      for (let mask = 0; mask < 8; mask++) {
        const cand = applyMask(mask);
        const sc = penalty(cand);
        if (sc < bestScore) { bestScore = sc; best = cand; }
      }
      return { size: size, modules: best };
    }

    function toSVG(text, pxSize, darkColor, lightColor) {
      const qr = encode(text);
      const quiet = 2;
      const total = qr.size + quiet * 2;
      const dark = darkColor || '#111111';
      const light = lightColor || '#FFFFFF';
      let d = '';
      for (let r = 0; r < qr.size; r++) {
        for (let c = 0; c < qr.size; c++) {
          if (qr.modules[r][c] === 1) {
            d += 'M' + (c + quiet) + ',' + (r + quiet) + 'h1v1h-1z';
          }
        }
      }
      const s = pxSize || 110;
      return '<svg xmlns="http://www.w3.org/2000/svg" width="' + s + '" height="' + s + '" viewBox="0 0 ' + total + ' ' + total + '" shape-rendering="crispEdges" role="img" aria-label="QR Code">'
        + '<rect width="' + total + '" height="' + total + '" fill="' + light + '"/>'
        + '<path d="' + d + '" fill="' + dark + '"/></svg>';
    }

    function drawOnCanvas(ctx, text, x, y, boxSize, darkColor, lightColor) {
      const qr = encode(text);
      const quiet = 2;
      const total = qr.size + quiet * 2;
      const cell = boxSize / total;
      ctx.save();
      ctx.fillStyle = lightColor || '#FFFFFF';
      ctx.fillRect(x, y, boxSize, boxSize);
      ctx.fillStyle = darkColor || '#111111';
      for (let r = 0; r < qr.size; r++) {
        for (let c = 0; c < qr.size; c++) {
          if (qr.modules[r][c] === 1) {
            ctx.fillRect(
              x + (c + quiet) * cell,
              y + (r + quiet) * cell,
              Math.ceil(cell),
              Math.ceil(cell)
            );
          }
        }
      }
      ctx.restore();
    }

    return { encode: encode, toSVG: toSVG, drawOnCanvas: drawOnCanvas };
  })();

  // =========================================================================
  // 5. BESPOKE SVG HEADER ORNAMENTS FOR ALL 13 THEMES
  // =========================================================================
  function getOrnamentSVG(ornamentKey, gold, side) {
    const flip = side === 'right' ? ' transform="scale(-1,1) translate(-96,0)"' : '';
    let inner = '';
    switch (ornamentKey) {
      case 'wheat_mountain':
        inner = '<path d="M12 72 Q26 42 48 16 M22 58 Q10 48 14 38 M22 58 Q34 54 36 44 M30 44 Q18 34 22 24 M30 44 Q42 40 44 30 M38 30 Q28 20 32 12 M38 30 Q50 26 52 18" stroke="' + gold + '" stroke-width="2.2" fill="none" stroke-linecap="round"/>'
          + '<ellipse cx="15" cy="40" rx="4" ry="7" transform="rotate(-35 15 40)" fill="' + gold + '" opacity="0.88"/>'
          + '<ellipse cx="35" cy="46" rx="4" ry="7" transform="rotate(30 35 46)" fill="' + gold + '" opacity="0.88"/>'
          + '<ellipse cx="23" cy="26" rx="3.8" ry="6.5" transform="rotate(-35 23 26)" fill="' + gold + '" opacity="0.9"/>'
          + '<ellipse cx="43" cy="32" rx="3.8" ry="6.5" transform="rotate(30 43 32)" fill="' + gold + '" opacity="0.9"/>'
          + '<ellipse cx="48" cy="14" rx="3.5" ry="6" transform="rotate(15 48 14)" fill="' + gold + '"/>'
          + '<path d="M52 74 Q64 52 76 34" stroke="' + gold + '" stroke-width="1.6" fill="none" opacity="0.55" stroke-linecap="round"/>'
          + '<ellipse cx="64" cy="48" rx="3" ry="5.5" transform="rotate(-25 64 48)" fill="' + gold + '" opacity="0.55"/>'
          + '<ellipse cx="75" cy="35" rx="3" ry="5.5" transform="rotate(20 75 35)" fill="' + gold + '" opacity="0.6"/>';
        break;
      case 'hearts_roses':
        inner = '<path d="M30 50 C30 40 16 36 16 46 C16 55 30 64 30 64 C30 64 44 55 44 46 C44 36 30 40 30 50Z" fill="' + gold + '" opacity="0.9"/>'
          + '<path d="M62 28 C62 22 53 20 53 26 C53 31 62 37 62 37 C62 37 71 31 71 26 C71 20 62 22 62 28Z" fill="' + gold + '" opacity="0.68"/>'
          + '<path d="M12 72 Q34 56 54 20" stroke="' + gold + '" stroke-width="1.5" fill="none" opacity="0.6"/>'
          + '<circle cx="48" cy="58" r="3" fill="' + gold + '" opacity="0.5"/>'
          + '<circle cx="20" cy="24" r="2.5" fill="' + gold + '" opacity="0.6"/>';
        break;
      case 'shamrocks':
        inner = '<g fill="' + gold + '" opacity="0.9">'
          + '<circle cx="28" cy="36" r="9"/><circle cx="41" cy="41" r="9"/><circle cx="31" cy="50" r="9"/>'
          + '</g><path d="M30 48 Q24 62 14 72" stroke="' + gold + '" stroke-width="2.4" fill="none" stroke-linecap="round"/>'
          + '<g fill="' + gold + '" opacity="0.55">'
          + '<circle cx="62" cy="24" r="5.5"/><circle cx="70" cy="27" r="5.5"/><circle cx="64" cy="33" r="5.5"/>'
          + '</g><path d="M64 32 Q60 44 54 52" stroke="' + gold + '" stroke-width="1.6" fill="none" opacity="0.55"/>';
        break;
      case 'spring_tulips':
        inner = '<path d="M24 72 Q26 50 32 32" stroke="' + gold + '" stroke-width="2" fill="none" stroke-linecap="round"/>'
          + '<path d="M20 34 C20 20 32 16 32 16 C32 16 44 20 44 34 C44 41 37 44 32 44 C27 44 20 41 20 34Z" fill="' + gold + '" opacity="0.9"/>'
          + '<path d="M26 56 Q12 50 10 38 Q22 44 26 56Z" fill="' + gold + '" opacity="0.65"/>'
          + '<ellipse cx="62" cy="46" rx="10" ry="13" fill="none" stroke="' + gold + '" stroke-width="2" opacity="0.8"/>'
          + '<path d="M53 44 Q62 49 71 44 M54 50 Q62 45 70 50" stroke="' + gold + '" stroke-width="1.5" fill="none" opacity="0.75"/>';
        break;
      case 'floral_peony':
        inner = '<g transform="translate(32,42)" fill="' + gold + '">'
          + '<ellipse cx="0" cy="-12" rx="7" ry="11" opacity="0.85"/>'
          + '<ellipse cx="11" cy="-4" rx="7" ry="11" transform="rotate(72 11 -4)" opacity="0.8"/>'
          + '<ellipse cx="7" cy="10" rx="7" ry="11" transform="rotate(144 7 10)" opacity="0.85"/>'
          + '<ellipse cx="-7" cy="10" rx="7" ry="11" transform="rotate(216 -7 10)" opacity="0.8"/>'
          + '<ellipse cx="-11" cy="-4" rx="7" ry="11" transform="rotate(288 -11 -4)" opacity="0.85"/>'
          + '<circle cx="0" cy="0" r="5" fill="#FFFFFF" opacity="0.65"/>'
          + '</g>'
          + '<path d="M44 52 Q58 58 72 48" stroke="' + gold + '" stroke-width="1.8" fill="none" opacity="0.65"/>'
          + '<ellipse cx="62" cy="30" rx="5" ry="9" transform="rotate(35 62 30)" fill="' + gold + '" opacity="0.55"/>'
          + '<ellipse cx="70" cy="54" rx="4.5" ry="8" transform="rotate(-30 70 54)" fill="' + gold + '" opacity="0.55"/>';
        break;
      case 'pines_crest':
        inner = '<polygon points="28,14 14,42 22,42 12,64 44,64 34,42 42,42" fill="' + gold + '" opacity="0.88"/>'
          + '<rect x="25.5" y="64" width="5" height="9" fill="' + gold + '" opacity="0.88"/>'
          + '<polygon points="60,26 50,48 56,48 48,66 72,66 64,48 70,48" fill="' + gold + '" opacity="0.55"/>'
          + '<rect x="58" y="66" width="4" height="7" fill="' + gold + '" opacity="0.55"/>';
        break;
      case 'stars_fireworks':
        inner = '<polygon points="30,14 34,26 47,26 36,34 40,46 30,38 20,46 24,34 13,26 26,26" fill="' + gold + '" opacity="0.95"/>'
          + '<polygon points="64,34 66.5,41 74,41 68,45.5 70,53 64,48.5 58,53 60,45.5 54,41 61.5,41" fill="' + gold + '" opacity="0.72"/>'
          + '<polygon points="20,56 22,61 27,61 23,64 24.5,69 20,66 15.5,69 17,64 13,61 18,61" fill="' + gold + '" opacity="0.6"/>'
          + '<line x1="48" y1="16" x2="60" y2="26" stroke="' + gold + '" stroke-width="1.5" opacity="0.5"/>'
          + '<line x1="56" y1="14" x2="66" y2="22" stroke="' + gold + '" stroke-width="1.2" opacity="0.4"/>';
        break;
      case 'autumn_pumpkin':
        inner = '<ellipse cx="32" cy="48" rx="18" ry="14" fill="' + gold + '" opacity="0.88"/>'
          + '<ellipse cx="32" cy="48" rx="10" ry="14" fill="none" stroke="#2C1E35" stroke-width="1.8" opacity="0.45"/>'
          + '<path d="M32 34 Q34 25 40 24" stroke="' + gold + '" stroke-width="3" fill="none" stroke-linecap="round"/>'
          + '<path d="M62 20 A12 12 0 1 0 74 36 A9 9 0 1 1 62 20Z" fill="' + gold + '" opacity="0.72"/>'
          + '<circle cx="16" cy="22" r="2.2" fill="' + gold + '" opacity="0.65"/>';
        break;
      case 'harvest_leaves':
        inner = '<path d="M32 16 L37 30 L50 26 L41 38 L52 48 L36 47 L32 62 L28 47 L12 48 L23 38 L14 26 L27 30 Z" fill="' + gold + '" opacity="0.9"/>'
          + '<line x1="32" y1="60" x2="32" y2="73" stroke="' + gold + '" stroke-width="2.2" stroke-linecap="round"/>'
          + '<ellipse cx="64" cy="30" rx="4" ry="8" transform="rotate(28 64 30)" fill="' + gold + '" opacity="0.65"/>'
          + '<ellipse cx="70" cy="46" rx="3.5" ry="7" transform="rotate(-25 70 46)" fill="' + gold + '" opacity="0.55"/>';
        break;
      case 'holly_pine':
        inner = '<path d="M14 54 Q26 32 46 36 Q38 56 14 54Z" fill="' + gold + '" opacity="0.88"/>'
          + '<path d="M46 36 Q64 26 76 42 Q58 54 46 36Z" fill="' + gold + '" opacity="0.68"/>'
          + '<circle cx="44" cy="38" r="4.2" fill="#E0525B"/>'
          + '<circle cx="50" cy="44" r="4" fill="#E0525B"/>'
          + '<circle cx="38" cy="44" r="3.8" fill="#E0525B"/>'
          + '<polygon points="24,18 26,23 31,23 27,26 28.5,31 24,28 19.5,31 21,26 17,23 22,23" fill="' + gold + '" opacity="0.8"/>';
        break;
      case 'starbursts':
        inner = '<g stroke="' + gold + '" stroke-linecap="round">'
          + '<line x1="32" y1="14" x2="32" y2="54" stroke-width="2.2"/>'
          + '<line x1="12" y1="34" x2="52" y2="34" stroke-width="2.2"/>'
          + '<line x1="18" y1="20" x2="46" y2="48" stroke-width="1.6" opacity="0.8"/>'
          + '<line x1="46" y1="20" x2="18" y2="48" stroke-width="1.6" opacity="0.8"/>'
          + '</g><circle cx="32" cy="34" r="4.5" fill="' + gold + '"/>'
          + '<g stroke="' + gold + '" stroke-linecap="round" opacity="0.65">'
          + '<line x1="66" y1="36" x2="66" y2="60" stroke-width="1.6"/>'
          + '<line x1="54" y1="48" x2="78" y2="48" stroke-width="1.6"/>'
          + '</g><circle cx="66" cy="48" r="2.8" fill="' + gold + '" opacity="0.7"/>'
          + '<circle cx="58" cy="20" r="2.5" fill="' + gold + '" opacity="0.6"/>';
        break;
      case 'laurel_stars':
        inner = '<path d="M22 68 Q16 42 36 18" stroke="' + gold + '" stroke-width="2" fill="none" stroke-linecap="round"/>'
          + '<ellipse cx="18" cy="54" rx="4" ry="7" transform="rotate(-35 18 54)" fill="' + gold + '" opacity="0.85"/>'
          + '<ellipse cx="28" cy="52" rx="4" ry="7" transform="rotate(30 28 52)" fill="' + gold + '" opacity="0.85"/>'
          + '<ellipse cx="20" cy="38" rx="4" ry="7" transform="rotate(-30 20 38)" fill="' + gold + '" opacity="0.9"/>'
          + '<ellipse cx="32" cy="36" rx="4" ry="7" transform="rotate(30 32 36)" fill="' + gold + '" opacity="0.9"/>'
          + '<polygon points="58,24 60.5,31 68,31 62,35.5 64,43 58,38.5 52,43 54,35.5 48,31 55.5,31" fill="' + gold + '" opacity="0.85"/>';
        break;
      case 'honor_stars':
      default:
        inner = '<polygon points="32,16 36,28 49,28 38.5,35.5 42.5,48 32,40.5 21.5,48 25.5,35.5 15,28 28,28" fill="' + gold + '" opacity="0.95"/>'
          + '<line x1="14" y1="58" x2="54" y2="58" stroke="' + gold + '" stroke-width="2.4" opacity="0.8"/>'
          + '<line x1="14" y1="65" x2="46" y2="65" stroke="' + gold + '" stroke-width="1.6" opacity="0.55"/>'
          + '<polygon points="66,30 68,36 74,36 69,39.5 71,45.5 66,42 61,45.5 63,39.5 58,36 64,36" fill="' + gold + '" opacity="0.65"/>';
        break;
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" width="84" height="70" viewBox="0 0 96 80" aria-hidden="true"><g' + flip + '>' + inner + '</g></svg>';
  }

  function getFarmEmblemSVG(color) {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="44" height="22" viewBox="0 0 64 30" aria-hidden="true">'
      + '<path d="M4 26 L22 6 L34 19 L43 10 L60 26 Z" fill="none" stroke="' + color + '" stroke-width="2.6" stroke-linejoin="round"/>'
      + '<path d="M16 14 L22 18 L28 13" fill="none" stroke="' + color + '" stroke-width="1.8" stroke-linecap="round"/>'
      + '<line x1="2" y1="26" x2="62" y2="26" stroke="' + color + '" stroke-width="2" stroke-linecap="round"/>'
      + '</svg>';
  }

  function getProductPlaceholderSVG(name, primaryColor, accentColor) {
    const initials = (name || 'FM').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || 'FM';
    return '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 120 120" aria-hidden="true">'
      + '<rect width="120" height="120" rx="10" fill="#F4EFE6"/>'
      + '<circle cx="60" cy="54" r="30" fill="' + primaryColor + '" opacity="0.12"/>'
      + '<text x="60" y="63" text-anchor="middle" font-family="Georgia,serif" font-size="28" font-weight="700" fill="' + primaryColor + '">' + escHtml(initials) + '</text>'
      + '<path d="M36 96 Q60 88 84 96" stroke="' + accentColor + '" stroke-width="2.5" fill="none" stroke-linecap="round" opacity="0.5"/>'
      + '</svg>';
  }

  // =========================================================================
  // 6. LOCATION & FULFILLMENT SUMMARY HELPERS
  // =========================================================================
  function formatLocationSummary(locations) {
    if (!locations || !locations.length) {
      return { title: 'Local Farm Fresh Pick-Up', address: 'See promo link for hours & details' };
    }
    const first = locations[0];
    const extra = locations.length > 1 ? (' (+' + (locations.length - 1) + ' more)') : '';
    const title = (first.name || 'Local Market') + extra;
    const address = first.address || (locations.length > 1 ? locations.map(l => l.name).join(' · ') : '');
    return { title: title, address: address };
  }

  function renderFulfillmentFooterRows(data, iconColor, textColor) {
    const f = data.fulfillment;
    const loc = formatLocationSummary(data.locations);
    const calSvg = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="' + iconColor + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;margin-top:2px;"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>';
    const pinSvg = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="' + iconColor + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;margin-top:2px;"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>';

    let rows = '';
    if (f.kind === 'predelivery' || f.kind === 'both') {
      rows += '<div style="display:flex;gap:10px;align-items:flex-start;margin-bottom:' + (f.kind === 'both' ? '10px' : '0') + ';">'
        + calSvg
        + '<div style="text-align:left;line-height:1.35;">'
        + '<div style="font-size:12px;font-weight:700;letter-spacing:0.06em;color:' + iconColor + ';text-transform:uppercase;">PRE-DELIVERY</div>'
        + '<div style="font-size:13px;color:' + textColor + ';">' + escHtml(data.predeliveryNote) + '</div>'
        + '</div></div>';
    }
    if (f.kind === 'pickup' || f.kind === 'both') {
      rows += '<div style="display:flex;gap:10px;align-items:flex-start;">'
        + pinSvg
        + '<div style="text-align:left;line-height:1.35;">'
        + '<div style="font-size:12px;font-weight:700;letter-spacing:0.06em;color:' + iconColor + ';text-transform:uppercase;">PICK UP</div>'
        + '<div style="font-size:13px;font-weight:600;color:' + textColor + ';">' + escHtml(loc.title) + '</div>'
        + (loc.address ? '<div style="font-size:12px;color:' + textColor + ';opacity:0.88;">' + escHtml(loc.address) + '</div>' : '')
        + '</div></div>';
    }
    return rows;
  }

  // =========================================================================
  // 7. SOCIAL & PRINT HTML RENDERER (Live Preview & @page Print/PDF)
  // =========================================================================
  function renderPosterCardHTML(raw, mode) {
    const data = normalizeCampaignData(raw);
    const t = data.template;
    const f = data.fulfillment;
    const isSquare = mode === 'social_1x1';
    const isStory = mode === 'social_9x16';
    const isTent = mode === 'print_tent';
    const isHalf = mode === 'print_half';
    const isFlyer = mode === 'print_flyer';

    const maxWidth = isTent ? '380px' : isHalf ? '500px' : isFlyer ? '680px' : isStory ? '400px' : isSquare ? '480px' : '460px';
    const prods = isTent ? data.products.slice(0, 2) : (isSquare ? data.products.slice(0, 2) : data.products.slice(0, isFlyer ? 6 : 4));
    const cols = (prods.length === 1 || isTent) ? 1 : (isFlyer && prods.length >= 3 && prods.length !== 4 ? 3 : 2);
    const qrSize = isTent ? 84 : isFlyer ? 104 : 92;
    const qrSvg = QR.toSVG(data.promoUrl, qrSize, '#111111', '#FFFFFF');

    const prodCards = prods.length ? prods.map(p => {
      const imgHtml = p.imageUrl
        ? '<img src="' + escHtml(p.imageUrl) + '" alt="' + escHtml(p.name) + '" style="width:100%;height:' + (isTent ? '86px' : isFlyer ? '118px' : '108px') + ';object-fit:cover;border-radius:8px;display:block;background:#f4efe6;" onerror="this.remove()">'
        : '<div style="width:100%;height:' + (isTent ? '86px' : isFlyer ? '118px' : '108px') + ';border-radius:8px;overflow:hidden;">' + getProductPlaceholderSVG(p.name, t.headerBg, t.gold) + '</div>';

      const priceHtml = p.hasDiscount
        ? '<div style="display:inline-block;background:' + t.accent + ';color:' + t.accentText + ';font-size:11px;font-weight:700;padding:2px 9px;border-radius:999px;letter-spacing:0.04em;margin-bottom:4px;">' + escHtml(p.badge) + '</div>'
          + '<div style="font-size:12px;color:' + t.textMuted + ';text-decoration:line-through;">Was $' + p.regPrice.toFixed(2) + '</div>'
          + '<div style="font-size:17px;font-weight:800;color:' + t.priceColor + ';line-height:1.15;">Now $' + p.salePrice.toFixed(2) + '</div>'
        : '<div style="font-size:17px;font-weight:800;color:' + t.priceColor + ';margin-top:6px;">$' + p.regPrice.toFixed(2) + '</div>';

      return '<div style="background:' + t.cardBg + ';border:1.5px solid ' + t.cardBorder + ';border-radius:12px;padding:' + (isTent ? '10px' : '12px') + ';display:flex;flex-direction:column;justify-content:space-between;text-align:left;box-shadow:0 2px 6px rgba(0,0,0,0.04);">'
        + '<div>' + imgHtml
        + '<div style="font-weight:700;font-size:' + (isTent ? '13px' : '14px') + ';color:' + t.textDark + ';margin-top:8px;line-height:1.25;">' + escHtml(p.name) + '</div>'
        + (p.unit ? '<div style="font-size:11.5px;color:' + t.textMuted + ';margin-top:2px;">' + escHtml(p.unit) + '</div>' : '')
        + '</div>'
        + '<div style="margin-top:8px;">' + priceHtml + '</div>'
        + '</div>';
    }).join('') : '<div style="grid-column:1/-1;padding:24px;border:1.5px dashed ' + t.cardBorder + ';border-radius:12px;color:' + t.textMuted + ';font-size:13px;">Select products to showcase your farm specials here.</div>';

    const emblem = data.producerLogo
      ? '<img src="' + escHtml(data.producerLogo) + '" alt="' + escHtml(data.producerName) + '" style="max-height:38px;max-width:140px;object-fit:contain;margin-bottom:4px;border-radius:6px;background:rgba(255,255,255,0.92);padding:2px 6px;">'
      : '<div style="margin-bottom:3px;line-height:0;">' + getFarmEmblemSVG(t.gold) + '</div>';

    return '<div class="ffm-tpl-card" data-template="' + t.key + '" data-fulfillment="' + f.kind + '" style="width:100%;max-width:' + maxWidth + ';margin:0 auto;background:' + t.bodyBg + ';border-radius:14px;overflow:hidden;border:1px solid ' + t.cardBorder + ';box-shadow:0 10px 28px rgba(0,0,0,0.12);font-family:-apple-system,BlinkMacSystemFont,\x27Segoe UI\x27,Roboto,sans-serif;color:' + t.textDark + ';">'
      // Top Producer Header Band
      + '<div style="background:linear-gradient(135deg,' + t.headerBg + ' 0%,' + t.headerGradEnd + ' 100%);color:' + t.headerText + ';padding:' + (isTent ? '14px 12px' : '18px 16px') + ';position:relative;display:flex;align-items:center;justify-content:space-between;gap:6px;border-bottom:3px solid ' + t.gold + ';">'
      + '<div style="width:' + (isTent ? '54px' : '76px') + ';flex-shrink:0;opacity:0.95;line-height:0;">' + getOrnamentSVG(t.ornament, t.gold, 'left') + '</div>'
      + '<div style="flex:1;text-align:center;min-width:0;">'
      + emblem
      + '<div style="font-family:Georgia,\x27Times New Roman\x27,serif;font-size:' + (isTent ? '16px' : isFlyer ? '23px' : '19px') + ';font-weight:700;letter-spacing:0.09em;text-transform:uppercase;line-height:1.15;word-break:break-word;">' + escHtml(data.producerName) + '</div>'
      + (t.key !== 'standard' ? '<div style="font-size:10.5px;letter-spacing:0.14em;text-transform:uppercase;color:' + t.gold + ';margin-top:4px;font-weight:600;">' + escHtml(t.name) + '</div>' : '')
      + '</div>'
      + '<div style="width:' + (isTent ? '54px' : '76px') + ';flex-shrink:0;opacity:0.95;line-height:0;">' + getOrnamentSVG(t.ornament, t.gold, 'right') + '</div>'
      + '</div>'
      // Headline + Fulfillment + Dates
      + '<div style="padding:' + (isTent ? '14px 14px 10px' : isStory ? '24px 20px 14px' : '18px 20px 12px') + ';text-align:center;">'
      + '<div style="font-family:Georgia,\x27Times New Roman\x27,serif;font-size:' + (isTent ? '24px' : isFlyer ? '34px' : '28px') + ';font-weight:700;color:' + t.headerBg + ';line-height:1.12;margin:0 0 10px;">' + escHtml(data.headline) + '</div>'
      + '<div style="display:inline-block;background:' + t.accent + ';color:' + t.accentText + ';font-size:' + (isTent ? '10.5px' : '12px') + ';font-weight:700;letter-spacing:0.09em;padding:5px 16px;border-radius:999px;text-transform:uppercase;">' + escHtml(f.badgeText) + '</div>'
      + '<div style="font-size:' + (isTent ? '12.5px' : '14px') + ';font-weight:600;color:' + t.textDark + ';margin-top:8px;">' + escHtml(data.dateLabel) + '</div>'
      + (data.message ? '<div style="font-size:13px;color:' + t.textMuted + ';margin-top:6px;line-height:1.4;max-width:460px;margin-left:auto;margin-right:auto;">' + escHtml(data.message) + '</div>' : '')
      + '</div>'
      // Product Showcase Grid
      + '<div style="padding:' + (isTent ? '4px 14px 14px' : '6px 18px 18px') + ';display:grid;grid-template-columns:repeat(' + cols + ',minmax(0,1fr));gap:' + (isTent ? '10px' : '12px') + ';">'
      + prodCards
      + '</div>'
      // Footer Band with Fulfillment Info + Scannable QR Code + Attribution
      + '<div style="background:' + t.footerBg + ';color:' + t.footerText + ';padding:' + (isTent ? '12px 14px 10px' : '14px 18px 10px') + ';border-top:2px solid ' + t.gold + ';">'
      + '<div style="display:flex;align-items:center;justify-content:space-between;gap:14px;">'
      + '<div style="flex:1;min-width:0;">' + renderFulfillmentFooterRows(data, t.gold, t.footerText) + '</div>'
      + '<div style="flex-shrink:0;text-align:center;">'
      + '<div style="background:#FFFFFF;padding:5px;border-radius:8px;display:inline-block;line-height:0;box-shadow:0 2px 6px rgba(0,0,0,0.2);">' + qrSvg + '</div>'
      + '<div style="font-size:11px;font-weight:600;color:' + t.footerText + ';margin-top:4px;letter-spacing:0.02em;">' + escHtml(f.qrLabel) + '</div>'
      + '</div>'
      + '</div>'
      + '<div style="margin-top:10px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.18);text-align:center;font-size:11px;color:' + t.footerText + ';opacity:0.86;letter-spacing:0.02em;">' + FOOTER_ATTRIBUTION + '</div>'
      + '</div>'
      + '</div>';
  }

  function renderSocialHTML(data, format) {
    return renderPosterCardHTML(data, format || 'social_4x5');
  }

  function renderPrintHTML(data, format) {
    return renderPosterCardHTML(data, format || 'print_flyer');
  }

  // =========================================================================
  // 8. RESPONSIVE 600PX EMAIL HTML & PLAIN-TEXT RENDERER
  // =========================================================================
  function renderEmailHTML(raw) {
    const data = normalizeCampaignData(raw);
    const t = data.template;
    const f = data.fulfillment;
    const loc = formatLocationSummary(data.locations);
    const prods = data.products.slice(0, 6);

    // Build 2-column table rows for email client compatibility
    let productRows = '';
    for (let i = 0; i < prods.length; i += 2) {
      const pair = [prods[i], prods[i + 1]];
      productRows += '<tr>';
      for (let j = 0; j < 2; j++) {
        const p = pair[j];
        if (!p) {
          productRows += '<td width="50%" style="padding:6px;"></td>';
          continue;
        }
        const imgBlock = p.imageUrl
          ? '<img src="' + escHtml(p.imageUrl) + '" alt="' + escHtml(p.name) + '" width="230" style="width:100%;max-width:230px;height:130px;object-fit:cover;border-radius:8px;display:block;border:0;">'
          : '<div style="width:100%;height:110px;background:#F4EFE6;border-radius:8px;text-align:center;line-height:110px;font-family:Georgia,serif;font-size:26px;font-weight:bold;color:' + t.headerBg + ';">'
            + escHtml((p.name || 'FM').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('')) + '</div>';

        const priceBlock = p.hasDiscount
          ? '<div style="margin-top:8px;"><span style="display:inline-block;background:' + t.accent + ';color:' + t.accentText + ';font-size:11px;font-weight:700;padding:2px 9px;border-radius:999px;letter-spacing:0.04em;">' + escHtml(p.badge) + '</span></div>'
            + '<div style="font-size:12px;color:' + t.textMuted + ';text-decoration:line-through;margin-top:4px;">Was $' + p.regPrice.toFixed(2) + '</div>'
            + '<div style="font-size:18px;font-weight:800;color:' + t.priceColor + ';">Now $' + p.salePrice.toFixed(2) + '</div>'
          : '<div style="font-size:18px;font-weight:800;color:' + t.priceColor + ';margin-top:8px;">$' + p.regPrice.toFixed(2) + '</div>';

        productRows += '<td width="50%" valign="top" style="padding:6px;">'
          + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:' + t.cardBg + ';border:1px solid ' + t.cardBorder + ';border-radius:10px;">'
          + '<tr><td style="padding:12px;text-align:left;font-family:-apple-system,BlinkMacSystemFont,\x27Segoe UI\x27,Roboto,Arial,sans-serif;">'
          + imgBlock
          + '<div style="font-size:15px;font-weight:700;color:' + t.textDark + ';margin-top:10px;line-height:1.25;">' + escHtml(p.name) + '</div>'
          + (p.unit ? '<div style="font-size:12px;color:' + t.textMuted + ';margin-top:2px;">' + escHtml(p.unit) + '</div>' : '')
          + priceBlock
          + '</td></tr></table></td>';
      }
      productRows += '</tr>';
    }

    let fulfillmentLines = '';
    if (f.kind === 'predelivery' || f.kind === 'both') {
      fulfillmentLines += '<div style="margin-bottom:' + (f.kind === 'both' ? '8px' : '0') + ';font-size:13.5px;color:' + t.textDark + ';">'
        + '<strong style="color:' + t.headerBg + ';">PRE-DELIVERY:</strong> ' + escHtml(data.predeliveryNote) + '</div>';
    }
    if (f.kind === 'pickup' || f.kind === 'both') {
      fulfillmentLines += '<div style="font-size:13.5px;color:' + t.textDark + ';">'
        + '<strong style="color:' + t.headerBg + ';">PICK UP:</strong> ' + escHtml(loc.title)
        + (loc.address ? '<br><span style="color:' + t.textMuted + ';font-size:12.5px;">' + escHtml(loc.address) + '</span>' : '')
        + '</div>';
    }

    const unsubUrl = SITE_URL + '/account.html?unsubscribe=1';

    return '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">'
      + '<title>' + escHtml(data.headline) + ' — ' + escHtml(data.producerName) + '</title></head>'
      + '<body style="margin:0;padding:0;background-color:#EFECE6;font-family:-apple-system,BlinkMacSystemFont,\x27Segoe UI\x27,Roboto,Arial,sans-serif;">'
      + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#EFECE6;padding:20px 10px;">'
      + '<tr><td align="center">'
      + '<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:' + t.bodyBg + ';border-radius:12px;overflow:hidden;border:1px solid ' + t.cardBorder + ';">'
      // Header Band
      + '<tr><td align="center" style="background:' + t.headerBg + ';padding:22px 24px;border-bottom:3px solid ' + t.gold + ';">'
      + (data.producerLogo ? '<img src="' + escHtml(data.producerLogo) + '" alt="' + escHtml(data.producerName) + '" style="max-height:42px;margin-bottom:8px;border-radius:6px;background:#fff;padding:2px 6px;"><br>' : '')
      + '<div style="font-family:Georgia,\x27Times New Roman\x27,serif;font-size:22px;font-weight:bold;letter-spacing:2px;color:' + t.headerText + ';text-transform:uppercase;">' + escHtml(data.producerName) + '</div>'
      + (t.key !== 'standard' ? '<div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:' + t.gold + ';margin-top:5px;font-weight:700;">' + escHtml(t.name) + '</div>' : '')
      + '</td></tr>'
      // Headline + Fulfillment Badge + Dates + Message
      + '<tr><td align="center" style="padding:26px 24px 12px;">'
      + '<h1 style="margin:0 0 12px;font-family:Georgia,\x27Times New Roman\x27,serif;font-size:30px;line-height:1.15;color:' + t.headerBg + ';">' + escHtml(data.headline) + '</h1>'
      + '<div style="display:inline-block;background:' + t.accent + ';color:' + t.accentText + ';font-size:12px;font-weight:700;letter-spacing:1.2px;padding:6px 18px;border-radius:999px;text-transform:uppercase;">' + escHtml(f.badgeText) + '</div>'
      + '<div style="font-size:15px;font-weight:600;color:' + t.textDark + ';margin-top:10px;">' + escHtml(data.dateLabel) + '</div>'
      + (data.message ? '<p style="margin:10px auto 0;max-width:480px;font-size:14.5px;line-height:1.5;color:' + t.textMuted + ';">' + escHtml(data.message) + '</p>' : '')
      + '</td></tr>'
      // Products
      + (productRows ? '<tr><td style="padding:8px 18px 12px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">' + productRows + '</table></td></tr>' : '')
      // Primary CTA Button
      + '<tr><td align="center" style="padding:10px 24px 22px;">'
      + '<a href="' + escHtml(data.promoUrl) + '" style="display:inline-block;background:' + t.headerBg + ';color:' + t.headerText + ';text-decoration:none;font-size:16px;font-weight:700;padding:14px 34px;border-radius:10px;letter-spacing:0.3px;">' + escHtml(f.ctaText) + '</a>'
      + '</td></tr>'
      // Fulfillment / Location Box
      + '<tr><td style="padding:0 24px 20px;">'
      + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:' + t.cardBg + ';border:1px solid ' + t.cardBorder + ';border-radius:10px;">'
      + '<tr><td style="padding:14px 16px;line-height:1.45;">' + fulfillmentLines + '</td></tr>'
      + '</table></td></tr>'
      // Unsubscribe + Farm Fresh Attribution Footer
      + '<tr><td align="center" style="background:#F2ECE1;padding:16px 24px;border-top:1px solid ' + t.cardBorder + ';font-size:12px;color:' + t.textMuted + ';line-height:1.5;">'
      + '<div>You\x27re receiving this email because you signed up for updates from <strong>' + escHtml(data.producerName) + '</strong>. '
      + '<a href="' + escHtml(unsubUrl) + '" style="color:' + t.headerBg + ';text-decoration:underline;">Unsubscribe</a></div>'
      + '<div style="margin-top:8px;font-weight:600;color:' + t.headerBg + ';">' + FOOTER_ATTRIBUTION + '</div>'
      + '</td></tr>'
      + '</table></td></tr></table></body></html>';
  }

  function renderEmailPlainText(raw) {
    const data = normalizeCampaignData(raw);
    const f = data.fulfillment;
    const loc = formatLocationSummary(data.locations);
    const lines = [
      data.producerName.toUpperCase(),
      data.headline + ' [' + f.badgeText + ']',
      data.dateLabel,
      ''
    ];
    if (data.message) lines.push(data.message, '');
    if (data.products.length) {
      lines.push('FEATURED OFFERS:');
      data.products.forEach(p => {
        if (p.hasDiscount) {
          lines.push(' - ' + p.name + (p.unit ? ' (' + p.unit + ')' : '') + ': Now $' + p.salePrice.toFixed(2) + ' (Was $' + p.regPrice.toFixed(2) + ', ' + p.badge + ')');
        } else {
          lines.push(' - ' + p.name + (p.unit ? ' (' + p.unit + ')' : '') + ': $' + p.regPrice.toFixed(2));
        }
      });
      lines.push('');
    }
    if (f.kind === 'predelivery' || f.kind === 'both') lines.push('PRE-DELIVERY: ' + data.predeliveryNote);
    if (f.kind === 'pickup' || f.kind === 'both') lines.push('PICK UP: ' + loc.title + (loc.address ? ' — ' + loc.address : ''));
    lines.push('', f.ctaText + ' ' + data.promoUrl, '', FOOTER_ATTRIBUTION);
    return lines.join('\n');
  }

  function buildSocialCaption(raw) {
    const data = normalizeCampaignData(raw);
    const f = data.fulfillment;
    const loc = formatLocationSummary(data.locations);
    const lines = [
      data.producerName + ' — ' + data.headline + '!',
      f.badgeText + ' · ' + data.dateLabel
    ];
    if (data.message) lines.push('', data.message);
    if (data.products.length) {
      lines.push('');
      data.products.slice(0, 4).forEach(p => {
        lines.push('• ' + p.name + (p.hasDiscount ? (' — Now $' + p.salePrice.toFixed(2) + ' (' + p.badge + ')') : (' — $' + p.regPrice.toFixed(2))));
      });
    }
    lines.push('');
    if (f.kind === 'predelivery') lines.push('Pre-Delivery: ' + data.predeliveryNote);
    else if (f.kind === 'pickup') lines.push('Pick Up at: ' + loc.title + (loc.address ? ' (' + loc.address + ')' : ''));
    else lines.push('Pre-Delivery (' + data.predeliveryNote + ') or Pick Up at ' + loc.title);
    lines.push('Order / Details: ' + data.promoUrl);
    lines.push('', '#MontanaLocal #FarmFreshMontana #SupportLocalFarms');
    return lines.join('\n');
  }

  // =========================================================================
  // 9. HIGH-RESOLUTION CANVAS PNG EXPORTER (1080px Social & 200-300 DPI Print)
  // =========================================================================
  const FORMAT_DIMS = {
    social_4x5:  { w: 1080, h: 1350, label: 'Social 4:5 Feed (1080×1350)' },
    social_1x1:  { w: 1080, h: 1080, label: 'Social 1:1 Square (1080×1080)' },
    social_9x16: { w: 1080, h: 1920, label: 'Social 9:16 Story (1080×1920)' },
    print_flyer: { w: 1700, h: 2200, label: '8.5×11 Letter Flyer' },
    print_half:  { w: 1100, h: 1700, label: '5.5×8.5 Half-Letter Sign' },
    print_tent:  { w: 1200, h: 1800, label: '4×6 Table Tent' }
  };

  function loadImageSafe(url) {
    return new Promise(resolve => {
      if (!url) return resolve(null);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      const timer = setTimeout(() => resolve(null), 4500);
      img.onload = () => { clearTimeout(timer); resolve(img); };
      img.onerror = () => { clearTimeout(timer); resolve(null); };
      img.src = url;
    });
  }

  function svgToImage(svgStr) {
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr);
    });
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function wrapLines(ctx, text, maxW, maxLines) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const lines = [];
    let cur = '';
    for (let i = 0; i < words.length; i++) {
      const test = cur ? (cur + ' ' + words[i]) : words[i];
      if (ctx.measureText(test).width <= maxW) {
        cur = test;
      } else {
        if (cur) lines.push(cur);
        cur = words[i];
        if (maxLines && lines.length >= maxLines - 1) break;
      }
    }
    if (cur) lines.push(cur);
    return maxLines ? lines.slice(0, maxLines) : lines;
  }

  async function renderToCanvas(format, raw) {
    const dims = FORMAT_DIMS[format] || FORMAT_DIMS.social_4x5;
    const W = dims.w, H = dims.h;
    const data = normalizeCampaignData(raw);
    const t = data.template;
    const f = data.fulfillment;
    const loc = formatLocationSummary(data.locations);
    const S = W / 1080; // responsive scale factor

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // Background
    ctx.fillStyle = t.bodyBg;
    ctx.fillRect(0, 0, W, H);

    // Header Band
    const headerH = Math.round(H * (format === 'social_9x16' ? 0.14 : format === 'social_1x1' ? 0.18 : 0.165));
    const grad = ctx.createLinearGradient(0, 0, W, headerH);
    grad.addColorStop(0, t.headerBg);
    grad.addColorStop(1, t.headerGradEnd);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, headerH);

    // Gold accent bar under header
    ctx.fillStyle = t.gold;
    ctx.fillRect(0, headerH - Math.round(6 * S), W, Math.round(6 * S));

    // Draw Left & Right Holiday Ornaments
    const [ornL, ornR, emblemImg] = await Promise.all([
      svgToImage(getOrnamentSVG(t.ornament, t.gold, 'left')),
      svgToImage(getOrnamentSVG(t.ornament, t.gold, 'right')),
      data.producerLogo ? loadImageSafe(data.producerLogo) : svgToImage(getFarmEmblemSVG(t.gold))
    ]);
    const ornW = Math.round(170 * S), ornH = Math.round(140 * S);
    const ornY = Math.round((headerH - ornH) / 2);
    if (ornL) ctx.drawImage(ornL, Math.round(24 * S), ornY, ornW, ornH);
    if (ornR) ctx.drawImage(ornR, W - ornW - Math.round(24 * S), ornY, ornW, ornH);

    // Emblem + Producer Name
    if (emblemImg) {
      const ew = Math.round(88 * S), eh = Math.round(44 * S);
      ctx.drawImage(emblemImg, (W - ew) / 2, Math.round(headerH * 0.15), ew, eh);
    }
    ctx.fillStyle = t.headerText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const prodFontSize = Math.round(46 * S);
    ctx.font = '700 ' + prodFontSize + 'px Georgia, "Times New Roman", serif';
    const prodLines = wrapLines(ctx, data.producerName.toUpperCase(), W - Math.round(400 * S), 2);
    const prodStartY = Math.round(headerH * (prodLines.length > 1 ? 0.56 : 0.62));
    prodLines.forEach((ln, idx) => {
      ctx.fillText(ln, W / 2, prodStartY + idx * Math.round(48 * S));
    });
    if (t.key !== 'standard') {
      ctx.fillStyle = t.gold;
      ctx.font = '700 ' + Math.round(20 * S) + 'px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(t.name.toUpperCase(), W / 2, headerH - Math.round(24 * S));
    }

    // Headline + Fulfillment Pill + Available Dates
    let curY = headerH + Math.round(52 * S);
    ctx.fillStyle = t.headerBg;
    ctx.font = '700 ' + Math.round((format === 'print_flyer' ? 68 : 64) * S) + 'px Georgia, "Times New Roman", serif';
    const headLines = wrapLines(ctx, data.headline, W - Math.round(120 * S), 2);
    headLines.forEach(ln => {
      ctx.fillText(ln, W / 2, curY);
      curY += Math.round(70 * S);
    });

    // Fulfillment Badge Pill
    curY += Math.round(4 * S);
    ctx.font = '700 ' + Math.round(25 * S) + 'px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    const badgeW = Math.min(W - Math.round(100 * S), ctx.measureText(f.badgeText).width + Math.round(72 * S));
    const badgeH = Math.round(48 * S);
    ctx.fillStyle = t.accent;
    roundRectPath(ctx, (W - badgeW) / 2, curY - badgeH / 2, badgeW, badgeH, badgeH / 2);
    ctx.fill();
    ctx.fillStyle = t.accentText;
    ctx.fillText(f.badgeText, W / 2, curY + Math.round(1 * S));

    // Available Promotion Dates
    curY += Math.round(52 * S);
    ctx.fillStyle = t.textDark;
    ctx.font = '600 ' + Math.round(30 * S) + 'px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(data.dateLabel, W / 2, curY);

    if (data.message) {
      curY += Math.round(40 * S);
      ctx.fillStyle = t.textMuted;
      ctx.font = '400 ' + Math.round(24 * S) + 'px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      const msgLines = wrapLines(ctx, data.message, W - Math.round(160 * S), 2);
      msgLines.forEach(ln => {
        ctx.fillText(ln, W / 2, curY);
        curY += Math.round(32 * S);
      });
    } else {
      curY += Math.round(24 * S);
    }

    // Footer dimensions reserved at bottom
    const footerH = Math.round(H * (format === 'social_9x16' ? 0.16 : format === 'social_1x1' ? 0.22 : 0.195));
    const footerY = H - footerH;

    // Product Cards Area
    const padX = Math.round(48 * S);
    const gridTop = curY + Math.round(14 * S);
    const gridBottom = footerY - Math.round(28 * S);
    const gridH = Math.max(Math.round(200 * S), gridBottom - gridTop);
    const maxProds = (format === 'social_1x1' || format === 'print_tent') ? 2 : (format === 'print_flyer' ? 6 : 4);
    const prods = data.products.slice(0, maxProds);
    const cols = prods.length <= 1 ? 1 : (format === 'print_flyer' && prods.length >= 5 ? 3 : 2);
    const rows = Math.max(1, Math.ceil(prods.length / cols));
    const gap = Math.round(24 * S);
    const cardW = (W - padX * 2 - gap * (cols - 1)) / cols;
    const cardH = (gridH - gap * (rows - 1)) / rows;

    const loadedProdImgs = await Promise.all(prods.map(p => loadImageSafe(p.imageUrl)));

    prods.forEach((p, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx = padX + col * (cardW + gap);
      const cy = gridTop + row * (cardH + gap);

      // Card container
      ctx.save();
      ctx.fillStyle = t.cardBg;
      roundRectPath(ctx, cx, cy, cardW, cardH, Math.round(20 * S));
      ctx.fill();
      ctx.strokeStyle = t.cardBorder;
      ctx.lineWidth = Math.max(2, Math.round(3 * S));
      ctx.stroke();

      const innerPad = Math.round(20 * S);
      const imgH = Math.round(cardH * (rows === 1 ? 0.48 : 0.44));
      const imgW = cardW - innerPad * 2;
      const imgX = cx + innerPad;
      const imgY = cy + innerPad;

      // Product photo or clean styled fallback
      ctx.save();
      roundRectPath(ctx, imgX, imgY, imgW, imgH, Math.round(14 * S));
      ctx.clip();
      const img = loadedProdImgs[idx];
      if (img) {
        const ratio = Math.max(imgW / img.width, imgH / img.height);
        const dw = img.width * ratio, dh = img.height * ratio;
        ctx.drawImage(img, imgX + (imgW - dw) / 2, imgY + (imgH - dh) / 2, dw, dh);
      } else {
        ctx.fillStyle = '#F4EFE6';
        ctx.fillRect(imgX, imgY, imgW, imgH);
        ctx.fillStyle = t.headerBg;
        ctx.globalAlpha = 0.14;
        ctx.beginPath();
        ctx.arc(imgX + imgW / 2, imgY + imgH / 2, Math.min(imgW, imgH) * 0.34, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        const initials = (p.name || 'FM').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
        ctx.fillStyle = t.headerBg;
        ctx.font = '700 ' + Math.round(44 * S) + 'px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(initials, imgX + imgW / 2, imgY + imgH / 2);
      }
      ctx.restore();

      // Product Name & Price
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      let ty = imgY + imgH + Math.round(16 * S);
      ctx.fillStyle = t.textDark;
      ctx.font = '700 ' + Math.round(27 * S) + 'px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      const nameLines = wrapLines(ctx, p.name, imgW, 2);
      nameLines.forEach(ln => {
        ctx.fillText(ln, imgX, ty);
        ty += Math.round(31 * S);
      });
      if (p.unit) {
        ctx.fillStyle = t.textMuted;
        ctx.font = '400 ' + Math.round(21 * S) + 'px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.fillText(p.unit, imgX, ty);
        ty += Math.round(26 * S);
      }

      // Price block anchored near bottom of card
      const bottomY = cy + cardH - innerPad;
      if (p.hasDiscount) {
        ctx.textBaseline = 'bottom';
        ctx.fillStyle = t.priceColor;
        ctx.font = '800 ' + Math.round(34 * S) + 'px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.fillText('Now $' + p.salePrice.toFixed(2), imgX, bottomY);

        ctx.fillStyle = t.textMuted;
        ctx.font = '500 ' + Math.round(22 * S) + 'px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        const wasStr = 'Was $' + p.regPrice.toFixed(2);
        const wasY = bottomY - Math.round(38 * S);
        ctx.fillText(wasStr, imgX, wasY);
        const wasW = ctx.measureText(wasStr).width;
        ctx.strokeStyle = t.textMuted;
        ctx.lineWidth = Math.max(1.5, Math.round(2 * S));
        ctx.beginPath();
        ctx.moveTo(imgX, wasY - Math.round(10 * S));
        ctx.lineTo(imgX + wasW, wasY - Math.round(10 * S));
        ctx.stroke();

        // Discount pill badge
        ctx.font = '700 ' + Math.round(20 * S) + 'px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        const bw = ctx.measureText(p.badge).width + Math.round(26 * S);
        const bh = Math.round(32 * S);
        const bx = imgX + imgW - bw;
        const by = bottomY - bh;
        ctx.fillStyle = t.accent;
        roundRectPath(ctx, bx, by, bw, bh, bh / 2);
        ctx.fill();
        ctx.fillStyle = t.accentText;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.badge, bx + bw / 2, by + bh / 2);
      } else {
        ctx.textBaseline = 'bottom';
        ctx.fillStyle = t.priceColor;
        ctx.font = '800 ' + Math.round(36 * S) + 'px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.fillText('$' + p.regPrice.toFixed(2), imgX, bottomY);
      }
      ctx.restore();
    });

    // Footer Band
    ctx.fillStyle = t.footerBg;
    ctx.fillRect(0, footerY, W, footerH);
    ctx.fillStyle = t.gold;
    ctx.fillRect(0, footerY, W, Math.round(5 * S));

    // Scannable QR Code on right
    const qrBox = Math.round(Math.min(footerH * 0.48, 138 * S));
    const qrPad = Math.round(9 * S);
    const qrTotal = qrBox + qrPad * 2;
    const qrX = W - padX - qrTotal;
    const qrY = footerY + Math.round(16 * S);
    ctx.fillStyle = '#FFFFFF';
    roundRectPath(ctx, qrX, qrY, qrTotal, qrTotal, Math.round(12 * S));
    ctx.fill();
    QR.drawOnCanvas(ctx, data.promoUrl, qrX + qrPad, qrY + qrPad, qrBox, '#111111', '#FFFFFF');

    ctx.fillStyle = t.footerText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = '600 ' + Math.round(20 * S) + 'px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(f.qrLabel, qrX + qrTotal / 2, qrY + qrTotal + Math.round(8 * S));

    // Left fulfillment info
    const leftMaxW = qrX - padX - Math.round(28 * S);
    let fy = footerY + Math.round(30 * S);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    if (f.kind === 'predelivery' || f.kind === 'both') {
      ctx.fillStyle = t.gold;
      ctx.font = '700 ' + Math.round(22 * S) + 'px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText('PRE-DELIVERY', padX, fy);
      fy += Math.round(28 * S);
      ctx.fillStyle = t.footerText;
      ctx.font = '500 ' + Math.round(24 * S) + 'px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      wrapLines(ctx, data.predeliveryNote, leftMaxW, 2).forEach(ln => {
        ctx.fillText(ln, padX, fy);
        fy += Math.round(28 * S);
      });
      fy += Math.round(10 * S);
    }
    if (f.kind === 'pickup' || f.kind === 'both') {
      ctx.fillStyle = t.gold;
      ctx.font = '700 ' + Math.round(22 * S) + 'px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText('PICK UP', padX, fy);
      fy += Math.round(28 * S);
      ctx.fillStyle = t.footerText;
      ctx.font = '600 ' + Math.round(24 * S) + 'px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      wrapLines(ctx, loc.title, leftMaxW, 1).forEach(ln => {
        ctx.fillText(ln, padX, fy);
        fy += Math.round(28 * S);
      });
      if (loc.address) {
        ctx.font = '400 ' + Math.round(21 * S) + 'px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.globalAlpha = 0.88;
        wrapLines(ctx, loc.address, leftMaxW, 1).forEach(ln => {
          ctx.fillText(ln, padX, fy);
        });
        ctx.globalAlpha = 1;
      }
    }

    // Bottom Attribution Line
    const attrY = H - Math.round(26 * S);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = Math.max(1, Math.round(1.5 * S));
    ctx.beginPath();
    ctx.moveTo(padX, attrY - Math.round(22 * S));
    ctx.lineTo(W - padX, attrY - Math.round(22 * S));
    ctx.stroke();
    ctx.fillStyle = t.footerText;
    ctx.globalAlpha = 0.88;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 ' + Math.round(20 * S) + 'px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(FOOTER_ATTRIBUTION, W / 2, attrY);
    ctx.globalAlpha = 1;

    return canvas;
  }

  async function downloadPNG(format, raw, filename) {
    const canvas = await renderToCanvas(format, raw);
    const data = normalizeCampaignData(raw);
    const slug = (data.headline || 'promo').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const fname = filename || ('ffm-' + slug + '-' + format + '.png');
    const link = document.createElement('a');
    link.download = fname;
    link.href = canvas.toDataURL('image/png');
    document.body.appendChild(link);
    link.click();
    link.remove();
    return fname;
  }

  function openPrintWindow(format, raw) {
    const data = normalizeCampaignData(raw);
    const pageSize = format === 'print_tent' ? '4in 6in' : format === 'print_half' ? '5.5in 8.5in' : 'letter portrait';
    const html = renderPrintHTML(data, format || 'print_flyer');
    const w = window.open('', '_blank', 'width=850,height=1050');
    if (!w) {
      window.print();
      return false;
    }
    w.document.open();
    w.document.write('<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>' + escHtml(data.headline) + ' — Print</title>'
      + '<style>'
      + '@page { size: ' + pageSize + '; margin: 0.3in; }'
      + '* { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }'
      + 'body { margin: 0; padding: 16px; background: #eee; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }'
      + '.print-bar { max-width: 680px; margin: 0 auto 14px; display: flex; justify-content: space-between; align-items: center; background: #1B4D3E; color: #fff; padding: 10px 14px; border-radius: 8px; }'
      + '.print-bar button { background: #C9A227; color: #111; border: none; padding: 8px 16px; border-radius: 6px; font-weight: 700; cursor: pointer; }'
      + '@media print { body { background: #fff; padding: 0; } .print-bar { display: none !important; } .ffm-tpl-card { max-width: 100% !important; box-shadow: none !important; border: none !important; } }'
      + '</style></head><body>'
      + '<div class="print-bar"><span>Ready to Print / Save as PDF (' + escHtml((FORMAT_DIMS[format] || FORMAT_DIMS.print_flyer).label) + ')</span><button onclick="window.print()">Print / Save PDF</button></div>'
      + html
      + '<script>setTimeout(function(){ window.print(); }, 350);<\/script></body></html>');
    w.document.close();
    return true;
  }

  // Export public API
  global.FFMMarketing = {
    SITE_URL: SITE_URL,
    FOOTER_ATTRIBUTION: FOOTER_ATTRIBUTION,
    TEMPLATES: TEMPLATES,
    FORMAT_DIMS: FORMAT_DIMS,
    QR: QR,
    resolveTemplate: resolveTemplate,
    normalizeFulfillment: normalizeFulfillment,
    toDbPromotionType: toDbPromotionType,
    getFulfillmentMeta: getFulfillmentMeta,
    formatDateRange: formatDateRange,
    computeProductPricing: computeProductPricing,
    normalizeCampaignData: normalizeCampaignData,
    renderSocialHTML: renderSocialHTML,
    renderEmailHTML: renderEmailHTML,
    renderEmailPlainText: renderEmailPlainText,
    renderPrintHTML: renderPrintHTML,
    buildSocialCaption: buildSocialCaption,
    renderToCanvas: renderToCanvas,
    downloadPNG: downloadPNG,
    openPrintWindow: openPrintWindow
  };
})(typeof window !== 'undefined' ? window : globalThis);
