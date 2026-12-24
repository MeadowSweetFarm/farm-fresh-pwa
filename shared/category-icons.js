(function (global) {
  'use strict';

  // Crisp 24x24 inline SVG paths (stroke-based, offline, matches ffm-ui.css)
  const SVG_DEFS = {
    bakery: {
      bg: '#FEF3C7', color: '#B45309',
      paths: '<path d="M4 13c0-4.2 3.6-7 8-7s8 2.8 8 7v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-3z"/><path d="M8.5 7.5 10 11"/><path d="M12 6.5 12.5 10.5"/><path d="M15.5 7.5 15 11"/>'
    },
    cheese: {
      bg: '#FEF9C3', color: '#A16207',
      paths: '<path d="M3 12 15 5l6 7v7a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-7z"/><path d="M3 12h18"/><circle cx="8.5" cy="15.5" r="1.2"/><circle cx="14.5" cy="16.5" r="1.5"/><circle cx="12" cy="13.8" r="0.8"/>'
    },
    dairy: {
      bg: '#E0F2FE', color: '#0369A1',
      paths: '<path d="M9 3h6v3l2.5 3.5A2 2 0 0 1 18 10.7V19a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-8.3a2 2 0 0 1 .5-1.2L9 6V3z"/><path d="M8.5 3h7"/><path d="M6 13h12"/>'
    },
    flour: {
      bg: '#F5EFE6', color: '#92400E',
      paths: '<path d="M12 21V5"/><path d="M12 6c-2.5 0-4-1.5-4-3.5C10.5 2.5 12 4 12 6z"/><path d="M12 6c2.5 0 4-1.5 4-3.5C13.5 2.5 12 4 12 6z"/><path d="M12 11c-3 0-4.5-1.5-4.5-3.5C10.5 7.5 12 9 12 11z"/><path d="M12 11c3 0 4.5-1.5 4.5-3.5C13.5 7.5 12 9 12 11z"/><path d="M12 16c-3 0-4.5-1.5-4.5-3.5C10.5 12.5 12 14 12 16z"/><path d="M12 16c3 0 4.5-1.5 4.5-3.5C13.5 12.5 12 14 12 16z"/>'
    },
    flowers: {
      bg: '#FCE7F3', color: '#BE185D',
      paths: '<circle cx="12" cy="12" r="2.5"/><path d="M12 9.5a2.5 2.5 0 1 1 2.2-3.7A2.5 2.5 0 1 1 14.5 12"/><path d="M14.5 12a2.5 2.5 0 1 1 1.2 4.3A2.5 2.5 0 1 1 12 14.5"/><path d="M12 14.5a2.5 2.5 0 1 1-3.7 1.2A2.5 2.5 0 1 1 9.5 12"/><path d="M9.5 12a2.5 2.5 0 1 1-1.2-4.3A2.5 2.5 0 1 1 12 9.5"/>'
    },
    fruit: {
      bg: '#FEE2E2', color: '#B91C1C',
      paths: '<path d="M12 7c-3.5-1-6.5 1.8-6.5 5.8 0 4.2 2.7 8.2 5.2 8.2 1 0 1.3-.5 1.3-.5s.3.5 1.3.5c2.5 0 5.2-4 5.2-8.2 0-4-3-6.8-6.5-5.8z"/><path d="M12 7c0-2 1.2-3.5 3-4"/><path d="M12 6.5c-1-1.6-2.8-2.2-4-1.8"/>'
    },
    health: {
      bg: '#DCFCE7', color: '#15803D',
      paths: '<path d="M12 21s-7-4.5-8.5-9.2C2.3 8 4.8 4.5 8.2 4.5c1.8 0 3.1 1 3.8 2.2.7-1.2 2-2.2 3.8-2.2 3.4 0 5.9 3.5 4.7 7.3C19 16.5 12 21 12 21z"/><path d="M12 9.5v5"/><path d="M9.5 12h5"/>'
    },
    meat: {
      bg: '#FFE4E6', color: '#9F1239',
      paths: '<path d="M19.5 10.5c0 4.8-3.8 8.5-9 8.5-3.6 0-6.5-2-6.5-4.8 0-1.9 1.3-3.4 3.2-4.3 1.5-.7 2.5-1.8 3.6-3.2 1.2-1.5 2.6-2.2 4.2-2.2 2.6 0 4.5 2.4 4.5 6z"/><circle cx="14.2" cy="9.5" r="1.6"/>'
    },
    pet: {
      bg: '#EDE9FE', color: '#6D28D9',
      paths: '<circle cx="6.5" cy="9.5" r="1.7"/><circle cx="10" cy="6.5" r="1.7"/><circle cx="14" cy="6.5" r="1.7"/><circle cx="17.5" cy="9.5" r="1.7"/><path d="M7.5 15.8c0-2.1 2-4.3 4.5-4.3s4.5 2.2 4.5 4.3c0 1.7-1.2 2.7-2.6 2.7-1 0-1.4-.4-1.9-.4s-.9.4-1.9.4c-1.4 0-2.6-1-2.6-2.7z"/>'
    },
    vegetables: {
      bg: '#DCFCE7', color: '#166534',
      paths: '<path d="M5 19c4.5-1.2 9.5-5 12.2-8.2 1.4-1.6 1.2-3.7-.3-5-1.4-1.3-3.5-1.3-5 .2C8.7 9 6 14 5 19z"/><path d="M16 5l2.5-2"/><path d="M17.5 7.5 21 6.5"/><path d="M14 4.5 14.5 2"/><path d="M9.5 12.5l2 2"/><path d="M12.5 9.5l1.5 1.5"/>'
    },
    eggs: {
      bg: '#FEF3C7', color: '#A16207',
      paths: '<path d="M12 3.5c-3.8 0-6.5 5.4-6.5 10.2A6.5 6.5 0 0 0 12 20.5a6.5 6.5 0 0 0 6.5-6.8C18.5 8.9 15.8 3.5 12 3.5z"/>'
    },
    honey: {
      bg: '#FEF3C7', color: '#D97706',
      paths: '<path d="M8 5h8v2l2 2v9a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V9l2-2V5z"/><path d="M7 5h10"/><path d="M6 12h12"/><path d="M6 16h12"/>'
    },
    coffee: {
      bg: '#F3E8E2', color: '#78350F',
      paths: '<path d="M4 8h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V8z"/><path d="M16 9h2a2.5 2.5 0 0 1 0 5h-2"/><path d="M8 4v2"/><path d="M12 4v2"/>'
    },
    beverages: {
      bg: '#E0F2FE', color: '#0284C7',
      paths: '<path d="M7 4h10l-1.3 15a2 2 0 0 1-2 1.8h-3.4a2 2 0 0 1-2-1.8L7 4z"/><path d="M7.6 10h8.8"/>'
    },
    poultry: {
      bg: '#FFEDD5', color: '#C2410C',
      paths: '<path d="M15 5a4 4 0 0 1 4 4c0 3-2.5 5-5 6l-4 4a2 2 0 1 1-2.8-2.8l4-4c1-2.5 3-5 5.8-5z"/><path d="M6 18l-2 2"/>'
    },
    fish: {
      bg: '#CFFAFE', color: '#0E7490',
      paths: '<path d="M3 12s3.5-5 9.5-5c4 0 7 2.5 8.5 5-1.5 2.5-4.5 5-8.5 5C6.5 17 3 12 3 12z"/><path d="M3 12l-1.5-3.5M3 12l-1.5 3.5"/><circle cx="16.5" cy="11" r="0.9"/>'
    },
    herbs: {
      bg: '#D1FAE5', color: '#047857',
      paths: '<path d="M6 20c1-6 5-12 13-14-1 8-6 13-13 14z"/><path d="M6 20 14 12"/>'
    },
    soap: {
      bg: '#E0E7FF', color: '#4338CA',
      paths: '<rect x="4" y="10" width="16" height="9" rx="3"/><circle cx="9" cy="6" r="1.5"/><circle cx="14.5" cy="5.5" r="2"/><circle cx="18" cy="7.5" r="1"/>'
    },
    crafts: {
      bg: '#F3E8FF', color: '#7E22CE',
      paths: '<path d="M12 3 14.5 8.5 20.5 9.2 16 13.3 17.2 19.2 12 16.3 6.8 19.2 8 13.3 3.5 9.2 9.5 8.5z"/>'
    },
    preserves: {
      bg: '#FCE7F3', color: '#9D174D',
      paths: '<rect x="6" y="7" width="12" height="13" rx="2.5"/><path d="M8 7V5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M6 12h12"/>'
    },
    snacks: {
      bg: '#FFEDD5', color: '#9A3412',
      paths: '<circle cx="12" cy="12" r="8"/><circle cx="9" cy="10" r="1"/><circle cx="14.5" cy="9.5" r="1"/><circle cx="10.5" cy="14.5" r="1"/><circle cx="15" cy="14" r="1"/>'
    }
  };

  const KEYWORD_RULES = [
    ['bakery', /\b(bakery|bake|bread|pastry|pastries|sourdough|muffin|cake|cookie|pie|donut|bun|roll)\b/],
    ['cheese', /\b(cheese|cheddar|brie|gouda|mozzarella|feta|curd)\b/],
    ['dairy', /\b(dairy|milk|cream|butter|yogurt|kefir|ice cream)\b/],
    ['flour', /\b(flour|grain|wheat|oat|barley|rye|cornmeal|mill|baking mix)\b/],
    ['flowers', /\b(flowers?|floral|bouquets?|blooms?|plants?|seedlings?|nursery|succulents?)\b/],
    ['fruit', /\b(fruit|apple|berry|berries|cherry|cherries|peach|pear|plum|melon|orchard)\b/],
    ['health', /\b(health|wellness|vitamin|supplement|tincture|salve|balm|remedy|herbal|cbd)\b/],
    ['meat', /\b(meat|beef|pork|lamb|bison|elk|venison|steak|sausage|bacon|jerky|butcher)\b/],
    ['pet', /\b(pet|dog|cat|puppy|treat|animal|livestock|feed)\b/],
    ['vegetables', /\b(veg|vegetable|vegetables|produce|green|greens|salad|carrot|potato|tomato|squash|garlic|onion|mushroom)\b/],
    ['eggs', /\b(egg|eggs)\b/],
    ['honey', /\b(honey|bee|beeswax|pollen|maple|syrup)\b/],
    ['coffee', /\b(coffee|tea|espresso|roast|cocoa|chai)\b/],
    ['beverages', /\b(beverage|drink|juice|cider|soda|kombucha|lemonade|water)\b/],
    ['poultry', /\b(poultry|chicken|turkey|duck|quail)\b/],
    ['fish', /\b(fish|seafood|trout|salmon)\b/],
    ['herbs', /\b(herb|herbs|spice|spices|seasoning|salt|pepper|rub)\b/],
    ['soap', /\b(soap|bath|lotion|body|skin|candle|wax|beauty)\b/],
    ['crafts', /\b(craft|crafts|handmade|art|pottery|wood|wool|fiber|gift|merch|apparel)\b/],
    ['preserves', /\b(jam|jelly|preserve|preserves|pickle|pickles|salsa|sauce|canning|canned|ferment)\b/],
    ['snacks', /\b(snack|snacks|nut|nuts|seed|seeds|granola|popcorn|chip|chips|candy|chocolate)\b/]
  ];

  const AUTO_PALETTES = [
    { bg: '#E6F4EA', color: '#1B4D3E' },
    { bg: '#FEF3C7', color: '#92400E' },
    { bg: '#E0F2FE', color: '#075985' },
    { bg: '#FCE7F3', color: '#9D174D' },
    { bg: '#EDE9FE', color: '#5B21B6' },
    { bg: '#FFEDD5', color: '#9A3412' },
    { bg: '#CCFBF1', color: '#115E59' },
    { bg: '#FEE2E2', color: '#991B1B' }
  ];

  function hashName(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
  }

  function resolveCategoryIcon(name) {
    const raw = String(name || '').trim();
    const norm = raw.toLowerCase();
    for (const [key, rx] of KEYWORD_RULES) {
      if (rx.test(norm)) {
        return { key, auto: false, ...SVG_DEFS[key] };
      }
    }
    // Auto-create a deterministic monogram + subtle farm-tag icon for any custom new category
    const words = raw.split(/\s+/).filter(Boolean);
    const initials = words.length >= 2
      ? (words[0][0] + words[1][0]).toUpperCase()
      : (raw.slice(0, 2) || 'FM').toUpperCase();
    const pal = AUTO_PALETTES[hashName(norm || 'default') % AUTO_PALETTES.length];
    return {
      key: 'auto-' + (norm || 'default'),
      auto: true,
      bg: pal.bg,
      color: pal.color,
      initials
    };
  }

  function getCategoryIconSvg(name, size) {
    const px = size || 18;
    const def = resolveCategoryIcon(name);
    if (def.auto) {
      return '<svg class="ffm-cat-svg" width="' + px + '" height="' + px + '" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
        '<rect x="2.5" y="2.5" width="19" height="19" rx="5.5" stroke="currentColor" stroke-width="1.8"/>' +
        '<text x="12" y="15.5" text-anchor="middle" font-family="Inter,system-ui,sans-serif" font-size="9.5" font-weight="700" fill="currentColor">' +
        def.initials.replace(/[<>&"]/g, '') + '</text></svg>';
    }
    return '<svg class="ffm-cat-svg" width="' + px + '" height="' + px + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      def.paths + '</svg>';
  }

  function getCategoryIconBadge(name, size) {
    const box = size || 34;
    const iconPx = Math.round(box * 0.56);
    const def = resolveCategoryIcon(name);
    return '<span class="ffm-cat-badge" style="display:inline-flex;align-items:center;justify-content:center;width:' + box + 'px;height:' + box + 'px;border-radius:9px;background:' + def.bg + ';color:' + def.color + ';flex-shrink:0">' +
      getCategoryIconSvg(name, iconPx) + '</span>';
  }

  global.FFMCategoryIcons = {
    resolve: resolveCategoryIcon,
    svg: getCategoryIconSvg,
    badge: getCategoryIconBadge
  };
})(window);
