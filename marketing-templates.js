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
      ornament: 'wheat_mountain', stripe: ['#C9A227']
    },
    {
      id: 2, key: 'valentines', name: "Valentine's Day", shortName: "Valentine's",
      headerBg: '#8B1E3F', headerGradEnd: '#66152F', headerText: '#FFF8FA',
      accent: '#C2255C', accentText: '#FFFFFF',
      gold: '#F2C3D0', trim: '#D9829B', bodyBg: '#FFF5F7', cardBg: '#FFFFFF', cardBorder: '#EFC3CF',
      textDark: '#2E1720', textMuted: '#744E5A', priceColor: '#8B1E3F',
      footerBg: '#8B1E3F', footerText: '#FFF8FA', badgeStyle: 'pill',
      ornament: 'valentines', stripe: ['#D9829B', '#FBE3EA', '#C2255C']
    },
    {
      id: 3, key: 'stpatricks', name: "St. Patrick's Day", shortName: "St. Patrick's",
      headerBg: '#0F5C33', headerGradEnd: '#093F22', headerText: '#F4FBF6',
      accent: '#1E824C', accentText: '#FFFFFF',
      gold: '#E3C35A', trim: '#D4AF37', bodyBg: '#F4FAF5', cardBg: '#FFFFFF', cardBorder: '#CFE6D6',
      textDark: '#142A1D', textMuted: '#486553', priceColor: '#0F5C33',
      footerBg: '#0F5C33', footerText: '#F4FBF6', badgeStyle: 'pill',
      ornament: 'stpatricks', stripe: ['#D4AF37', '#1E824C', '#D4AF37']
    },
    {
      id: 4, key: 'easter', name: 'Easter', shortName: 'Easter',
      headerBg: '#5B4B8A', headerGradEnd: '#453875', headerText: '#FDFAFF',
      accent: '#C2447A', accentText: '#FFFFFF',
      gold: '#F8DE8C', trim: '#E3C36A', bodyBg: '#FDFAF4', cardBg: '#FFFFFF', cardBorder: '#E6DDF0',
      textDark: '#26203A', textMuted: '#645C7A', priceColor: '#5B4B8A',
      footerBg: '#5B4B8A', footerText: '#FDFAFF', badgeStyle: 'pill',
      ornament: 'easter', stripe: [], bunting: ['#F2B5C4', '#9AD1B3', '#F6D57A', '#B7AEE0', '#F7C9A3']
    },
    {
      id: 5, key: 'mothers', name: "Mother's Day", shortName: "Mother's Day",
      headerBg: '#7C2D54', headerGradEnd: '#5C1F3D', headerText: '#FFF8FB',
      accent: '#C05A84', accentText: '#FFFFFF',
      gold: '#E9C77A', trim: '#C9A227', bodyBg: '#FDF6F8', cardBg: '#FFFFFF', cardBorder: '#F0D6E1',
      textDark: '#2E1A24', textMuted: '#71525F', priceColor: '#7C2D54',
      footerBg: '#7C2D54', footerText: '#FFF8FB', badgeStyle: 'pill',
      ornament: 'mothers', stripe: ['#C9A227', '#F3C3D4', '#C05A84']
    },
    {
      id: 6, key: 'fathers', name: "Father's Day", shortName: "Father's Day",
      headerBg: '#1C3550', headerGradEnd: '#11243A', headerText: '#F8F6F1',
      accent: '#9A5525', accentText: '#FFFFFF',
      gold: '#DDB85E', trim: '#C69B3A', bodyBg: '#F7F5F0', cardBg: '#FFFFFF', cardBorder: '#DED6C6',
      textDark: '#1B2430', textMuted: '#56606D', priceColor: '#1C3550',
      footerBg: '#1C3550', footerText: '#F8F6F1', badgeStyle: 'pill',
      ornament: 'fathers', stripe: ['#9A5525', '#C69B3A', '#9A5525']
    },
    {
      id: 7, key: 'july4', name: 'Fourth of July', shortName: '4th of July',
      headerBg: '#142B5C', headerGradEnd: '#0D1F45', headerText: '#FFFFFF',
      accent: '#B22234', accentText: '#FFFFFF',
      gold: '#F2D27A', trim: '#D8B24A', bodyBg: '#F8FAFC', cardBg: '#FFFFFF', cardBorder: '#D9E0EC',
      textDark: '#14203A', textMuted: '#4F5A70', priceColor: '#142B5C',
      footerBg: '#142B5C', footerText: '#FFFFFF', badgeStyle: 'pill',
      ornament: 'july4', stripe: ['#B22234', '#FFFFFF', '#B22234', '#FFFFFF', '#142B5C']
    },
    {
      id: 8, key: 'halloween', name: 'Halloween', shortName: 'Halloween',
      headerBg: '#22172B', headerGradEnd: '#160E1E', headerText: '#FFF6EC',
      accent: '#D95B16', accentText: '#FFFFFF',
      gold: '#E6A22E', trim: '#E6A22E', bodyBg: '#FDF7F0', cardBg: '#FFFFFF', cardBorder: '#EBD9C6',
      textDark: '#261C18', textMuted: '#6A564C', priceColor: '#B8480C',
      footerBg: '#22172B', footerText: '#FFF6EC', badgeStyle: 'pill',
      ornament: 'halloween', stripe: ['#D95B16', '#22172B', '#E6A22E', '#22172B', '#D95B16']
    },
    {
      id: 9, key: 'thanksgiving', name: 'Thanksgiving', shortName: 'Thanksgiving',
      headerBg: '#7A2B12', headerGradEnd: '#571D0B', headerText: '#FFF8EE',
      accent: '#C86419', accentText: '#FFFFFF',
      gold: '#E3B24A', trim: '#D49A2A', bodyBg: '#FCF7EE', cardBg: '#FFFFFF', cardBorder: '#EAD9BF',
      textDark: '#2C1C12', textMuted: '#6E5746', priceColor: '#7A2B12',
      footerBg: '#7A2B12', footerText: '#FFF8EE', badgeStyle: 'pill',
      ornament: 'thanksgiving', stripe: ['#C86419', '#D49A2A', '#7A2B12']
    },
    {
      id: 10, key: 'christmas', name: 'Christmas', shortName: 'Christmas',
      headerBg: '#12452E', headerGradEnd: '#0B2F1F', headerText: '#FCFAF5',
      accent: '#A61C24', accentText: '#FFFFFF',
      gold: '#E2C15A', trim: '#D4AF37', bodyBg: '#FCF9F4', cardBg: '#FFFFFF', cardBorder: '#E4DCCA',
      textDark: '#1C2620', textMuted: '#58645C', priceColor: '#12452E',
      footerBg: '#12452E', footerText: '#FCFAF5', badgeStyle: 'pill',
      ornament: 'christmas', stripe: ['#A61C24', '#D4AF37', '#A61C24']
    },
    {
      id: 11, key: 'newyear', name: 'New Year', shortName: 'New Year',
      headerBg: '#111827', headerGradEnd: '#080D17', headerText: '#FBF7EC',
      accent: '#A67C1E', accentText: '#FFFFFF',
      gold: '#F2D27A', trim: '#C99A2E', bodyBg: '#FAF9F5', cardBg: '#FFFFFF', cardBorder: '#E6DFC9',
      textDark: '#161A22', textMuted: '#5B5E68', priceColor: '#111827',
      footerBg: '#111827', footerText: '#FBF7EC', badgeStyle: 'pill',
      ornament: 'newyear', stripe: ['#C99A2E', '#F2D27A', '#C99A2E']
    },
    {
      id: 12, key: 'presidents', name: "President's Day", shortName: "President's",
      headerBg: '#1B345B', headerGradEnd: '#112341', headerText: '#FAF8F2',
      accent: '#8F2430', accentText: '#FFFFFF',
      gold: '#DCB85E', trim: '#C69B3A', bodyBg: '#F9F8F4', cardBg: '#FFFFFF', cardBorder: '#DEDCCF',
      textDark: '#19223A', textMuted: '#56607A', priceColor: '#1B345B',
      footerBg: '#1B345B', footerText: '#FAF8F2', badgeStyle: 'pill',
      ornament: 'presidents', stripe: ['#8F2430', '#C69B3A', '#8F2430', '#C69B3A', '#8F2430']
    },
    {
      id: 13, key: 'veterans', name: 'Veterans Day', shortName: 'Veterans Day',
      headerBg: '#162A4A', headerGradEnd: '#0D1C34', headerText: '#F9F9F6',
      accent: '#9B1B28', accentText: '#FFFFFF',
      gold: '#D6B363', trim: '#B8923A', bodyBg: '#F8F8F6', cardBg: '#FFFFFF', cardBorder: '#DCDCD2',
      textDark: '#17202F', textMuted: '#545D6B', priceColor: '#162A4A',
      footerBg: '#162A4A', footerText: '#F9F9F6', badgeStyle: 'pill',
      ornament: 'veterans', stripe: ['#9B1B28', '#F8F8F6', '#162A4A', '#F8F8F6', '#9B1B28']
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
  function starPts(cx, cy, r, rot) {
    const pts = [];
    const a0 = (rot == null ? -Math.PI / 2 : rot);
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 === 0 ? r : r * 0.42;
      const a = a0 + i * Math.PI / 5;
      pts.push((cx + rr * Math.cos(a)).toFixed(1) + ',' + (cy + rr * Math.sin(a)).toFixed(1));
    }
    return pts.join(' ');
  }

  function star(cx, cy, r, fill, opacity, stroke) {
    return '<polygon points="' + starPts(cx, cy, r) + '" fill="' + fill + '"' + (opacity != null ? ' opacity="' + opacity + '"' : '') + (stroke ? ' stroke="' + stroke + '" stroke-width="1"' : '') + '/>';
  }

  function burst(cx, cy, r, color, opacity, rays) {
    const n = rays || 12;
    let s = '<g stroke="' + color + '" stroke-linecap="round" opacity="' + (opacity == null ? 1 : opacity) + '">';
    for (let i = 0; i < n; i++) {
      const a = i * Math.PI * 2 / n;
      const r1 = r * 0.34, r2 = i % 2 === 0 ? r : r * 0.78;
      s += '<line x1="' + (cx + r1 * Math.cos(a)).toFixed(1) + '" y1="' + (cy + r1 * Math.sin(a)).toFixed(1) + '" x2="' + (cx + r2 * Math.cos(a)).toFixed(1) + '" y2="' + (cy + r2 * Math.sin(a)).toFixed(1) + '" stroke-width="' + (i % 2 === 0 ? 2 : 1.3) + '"/>';
    }
    return s + '</g>';
  }

  function heart(cx, cy, s, fill, opacity) {
    const d = 'M0,4.2 C0,1.4 -2.6,-1.6 -5.4,-1.6 C-8.4,-1.6 -9.6,1.2 -9.6,3.4 C-9.6,7.2 -4.6,10.4 0,13.6 C4.6,10.4 9.6,7.2 9.6,3.4 C9.6,1.2 8.4,-1.6 5.4,-1.6 C2.6,-1.6 0,1.4 0,4.2 Z';
    return '<path d="' + d + '" transform="translate(' + cx + ',' + cy + ') scale(' + s + ')" fill="' + fill + '"' + (opacity != null ? ' opacity="' + opacity + '"' : '') + '/>';
  }

  function leaf(cx, cy, rx, ry, rot, fill, opacity) {
    return '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" transform="rotate(' + rot + ' ' + cx + ' ' + cy + ')" fill="' + fill + '"' + (opacity != null ? ' opacity="' + opacity + '"' : '') + '/>';
  }

  function cloverLeaf(cx, cy, rot, fill) {
    return '<path d="M0,0 C-9,-3 -10,-13 -4.5,-15.5 C-2,-16.6 0,-14.6 0,-12.6 C0,-14.6 2,-16.6 4.5,-15.5 C10,-13 9,-3 0,0 Z" transform="translate(' + cx + ',' + cy + ') rotate(' + rot + ')" fill="' + fill + '"/>';
  }

  function snowflake(cx, cy, r, color, opacity) {
    let s = '<g stroke="' + color + '" stroke-width="1.5" stroke-linecap="round" opacity="' + (opacity == null ? 1 : opacity) + '">';
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      const ex = cx + r * Math.cos(a), ey = cy + r * Math.sin(a);
      s += '<line x1="' + cx + '" y1="' + cy + '" x2="' + ex.toFixed(1) + '" y2="' + ey.toFixed(1) + '"/>';
      const bx = cx + r * 0.62 * Math.cos(a), by = cy + r * 0.62 * Math.sin(a);
      for (const sgn of [1, -1]) {
        const ba = a + sgn * Math.PI / 4;
        s += '<line x1="' + bx.toFixed(1) + '" y1="' + by.toFixed(1) + '" x2="' + (bx + r * 0.3 * Math.cos(ba)).toFixed(1) + '" y2="' + (by + r * 0.3 * Math.sin(ba)).toFixed(1) + '"/>';
      }
    }
    return s + '</g>';
  }

  function bat(cx, cy, s, fill) {
    return '<path d="M0,0 C-2,-3 -5,-4 -8,-3 C-7,-1 -8,1 -10,1 C-7,3 -5,2 -3,3 C-2,4 -1,3 0,2 C1,3 2,4 3,3 C5,2 7,3 10,1 C8,1 7,-1 8,-3 C5,-4 2,-3 0,0 Z" transform="translate(' + cx + ',' + cy + ') scale(' + s + ')" fill="' + fill + '"/>';
  }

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
      case 'valentines':
        inner = '<path d="M14 74 Q34 60 52 40" stroke="#6FAE7A" stroke-width="2" fill="none" stroke-linecap="round"/>'
          + leaf(24, 66, 4.5, 9, -55, '#7FBF8A')
          + leaf(40, 56, 4, 8, 40, '#6FAE7A')
          + heart(30, 22, 2.0, '#F7C6D3')
          + heart(37, 30, 2.7, '#E8557F')
          + heart(68, 18, 1.0, '#F7C6D3', 0.9)
          + heart(78, 40, 0.75, '#D9829B', 0.9)
          + '<g transform="translate(62,56)">'
          + '<circle cx="0" cy="0" r="11" fill="#E8557F"/>'
          + '<circle cx="0" cy="0" r="7.5" fill="#F28AA6"/>'
          + '<circle cx="0" cy="0" r="4" fill="#C2255C"/>'
          + '<path d="M-3,-1 Q0,-4 3,-1 M-2,2 Q0,0 2,2" stroke="#FBD6E0" stroke-width="1" fill="none"/>'
          + leaf(-11, 8, 4, 8, -50, '#7FBF8A') + leaf(11, 8, 4, 8, 50, '#7FBF8A')
          + '</g>';
        break;
      case 'stpatricks':
        inner = cloverLeaf(34, 40, 0, '#3FBF6A') + cloverLeaf(34, 40, 120, '#2FA85A') + cloverLeaf(34, 40, 240, '#3FBF6A')
          + '<path d="M34 40 Q30 58 20 72" stroke="#2FA85A" stroke-width="2.6" fill="none" stroke-linecap="round"/>'
          + '<circle cx="34" cy="40" r="2.2" fill="#D4AF37"/>'
          + cloverLeaf(70, 22, 20, '#7FD89A') + cloverLeaf(70, 22, 140, '#7FD89A') + cloverLeaf(70, 22, 260, '#7FD89A')
          + '<path d="M70 22 Q66 34 60 42" stroke="#7FD89A" stroke-width="1.6" fill="none"/>'
          + '<path d="M56 62 C56 56 64 56 64 62 C64 68 56 68 56 62 M62 66 C68 66 68 58 62 58" stroke="#D4AF37" stroke-width="1.6" fill="none" opacity="0.9"/>';
        break;
      case 'easter':
        inner = '<ellipse cx="30" cy="46" rx="16" ry="21" fill="#F7C9D8"/>'
          + '<path d="M14.6 42 Q22 36 30 42 Q38 48 45.4 42 L45.4 50 Q38 56 30 50 Q22 44 14.6 50 Z" fill="#9AD1B3"/>'
          + '<path d="M17 58 Q24 54 30 58 Q37 62 43 58" stroke="#F6D57A" stroke-width="2.4" fill="none"/>'
          + '<circle cx="24" cy="33" r="2" fill="#FFFFFF"/><circle cx="35" cy="33" r="2" fill="#B7AEE0"/>'
          + '<ellipse cx="64" cy="54" rx="12" ry="16" fill="#BFE3CE"/>'
          + '<path d="M52.4 52 L56 48 L59 52 L62 48 L65 52 L68 48 L71 52 L74.5 49 L74.5 56 L71 59 L68 55 L65 59 L62 55 L59 59 L56 55 L52.4 59 Z" fill="#F6D57A"/>'
          + '<path d="M78 30 Q70 22 74 14 Q82 20 78 30Z" fill="#F2B5C4"/>'
          + '<path d="M80 30 L84 72" stroke="#7FB58F" stroke-width="1.6"/>'
          + leaf(84, 52, 3.5, 8, 35, '#9AD1B3');
        break;
      case 'mothers':
        inner = '<path d="M10 72 Q34 62 58 66 Q76 68 88 58" stroke="#8FBF8A" stroke-width="2" fill="none" stroke-linecap="round"/>'
          + leaf(22, 67, 4, 9, -60, '#8FBF8A') + leaf(50, 66, 4, 8, 55, '#8FBF8A') + leaf(74, 66, 3.5, 7, -40, '#A7D0A0')
          + '<g transform="translate(36,36)">'
          + '<circle cx="0" cy="-11" r="9" fill="#F4A9C4"/><circle cx="10.5" cy="-3.5" r="9" fill="#E98BAE"/>'
          + '<circle cx="6.5" cy="9" r="9" fill="#F4A9C4"/><circle cx="-6.5" cy="9" r="9" fill="#E98BAE"/>'
          + '<circle cx="-10.5" cy="-3.5" r="9" fill="#F4A9C4"/>'
          + '<circle cx="0" cy="0" r="8" fill="#F8C6D8"/>'
          + '<circle cx="0" cy="0" r="3.5" fill="#E9C77A"/>'
          + '</g>'
          + '<g transform="translate(72,30)">'
          + '<circle cx="0" cy="-5.5" r="5" fill="#F8C6D8"/><circle cx="5" cy="1.5" r="5" fill="#F4A9C4"/><circle cx="-5" cy="1.5" r="5" fill="#F4A9C4"/>'
          + '<circle cx="0" cy="-0.5" r="2.4" fill="#E9C77A"/>'
          + '</g>';
        break;
      case 'fathers':
        inner = '<path d="M4 66 L26 26 L36 40 L48 20 L72 66 Z" fill="#8FA9C4"/>'
          + '<path d="M26 26 L31 35 L27 33 L22.5 37 Z M48 20 L54 29 L49.5 27.5 L45 31 Z" fill="#F4F1E8"/>'
          + '<polygon points="22,66 14,50 18,50 10,36 18,36 24,24 30,36 38,36 30,50 34,50 26,66" fill="#2F6B4A"/>'
          + '<rect x="22" y="66" width="4" height="6" fill="#6B4A2B"/>'
          + '<polygon points="68,66 62,54 65,54 59,42 65,42 70,32 75,42 81,42 75,54 78,54 72,66" fill="#3C7D57"/>'
          + '<rect x="68" y="66" width="3.5" height="6" fill="#6B4A2B"/>'
          + '<line x1="6" y1="72" x2="90" y2="72" stroke="#C69B3A" stroke-width="1.8"/>'
          + star(80, 14, 7, '#DDB85E');
        break;
      case 'july4':
        inner = burst(66, 24, 22, '#F2D27A', 0.95, 14)
          + burst(66, 24, 12, '#FF6B78', 0.9, 10)
          + burst(20, 60, 12, '#FFFFFF', 0.75, 10)
          + star(34, 38, 17, '#FFFFFF')
          + star(78, 58, 8, '#FFFFFF', 0.95)
          + star(14, 18, 5.5, '#F2D27A')
          + star(52, 66, 5, '#FFFFFF', 0.85);
        break;
      case 'halloween':
        inner = '<path d="M70 12 A13 13 0 1 0 84 30 A10 10 0 1 1 70 12 Z" fill="#F6E7B0"/>'
          + star(54, 14, 3, '#FFF6EC', 0.85) + star(88, 50, 2.6, '#FFF6EC', 0.8)
          + bat(58, 36, 0.8, '#0F0A14')
          + '<ellipse cx="34" cy="50" rx="21" ry="17" fill="#E8701A"/>'
          + '<ellipse cx="34" cy="50" rx="11" ry="17" fill="none" stroke="#B8480C" stroke-width="1.6"/>'
          + '<path d="M34 34 Q35 24 42 22" stroke="#5E7F3A" stroke-width="3.4" fill="none" stroke-linecap="round"/>'
          + '<polygon points="24,46 30,46 27,41" fill="#3A2210"/><polygon points="38,46 44,46 41,41" fill="#3A2210"/>'
          + '<path d="M23 54 L27 58 L31 54 L35 58 L39 54 L43 58 L45 54 L43 62 L25 62 Z" fill="#3A2210"/>'
          + '<path d="M66 66 Q62 54 74 50 Q86 54 80 66 Q74 70 66 66Z" fill="#C86419"/>'
          + '<line x1="73" y1="51" x2="75" y2="46" stroke="#5E7F3A" stroke-width="2"/>'
          + '<path d="M12 24 Q6 16 14 10 Q22 14 18 24 Q15 26 12 24Z" fill="#D95B16"/>';
        break;
      case 'thanksgiving':
        inner = '<path d="M40 14 L44 26 L56 22 L48 32 L60 38 L46 40 L48 54 L38 46 L30 56 L28 44 L14 44 L24 34 L16 24 L30 26 Z" fill="#D9722A"/>'
          + '<path d="M38 18 L38 52 M24 34 L52 36" stroke="#8E3A12" stroke-width="1.2" opacity="0.7"/>'
          + '<line x1="38" y1="52" x2="36" y2="64" stroke="#8E3A12" stroke-width="2.2" stroke-linecap="round"/>'
          + '<path d="M66 22 Q58 30 66 40 Q74 30 66 22Z" fill="#C86419"/>'
          + '<path d="M76 36 Q68 44 76 54 Q84 44 76 36Z" fill="#D49A2A"/>'
          + '<path d="M62 44 Q56 52 63 60 Q70 52 62 44Z" fill="#A83A1E"/>'
          + '<path d="M18 74 Q26 64 40 62 M22 74 Q34 68 48 68" stroke="#E3B24A" stroke-width="1.8" fill="none"/>'
          + leaf(30, 67, 2.6, 5.5, -60, '#E3B24A') + leaf(40, 64, 2.6, 5.5, -50, '#E3B24A');
        break;
      case 'christmas':
        inner = '<path d="M10 60 Q14 40 34 36 Q30 44 38 46 Q30 56 10 60Z" fill="#2F7A4A"/>'
          + '<path d="M38 46 Q44 30 62 28 Q56 38 64 40 Q54 50 38 46Z" fill="#3C8C57"/>'
          + '<path d="M12 60 Q24 50 36 44 M40 44 Q50 36 60 33" stroke="#7FBF8A" stroke-width="1.2" fill="none" opacity="0.8"/>'
          + '<circle cx="36" cy="44" r="4.6" fill="#C8232C"/><circle cx="43" cy="50" r="4.4" fill="#A61C24"/><circle cx="30" cy="51" r="4.2" fill="#C8232C"/>'
          + '<circle cx="34.6" cy="42.6" r="1.3" fill="#F28A90"/>'
          + snowflake(72, 22, 11, '#FFFFFF', 0.95)
          + star(66, 56, 8, '#D4AF37')
          + snowflake(18, 20, 6, '#FFFFFF', 0.75);
        break;
      case 'newyear':
        inner = burst(34, 34, 26, '#F2D27A', 1, 16)
          + burst(34, 34, 14, '#FFFFFF', 0.85, 8)
          + '<circle cx="34" cy="34" r="3.6" fill="#F2D27A"/>'
          + burst(72, 54, 14, '#C99A2E', 0.95, 12)
          + '<circle cx="72" cy="54" r="2.2" fill="#F2D27A"/>'
          + star(76, 18, 5, '#F2D27A')
          + star(14, 66, 3.5, '#FFFFFF', 0.85)
          + '<circle cx="60" cy="14" r="1.8" fill="#F2D27A"/><circle cx="88" cy="36" r="1.6" fill="#FFFFFF" opacity="0.8"/>';
        break;
      case 'presidents': {
        let laurel = '<path d="M48 72 Q22 66 20 36 Q20 18 34 10" stroke="#C69B3A" stroke-width="1.8" fill="none"/>'
          + '<path d="M48 72 Q74 66 76 36 Q76 18 62 10" stroke="#C69B3A" stroke-width="1.8" fill="none"/>';
        const lp = [[21, 56, -30], [20, 44, -15], [23, 32, 5], [29, 21, 25], [75, 56, 30], [76, 44, 15], [73, 32, -5], [67, 21, -25],
                    [27, 62, -60], [31, 52, 60], [69, 62, 60], [65, 52, -60]];
        lp.forEach(p => { laurel += leaf(p[0], p[1], 3.2, 7, p[2], '#DCB85E'); });
        inner = laurel
          + star(48, 40, 15, '#FFFFFF')
          + star(14, 18, 4, '#FFFFFF', 0.8) + star(84, 18, 4, '#FFFFFF', 0.8)
          + '<path d="M40 70 L48 74 L56 70 L56 76 L48 79 L40 76 Z" fill="#8F2430"/>';
        break;
      }
      case 'veterans': {
        let wreath = '<path d="M46 74 Q18 66 20 36 Q22 16 36 10" stroke="#B8923A" stroke-width="1.8" fill="none"/>'
          + '<path d="M50 74 Q78 66 76 36 Q74 16 60 10" stroke="#B8923A" stroke-width="1.8" fill="none"/>';
        const wp = [[21, 56, -30], [20, 44, -15], [23, 32, 5], [29, 21, 25], [75, 56, 30], [76, 44, 15], [73, 32, -5], [67, 21, -25],
                    [27, 62, -60], [30, 50, 55], [69, 62, 60], [66, 50, -55]];
        wp.forEach(p => { wreath += leaf(p[0], p[1], 3.2, 7.2, p[2], '#8FA36A'); });
        inner = wreath
          + '<path d="M36 66 L30 78 L38 75 L42 79 L46 68 Z" fill="#9B1B28"/>'
          + '<path d="M60 66 L66 78 L58 75 L54 79 L50 68 Z" fill="#9B1B28"/>'
          + star(48, 38, 15, '#F9F9F6')
          + star(48, 38, 9, '#D6B363');
        break;
      }
      default:
        inner = star(40, 38, 16, gold);
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" width="84" height="70" viewBox="0 0 96 80" aria-hidden="true"><g' + flip + '>' + inner + '</g></svg>';
  }

  // Themed accent stripe / bunting band (HTML) shared by poster + email renderers
  function themeStripeHTML(t, h) {
    const height = h || 9;
    if (t.bunting && t.bunting.length) {
      const flags = [];
      for (let i = 0; i < 14; i++) flags.push(t.bunting[i % t.bunting.length]);
      const w = 100 / flags.length;
      let polys = '';
      flags.forEach((c, i) => {
        polys += '<polygon points="' + (i * w).toFixed(2) + ',0 ' + ((i + 1) * w).toFixed(2) + ',0 ' + ((i + 0.5) * w).toFixed(2) + ',22" fill="' + c + '"/>';
      });
      return '<div style="line-height:0;background:' + t.bodyBg + ';"><svg xmlns="http://www.w3.org/2000/svg" width="100%" height="24" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true" style="display:block;width:100%;height:24px;">'
        + '<rect width="100" height="2.5" fill="' + t.trim + '"/>' + polys + '</svg></div>';
    }
    const stripe = (t.stripe && t.stripe.length) ? t.stripe : [t.gold];
    if (stripe.length === 1) return '<div style="height:' + Math.max(3, Math.round(height / 3)) + 'px;background:' + stripe[0] + ';line-height:0;font-size:0;"></div>';
    return '<div style="line-height:0;font-size:0;">' + stripe.map(c => '<div style="height:' + Math.max(2, Math.round(height / stripe.length * 1.25)) + 'px;background:' + c + ';"></div>').join('') + '</div>';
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
        ? '<div style="width:100%;height:' + (isTent ? '92px' : isFlyer ? '124px' : '116px') + ';box-sizing:border-box;padding:' + (isTent ? '5px' : '7px') + ';background:#ffffff;border:1px solid rgba(0,0,0,0.05);border-radius:8px;display:flex;align-items:center;justify-content:center;overflow:hidden;"><img src="' + escHtml(p.imageUrl) + '" alt="' + escHtml(p.name) + '" style="max-width:100%;max-height:100%;width:auto;height:auto;object-fit:contain;object-position:center;display:block;" onerror="this.parentNode.remove()"></div>'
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
      ? '<img src="' + escHtml(data.producerLogo) + '" alt="' + escHtml(data.producerName) + '" style="display:block;margin:2px auto 6px;max-height:36px;max-width:120px;width:auto;height:auto;object-fit:contain;object-position:center;border-radius:6px;background:rgba(255,255,255,0.92);padding:3px 6px;box-sizing:content-box;">'
      : '<div style="margin-bottom:3px;line-height:0;">' + getFarmEmblemSVG(t.gold) + '</div>';

    return '<div class="ffm-tpl-card" data-template="' + t.key + '" data-fulfillment="' + f.kind + '" style="width:100%;max-width:' + maxWidth + ';margin:0 auto;background:' + t.bodyBg + ';border-radius:14px;overflow:hidden;border:1px solid ' + t.cardBorder + ';box-shadow:0 10px 28px rgba(0,0,0,0.12);container-type:inline-size;font-family:-apple-system,BlinkMacSystemFont,\x27Segoe UI\x27,Roboto,sans-serif;color:' + t.textDark + ';">'
      // Top Producer Header Band
      + '<div style="background:linear-gradient(135deg,' + t.headerBg + ' 0%,' + t.headerGradEnd + ' 100%);color:' + t.headerText + ';padding:' + (isTent ? '14px 12px' : '18px 16px') + ';position:relative;display:flex;align-items:center;justify-content:space-between;gap:6px;">'
      + '<div style="width:' + (isTent ? '54px' : '80px') + ';max-width:24%;flex-shrink:1;line-height:0;">' + getOrnamentSVG(t.ornament, t.gold, 'left').replace('<svg ', '<svg style="width:100%;height:auto;display:block;" ') + '</div>'
      + '<div style="flex:1;text-align:center;min-width:0;">'
      + emblem
      + '<div style="font-family:Georgia,\x27Times New Roman\x27,serif;font-size:' + (isTent ? '16px' : isFlyer ? '23px' : '19px') + ';font-weight:700;letter-spacing:0.09em;text-transform:uppercase;line-height:1.15;overflow-wrap:break-word;word-break:normal;font-size:min(' + (isTent ? '16px' : isFlyer ? '23px' : '19px') + ', ' + (isTent ? '4.3' : '4.4') + 'cqi);">' + escHtml(data.producerName) + '</div>'
      + (t.key !== 'standard' ? '<div style="font-size:10.5px;letter-spacing:0.14em;text-transform:uppercase;color:' + t.gold + ';margin-top:4px;font-weight:600;">' + escHtml(t.name) + '</div>' : '')
      + '</div>'
      + '<div style="width:' + (isTent ? '54px' : '80px') + ';max-width:24%;flex-shrink:1;line-height:0;">' + getOrnamentSVG(t.ornament, t.gold, 'right').replace('<svg ', '<svg style="width:100%;height:auto;display:block;" ') + '</div>'
      + '</div>'
      + themeStripeHTML(t, isTent ? 8 : 11)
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
          ? '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;border:1px solid #EFEAE0;border-radius:8px;"><tr><td align="center" valign="middle" height="124" style="height:124px;padding:6px;text-align:center;"><img src="' + escHtml(p.imageUrl) + '" alt="' + escHtml(p.name) + '" style="max-width:100%;max-height:112px;width:auto;height:auto;object-fit:contain;display:inline-block;border:0;"></td></tr></table>'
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
      + '<tr><td style="background:' + t.headerBg + ';padding:0;">'
      + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>'
      + '<td width="96" align="center" valign="middle" style="padding:12px 0 12px 10px;line-height:0;">' + getOrnamentSVG(t.ornament, t.gold, 'left').replace('width="84" height="70"', 'width="80" height="67"') + '</td>'
      + '<td align="center" valign="middle" style="padding:20px 6px;">'
      + (data.producerLogo ? '<img src="' + escHtml(data.producerLogo) + '" alt="' + escHtml(data.producerName) + '" style="max-height:42px;max-width:140px;width:auto;height:auto;object-fit:contain;margin:4px 0 8px;border-radius:6px;background:#fff;padding:3px 6px;"><br>' : '')
      + '<div style="font-family:Georgia,\x27Times New Roman\x27,serif;font-size:22px;font-weight:bold;letter-spacing:2px;color:' + t.headerText + ';text-transform:uppercase;">' + escHtml(data.producerName) + '</div>'
      + (t.key !== 'standard' ? '<div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:' + t.gold + ';margin-top:5px;font-weight:700;">' + escHtml(t.name) + '</div>' : '')
      + '</td>'
      + '<td width="96" align="center" valign="middle" style="padding:12px 10px 12px 0;line-height:0;">' + getOrnamentSVG(t.ornament, t.gold, 'right').replace('width="84" height="70"', 'width="80" height="67"') + '</td>'
      + '</tr></table></td></tr>'
      + '<tr><td style="padding:0;line-height:0;font-size:0;">' + themeStripeHTML(t, 12) + '</td></tr>'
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
      + (t.key !== 'standard' ? '<tr><td style="padding:0;line-height:0;font-size:0;">' + themeStripeHTML(t, 8) + '</td></tr>' : '')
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

    // Themed accent stripe / bunting band under header
    const stripeLayers = (t.stripe && t.stripe.length) ? t.stripe : [t.gold];
    let stripeH = 0;
    if (t.bunting && t.bunting.length) {
      const bh = Math.round(26 * S);
      ctx.fillStyle = t.trim || t.gold;
      ctx.fillRect(0, headerH, W, Math.round(3 * S));
      const n = Math.max(10, Math.round(W / (92 * S)));
      const fw = W / n;
      for (let i = 0; i < n; i++) {
        ctx.fillStyle = t.bunting[i % t.bunting.length];
        ctx.beginPath();
        ctx.moveTo(i * fw, headerH + Math.round(3 * S));
        ctx.lineTo((i + 1) * fw, headerH + Math.round(3 * S));
        ctx.lineTo(i * fw + fw / 2, headerH + bh);
        ctx.closePath();
        ctx.fill();
      }
      stripeH = bh;
    } else if (stripeLayers.length === 1) {
      stripeH = Math.round(6 * S);
      ctx.fillStyle = stripeLayers[0];
      ctx.fillRect(0, headerH - stripeH, W, stripeH);
    } else {
      const lh = Math.round(3.2 * S);
      stripeH = lh * stripeLayers.length;
      stripeLayers.forEach((c, i) => {
        ctx.fillStyle = c;
        ctx.fillRect(0, headerH + i * lh, W, lh + 1);
      });
    }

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
      // Contain fit inside the logo box with top/bottom padding so the logo is never clipped or stretched.
      const boxW = Math.round(120 * S), boxH = Math.round(Math.min(headerH * 0.30, 52 * S));
      const padL = Math.round(5 * S);
      const iw = emblemImg.naturalWidth || emblemImg.width || boxW, ih = emblemImg.naturalHeight || emblemImg.height || boxH;
      const lr = Math.min((boxW - padL * 2) / iw, (boxH - padL * 2) / ih);
      const ew = iw * lr, eh = ih * lr;
      const logoTop = Math.round(headerH * 0.08);
      if (data.producerLogo) {
        ctx.save();
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        roundRectPath(ctx, (W - ew) / 2 - padL, logoTop, ew + padL * 2, eh + padL * 2, Math.round(8 * S));
        ctx.fill();
        ctx.restore();
      }
      ctx.drawImage(emblemImg, (W - ew) / 2, logoTop + padL, ew, eh);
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
    let curY = headerH + (t.bunting || stripeLayers.length > 1 ? stripeH : 0) + Math.round(52 * S);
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
      // Reserve room for name, unit and the anchored price block so they never overlap on short cards
      const priceReserve = Math.round(80 * S);
      const textReserve = Math.round(16 * S) + Math.round(34 * S) + Math.round(28 * S);
      const imgH = Math.max(Math.round(56 * S), Math.min(
        Math.round(cardH * (rows === 1 ? 0.56 : 0.50)),
        cardH - innerPad * 2 - priceReserve - textReserve
      ));
      const imgW = cardW - innerPad * 2;
      const imgX = cx + innerPad;
      const imgY = cy + innerPad;

      // Product photo or clean styled fallback
      ctx.save();
      roundRectPath(ctx, imgX, imgY, imgW, imgH, Math.round(14 * S));
      ctx.clip();
      const img = loadedProdImgs[idx];
      if (img) {
        // Contain fit: the whole product photo / label stays visible, centered with clean padding.
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(imgX, imgY, imgW, imgH);
        const inset = Math.round(6 * S);
        const boxW = Math.max(1, imgW - inset * 2), boxH = Math.max(1, imgH - inset * 2);
        const ratio = Math.min(boxW / img.width, boxH / img.height);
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
    if (stripeLayers.length === 1 && !t.bunting) {
      ctx.fillStyle = stripeLayers[0];
      ctx.fillRect(0, footerY, W, Math.round(5 * S));
    } else {
      const fl = t.bunting ? [t.trim || t.gold, t.bunting[0], t.bunting[1]] : stripeLayers;
      const lh = Math.round(2.6 * S);
      fl.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(0, footerY + i * lh, W, lh + 1); });
    }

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
