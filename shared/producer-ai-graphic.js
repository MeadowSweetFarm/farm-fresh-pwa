/* Farm Fresh Montana — Producer AI Custom Graphic (ffm-v161)
 * Adds "AI Custom Graphic" (Illustrated Flyer / Scenic Photo) alongside the 13 seasonal templates
 * on producer_campaigns.html and marketing.html. Calls /.netlify/functions/generate-event-graphic
 * with the same fields location-promotions.html sends, so that function is unchanged.
 */
(function () {
  'use strict';
  var SERIF = 'Georgia, "Times New Roman", "Liberation Serif", serif';
  var SANS = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
  var ILL_SERIF = '"Cormorant Garamond", "Playfair Display", Georgia, "Times New Roman", "Liberation Serif", serif';
  var ILL_INK = '#181A17';
  var C = { deep: '#0b2514', forest: '#1B4D3E', gold: '#D4A84F', goldLight: '#F0D48A', cream: '#FAF6EE' };
  var PALETTES = [
    ['#D8DAC8', 'Warm Sage'], ['#F6F1E7', 'Soft Cream'], ['#EAE4D7', 'Warm Linen'], ['#EFE2DB', 'Harvest Blush'], ['#DCE6EA', 'Soft Sky']
  ];
  var FOOTER = 'Powered by Farm Fresh Montana  ·  www.farmfreshmt.com';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function clean(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
  function slug(s) { return clean(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'producer'; }

  function fulfillmentKind(t) {
    var s = String(t || 'both').toLowerCase();
    if (/predelivery|pre-delivery|pre_delivery/.test(s)) return 'predelivery';
    if (/pickup|location/.test(s)) return 'pickup';
    return 'both';
  }
  function fulfillmentLabel(t) {
    var k = fulfillmentKind(t);
    if (k === 'predelivery') return 'Pre-Order Online for Pre-Delivery';
    if (k === 'pickup') return 'Location Pick-Up';
    return 'Pre-Order Online or Location Pick-Up';
  }
  function discountLabel(type, value) {
    var v = Number(value) || 0;
    if (!v || type === 'none') return '';
    if (type === 'percent') return (Math.round(v * 100) / 100) + '% OFF';
    if (type === 'fixed') return '$' + (Math.round(v * 100) / 100).toFixed(v % 1 ? 2 : 0) + ' OFF';
    return '';
  }
  function dateLabel(start, end) {
    if (window.FFMMarketing && FFMMarketing.formatDateRange) return FFMMarketing.formatDateRange(start, end);
    return [start, end].filter(Boolean).join(' – ');
  }
  function productNames(products) {
    return (products || []).map(function (p) { return clean(p && p.name); }).filter(Boolean);
  }
  function locationNames(locations) {
    return (locations || []).map(function (l) { return clean(typeof l === 'string' ? l : (l && l.name)); }).filter(Boolean);
  }
  function pickupLine(d) {
    var k = fulfillmentKind(d.fulfillment);
    if (k === 'predelivery') return 'Pre-Delivery to your local farmstead location';
    var names = locationNames(d.locations);
    if (!names.length) return k === 'pickup' ? 'Pick up at your local farmstead location' : '';
    var shown = names.slice(0, 3).join('  ·  ');
    if (names.length > 3) shown += '  +' + (names.length - 3) + ' more';
    return (k === 'both' ? 'Pick up at: ' : 'Pick up at: ') + shown;
  }
  function suggestPrompt(d) {
    var names = productNames(d.products).slice(0, 3);
    if (names.length) {
      var list = names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0];
      return 'fresh ' + list.toLowerCase() + ' arranged on a rustic wooden table';
    }
    var h = clean(d.headline);
    return h ? h.toLowerCase() + ' with fresh Montana farm goods on a rustic wooden table' : 'fresh sourdough loaves and Montana honey jars on a rustic wooden table';
  }

  // ---------- Canvas helpers ----------
  function wrapLines(ctx, text, maxW, maxLines) {
    var words = clean(text).split(' ').filter(Boolean);
    var lines = [], cur = '';
    words.forEach(function (wd) {
      var test = cur ? cur + ' ' + wd : wd;
      if (ctx.measureText(test).width <= maxW || !cur) cur = test;
      else { lines.push(cur); cur = wd; }
    });
    if (cur) lines.push(cur);
    if (maxLines && lines.length > maxLines) {
      var keep = lines.slice(0, maxLines);
      keep[maxLines - 1] = lines.slice(maxLines - 1).join(' ');
      lines = keep;
    }
    return lines;
  }
  function fitLines(ctx, text, maxW, maxLines, startPx, minPx, weight, family) {
    var size = startPx, lines;
    do {
      ctx.font = weight + ' ' + size + 'px ' + family;
      lines = wrapLines(ctx, text, maxW, 0);
      if (lines.length <= maxLines && lines.every(function (l) { return ctx.measureText(l).width <= maxW; })) break;
      size -= 2;
    } while (size > minPx);
    ctx.font = weight + ' ' + size + 'px ' + family;
    lines = wrapLines(ctx, text, maxW, maxLines);
    return { size: size, lines: lines };
  }
  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function spaced(ctx, text, cx, y, spacing) {
    var chars = Array.from(String(text));
    var widths = chars.map(function (ch) { return ctx.measureText(ch).width; });
    var total = widths.reduce(function (a, b) { return a + b; }, 0) + spacing * Math.max(0, chars.length - 1);
    var x = cx - total / 2;
    ctx.textAlign = 'center';
    chars.forEach(function (ch, i) { ctx.fillText(ch, x + widths[i] / 2, y); x += widths[i] + spacing; });
    return total;
  }
  function diamond(ctx, x, y, r, color) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = color; ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();
  }
  function drawCover(ctx, img, W, H) {
    var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    var scale = Math.max(W / iw, H / ih);
    var dw = iw * scale, dh = ih * scale;
    ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
  }
  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = reject;
      img.src = src;
    });
  }
  var fontsReady = null;
  function ensureFonts() {
    if (fontsReady) return fontsReady;
    if (!document.fonts || !document.fonts.load) { fontsReady = Promise.resolve(); return fontsReady; }
    fontsReady = Promise.all([
      document.fonts.load('500 64px "Cormorant Garamond"'),
      document.fonts.load('600 64px "Cormorant Garamond"'),
      document.fonts.load('400 48px "Cormorant Garamond"'),
      document.fonts.load('500 48px "Playfair Display"')
    ]).then(function () { return document.fonts.ready; }).catch(function () {});
    return fontsReady;
  }
  function hexToRgb(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
    var n = m ? parseInt(m[1], 16) : 0xD8DAC8;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  // Remove the flat AI background from a spot illustration (same approach as location-promotions.html).
  function prepareSpot(img, bgHex) {
    var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, w, h);
    var image;
    try { image = x.getImageData(0, 0, w, h); } catch (e) { return c; }
    var d = image.data;
    var target = hexToRgb(bgHex);
    function patch(x0, y0, size) {
      var r = 0, g = 0, b = 0, n = 0;
      for (var yy = y0; yy < y0 + size && yy < h; yy++) for (var xx = x0; xx < x0 + size && xx < w; xx++) {
        var i = (yy * w + xx) * 4; r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
      }
      return [r / n, g / n, b / n];
    }
    var ps = Math.max(4, Math.round(Math.min(w, h) * 0.035));
    var corners = [patch(0, 0, ps), patch(w - ps, 0, ps), patch(0, h - ps, ps), patch(w - ps, h - ps, ps)];
    var avg = [0, 1, 2].map(function (k) { return corners.reduce(function (s, q) { return s + q[k]; }, 0) / 4; });
    var far = 0, farD = -1;
    corners.forEach(function (q, idx) {
      var dd = Math.hypot(q[0] - avg[0], q[1] - avg[1], q[2] - avg[2]);
      if (dd > farD) { farD = dd; far = idx; }
    });
    var bg = [0, 1, 2].map(function (k) {
      var s = 0, n = 0;
      corners.forEach(function (q, idx) { if (idx !== far || farD < 18) { s += q[k]; n++; } });
      return s / n;
    });
    function distBg(i) {
      return Math.min(
        Math.hypot(d[i] - bg[0], d[i + 1] - bg[1], d[i + 2] - bg[2]),
        Math.hypot(d[i] - target[0], d[i + 1] - target[1], d[i + 2] - target[2])
      );
    }
    var hard = 34, soft = 70;
    var seen = new Uint8Array(w * h);
    var stack = [];
    function push(px, py) {
      if (px < 0 || py < 0 || px >= w || py >= h) return;
      var p = py * w + px;
      if (seen[p]) return;
      if (distBg(p * 4) > soft) return;
      seen[p] = 1;
      stack.push(p);
    }
    for (var sx = 0; sx < w; sx++) { push(sx, 0); push(sx, h - 1); }
    for (var sy = 0; sy < h; sy++) { push(0, sy); push(w - 1, sy); }
    while (stack.length) {
      var p = stack.pop();
      var px = p % w, py = (p / w) | 0;
      var i = p * 4;
      var dist = distBg(i);
      if (dist <= hard) d[i + 3] = 0;
      else {
        var a = (dist - hard) / (soft - hard);
        a = a * a * (3 - 2 * a);
        d[i + 3] = Math.round(d[i + 3] * a);
      }
      push(px + 1, py); push(px - 1, py); push(px, py + 1); push(px, py - 1);
    }
    for (var k = 0; k < w * h; k++) {
      var ii = k * 4;
      if (!d[ii + 3]) continue;
      var dk = distBg(ii);
      if (dk < 16) d[ii + 3] = 0;
      else if (dk < 28) d[ii + 3] = Math.round(d[ii + 3] * ((dk - 16) / 12));
    }
    var feather = Math.max(8, Math.round(Math.min(w, h) * 0.12));
    for (var yy2 = 0; yy2 < h; yy2++) {
      for (var xx2 = 0; xx2 < w; xx2++) {
        var edge = Math.min(xx2, yy2, w - 1 - xx2, h - 1 - yy2);
        if (edge >= feather) continue;
        var t = edge / feather;
        t = t * t * (3 - 2 * t);
        var idx = (yy2 * w + xx2) * 4;
        d[idx + 3] = Math.round(d[idx + 3] * t);
      }
    }
    var cx = w / 2, cy = h / 2;
    var rInner = Math.min(w, h) * 0.40, rOuter = Math.min(w, h) * 0.495;
    for (var yy3 = 0; yy3 < h; yy3++) {
      for (var xx3 = 0; xx3 < w; xx3++) {
        var rr = Math.hypot(xx3 - cx, yy3 - cy);
        if (rr <= rInner) continue;
        var u = rr >= rOuter ? 0 : 1 - (rr - rInner) / (rOuter - rInner);
        u = u * u * (3 - 2 * u);
        var id3 = (yy3 * w + xx3) * 4;
        d[id3 + 3] = Math.round(d[id3 + 3] * u);
      }
    }
    x.putImageData(image, 0, 0);
    return cropSpot(c);
  }
  function cropSpot(c) {
    var w = c.width, h = c.height;
    var ctx = c.getContext('2d', { willReadFrequently: true });
    var d;
    try { d = ctx.getImageData(0, 0, w, h).data; } catch (e) { return c; }
    var minX = w, minY = h, maxX = -1, maxY = -1;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] > 16) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
    if (maxX < minX || maxY < minY) return c;
    var pad = Math.round(Math.max(maxX - minX, maxY - minY) * 0.04);
    minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
    maxX = Math.min(w - 1, maxX + pad); maxY = Math.min(h - 1, maxY + pad);
    var cw = maxX - minX + 1, ch = maxY - minY + 1;
    if (cw >= w * 0.96 && ch >= h * 0.96) return c;
    var out = document.createElement('canvas');
    out.width = cw; out.height = ch;
    out.getContext('2d').drawImage(c, minX, minY, cw, ch, 0, 0, cw, ch);
    return out;
  }
  function drawSpotContain(ctx, spot, cx, cy, boxW, boxH) {
    var scale = Math.min(boxW / spot.width, boxH / spot.height);
    var dw = spot.width * scale, dh = spot.height * scale;
    ctx.drawImage(spot, cx - dw / 2, cy - dh / 2, dw, dh);
  }

  // Built-in illustrated fallback: a soft painted basket of farm goods.
  function drawBuiltinSpot(ctx, cx, cy, size) {
    ctx.save();
    ctx.translate(cx, cy);
    var s = size / 400;
    ctx.scale(s, s);
    // leaves behind
    ctx.fillStyle = 'rgba(92,122,78,0.85)';
    [[-120, -70, -0.7], [-70, -120, -0.3], [10, -140, 0.05], [80, -115, 0.35], [130, -60, 0.8]].forEach(function (L) {
      ctx.save(); ctx.translate(L[0], L[1]); ctx.rotate(L[2]);
      ctx.beginPath(); ctx.ellipse(0, 0, 22, 62, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    });
    // bread loaf
    ctx.fillStyle = '#C98A45';
    ctx.beginPath(); ctx.ellipse(-70, -40, 78, 50, -0.15, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(120,70,30,0.6)'; ctx.lineWidth = 5;
    [-100, -70, -40].forEach(function (x) { ctx.beginPath(); ctx.moveTo(x, -78); ctx.lineTo(x + 18, -30); ctx.stroke(); });
    // honey jar
    ctx.fillStyle = '#E0A93A';
    roundRect(ctx, 30, -95, 80, 95, 14); ctx.fill();
    ctx.fillStyle = '#8a5a2b';
    roundRect(ctx, 36, -112, 68, 22, 6); ctx.fill();
    ctx.fillStyle = 'rgba(255,245,210,0.55)';
    roundRect(ctx, 42, -80, 16, 64, 6); ctx.fill();
    // eggs
    ctx.fillStyle = '#F3E6CC';
    [[-150, 10], [-118, 18], [-134, -6]].forEach(function (e) { ctx.beginPath(); ctx.ellipse(e[0], e[1], 18, 24, 0, 0, Math.PI * 2); ctx.fill(); });
    // tomatoes
    ctx.fillStyle = '#C8452F';
    [[130, 5, 26], [160, 22, 20]].forEach(function (t) { ctx.beginPath(); ctx.arc(t[0], t[1], t[2], 0, Math.PI * 2); ctx.fill(); });
    // basket
    ctx.fillStyle = '#A8743E';
    ctx.beginPath();
    ctx.moveTo(-175, 0); ctx.lineTo(175, 0); ctx.lineTo(140, 120); ctx.lineTo(-140, 120); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(90,55,25,0.45)'; ctx.lineWidth = 4;
    for (var i = 1; i < 5; i++) { var yy = i * 24; ctx.beginPath(); ctx.moveTo(-170 + i * 6, yy); ctx.lineTo(170 - i * 6, yy); ctx.stroke(); }
    for (var j = -6; j <= 6; j++) { ctx.beginPath(); ctx.moveTo(j * 26, 2); ctx.lineTo(j * 20, 118); ctx.stroke(); }
    ctx.fillStyle = '#8C5E30';
    roundRect(ctx, -185, -14, 370, 24, 10); ctx.fill();
    ctx.restore();
  }

  // Built-in scenic fallback: Montana sky, ridges, fields.
  function drawBuiltinScene(ctx, W, H, seed) {
    var horizon = H * (H > W * 1.5 ? 0.42 : 0.5);
    var sky = ctx.createLinearGradient(0, 0, 0, horizon * 1.05);
    sky.addColorStop(0, '#2f5f86'); sky.addColorStop(0.3, '#7f9fb0'); sky.addColorStop(0.55, '#f2c27a'); sky.addColorStop(0.72, '#f6a64f'); sky.addColorStop(1, '#b8642c');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    var sunX = W * 0.66, sunY = horizon * 0.7;
    var glow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, W * 0.55);
    glow.addColorStop(0, 'rgba(255,206,120,0.85)'); glow.addColorStop(1, 'rgba(255,200,120,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
    var rand = (function (a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })(seed || 7);
    [['#8d7a86', 0.16], ['#6a5560', 0.11], ['#463640', 0.07], ['#2a2320', 0.035]].forEach(function (L, i) {
      var base = horizon - H * (0.07 - i * 0.035);
      ctx.beginPath(); ctx.moveTo(0, H);
      var n = 10;
      for (var k = 0; k <= n; k++) {
        var x = W * k / n, y = base - Math.pow(rand(), 0.8) * H * L[1];
        if (k === 0) ctx.lineTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.lineTo(W, H); ctx.closePath(); ctx.fillStyle = L[0]; ctx.fill();
    });
    var fg = ctx.createLinearGradient(0, horizon, 0, H);
    fg.addColorStop(0, '#c99a3e'); fg.addColorStop(0.45, '#8a6422'); fg.addColorStop(1, '#4a3412');
    ctx.fillStyle = fg; ctx.fillRect(0, horizon + H * 0.01, W, H);
    // barn silhouette
    ctx.save(); ctx.translate(W * 0.27, horizon + H * 0.12); ctx.scale(W / 1080, W / 1080);
    ctx.fillStyle = '#6e2a20'; ctx.fillRect(-150, -150, 300, 156);
    ctx.fillStyle = '#2c2622';
    ctx.beginPath(); ctx.moveTo(-172, -146); ctx.lineTo(-118, -214); ctx.lineTo(0, -262); ctx.lineTo(118, -214); ctx.lineTo(172, -146); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f6c56a'; ctx.fillRect(-124, -96, 36, 44); ctx.fillRect(88, -96, 36, 44);
    ctx.fillStyle = '#8d3a2b'; ctx.fillRect(-56, -98, 116, 104);
    ctx.restore();
  }

  // ---------- Arched producer name ----------
  function drawArcText(ctx, text, cx, baselineY, radius, size, tracking) {
    var label = String(text || '').toUpperCase();
    ctx.font = '500 ' + size + 'px ' + ILL_SERIF;
    var chars = Array.from(label);
    if (!chars.length) return;
    var widths = chars.map(function (ch) { return ctx.measureText(ch).width; });
    var total = widths.reduce(function (a, b) { return a + b; }, 0) + tracking * Math.max(0, chars.length - 1);
    var theta = total / radius;
    var angle = -Math.PI / 2 - theta / 2;
    var cy = baselineY + radius;
    ctx.save();
    ctx.fillStyle = ILL_INK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    chars.forEach(function (ch, i) {
      var half = (widths[i] / 2) / radius;
      angle += half;
      ctx.save();
      ctx.translate(cx + radius * Math.cos(angle), cy + radius * Math.sin(angle));
      ctx.rotate(angle + Math.PI / 2);
      ctx.fillText(ch, 0, 0);
      ctx.restore();
      angle += half + tracking / radius;
    });
    ctx.restore();
  }
  function fitArcName(ctx, text, maxW) {
    var label = String(text || 'Local Producer').toUpperCase();
    var size = 68, radius = 980;
    while (size > 26) {
      ctx.font = '500 ' + size + 'px ' + ILL_SERIF;
      var tracking = size * 0.14;
      var chars = Array.from(label);
      var total = chars.reduce(function (a, ch) { return a + ctx.measureText(ch).width; }, 0) + tracking * Math.max(0, chars.length - 1);
      var theta = total / radius;
      if (2 * radius * Math.sin(theta / 2) <= maxW && theta < 1.15) break;
      size -= 2;
    }
    return { size: size, radius: radius, tracking: size * 0.14, label: label };
  }

  function canvasSize(format) {
    if (format === 'story') return { W: 1080, H: 1920 };
    if (format === 'square') return { W: 1080, H: 1080 };
    return { W: 1080, H: 1350 };
  }

  // ---------- Illustrated Flyer ----------
  function renderIllustrated(ctx, W, H, st, d) {
    var bg = st.bgHex || '#D8DAC8';
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    var story = H / W > 1.5;
    var square = Math.abs(H - W) < 2;

    var footerSpace = story ? 120 : 84;
    var topPad = story ? 150 : (square ? 50 : 70);
    var arc = fitArcName(ctx, d.producerName || 'Local Producer', W * 0.78);
    var arcBaseline = topPad + arc.size * 0.85;
    drawArcText(ctx, arc.label, W / 2, arcBaseline, arc.radius, arc.size, arc.tracking);
    // small eyebrow under the arch
    ctx.fillStyle = 'rgba(24,26,23,0.7)';
    ctx.font = '500 ' + (square ? 24 : 28) + 'px ' + ILL_SERIF;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    var eyebrowY = arcBaseline + (square ? 34 : 42);
    spaced(ctx, 'PRODUCER SPECIAL', W / 2, eyebrowY, 6);
    var arcBottom = eyebrowY + 6;

    var headline = clean(d.headline) || 'Seasonal Farm Special';
    var titleFit = fitLines(ctx, headline.toUpperCase(), W * 0.80, 3, square ? 74 : (story ? 108 : 96), 36, '500', ILL_SERIF);
    // Account for the letter spacing added when drawing the headline.
    while (titleFit.size > 30 && titleFit.lines.some(function (ln) { ctx.font = '500 ' + titleFit.size + 'px ' + ILL_SERIF; return ctx.measureText(ln).width + ln.length * titleFit.size * 0.045 > W * 0.84; })) {
      titleFit = fitLines(ctx, headline.toUpperCase(), W * 0.74, 3, titleFit.size - 2, 28, '500', ILL_SERIF);
    }
    var titleLH = titleFit.size * 1.18;
    var titleH = titleFit.lines.length * titleLH;

    var disc = discountLabel(d.discountType, d.discountValue);
    var discH = disc ? (square ? 70 : 84) : 0;
    var dates = (d.startDate || d.endDate) ? dateLabel(d.startDate, d.endDate) : '';
    var dateSize = square ? 34 : (story ? 46 : 42);
    var dateH = dates ? dateSize * 1.3 : 0;
    var fulfil = fulfillmentLabel(d.fulfillment).toUpperCase();
    var fulfilSize = square ? 28 : (story ? 38 : 34);
    var fulfilH = fulfilSize * 1.4;
    var pick = pickupLine(d);
    ctx.font = '500 ' + (square ? 28 : (story ? 38 : 34)) + 'px ' + ILL_SERIF;
    var pickSize = square ? 28 : (story ? 38 : 34);
    var pickLines = pick ? wrapLines(ctx, pick, W * 0.82, 2) : [];
    var pickH = pickLines.length * pickSize * 1.3;
    var prods = productNames(d.products).slice(0, 3).join('  ·  ');
    var prodSize = square ? 26 : (story ? 36 : 32);
    var prodLines = [];
    if (prods) {
      var pf = fitLines(ctx, prods, W * 0.8, 2, prodSize, 18, 'italic 400', ILL_SERIF);
      prodSize = pf.size;
      prodLines = pf.lines;
      // fitLines may merge overflow into the last line; shrink until every line fits.
      while (prodSize > 16 && prodLines.some(function (ln) { ctx.font = 'italic 400 ' + prodSize + 'px ' + ILL_SERIF; return ctx.measureText(ln).width > W * 0.82; })) {
        prodSize -= 2;
        ctx.font = 'italic 400 ' + prodSize + 'px ' + ILL_SERIF;
        prodLines = wrapLines(ctx, prods, W * 0.8, 0);
      }
      if (prodLines.length > 3) prodLines = prodLines.slice(0, 3);
    }
    var prodH = prodLines.length * prodSize * 1.3;

    var g1 = square ? 14 : (story ? 40 : 26);
    var g2 = square ? 14 : (story ? 40 : 28);
    var lower = titleH + (discH ? 18 + discH : 0) + (dateH ? 16 + dateH : 0) + 14 + fulfilH + (pickH ? 6 + pickH : 0) + (prodH ? 10 + prodH : 0);
    var reserved = arcBottom + g1 + g2 + lower + footerSpace;
    var illH = Math.max(square ? 140 : 180, H - reserved);
    var illMax = square ? H * 0.30 : (story ? H * 0.27 : H * 0.32);
    if (illH > illMax) illH = illMax;

    var y = arcBottom + g1;
    var illCy = y + illH / 2;
    if (st.spot) drawSpotContain(ctx, st.spot, W / 2, illCy, Math.min(W * 0.74, illH * 1.45), illH + (square ? 10 : 30));
    else drawBuiltinSpot(ctx, W / 2, illCy, Math.min(illH * 1.05, W * 0.5));
    y += illH + g2;

    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = ILL_INK;
    ctx.font = '500 ' + titleFit.size + 'px ' + ILL_SERIF;
    titleFit.lines.forEach(function (ln) {
      y += titleFit.size * 0.82;
      spaced(ctx, ln.toUpperCase(), W / 2, y, titleFit.size * 0.045);
      y += titleLH - titleFit.size * 0.82;
    });

    if (disc) {
      y += 18;
      var ds = square ? 38 : 46;
      ctx.font = '700 ' + ds + 'px ' + SANS;
      var dw = ctx.measureText(disc).width + 90;
      roundRect(ctx, (W - dw) / 2, y, dw, discH, discH / 2);
      ctx.fillStyle = C.forest; ctx.fill();
      ctx.strokeStyle = C.gold; ctx.lineWidth = 3;
      roundRect(ctx, (W - dw) / 2 + 5, y + 5, dw - 10, discH - 10, (discH - 10) / 2); ctx.stroke();
      ctx.fillStyle = C.goldLight;
      ctx.textBaseline = 'middle';
      spaced(ctx, disc, W / 2, y + discH / 2 + 2, 3);
      ctx.textBaseline = 'alphabetic';
      y += discH;
    }

    // thin rule
    y += 16;
    ctx.strokeStyle = 'rgba(44,48,41,0.55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(W * 0.3, y); ctx.lineTo(W * 0.7, y); ctx.stroke();
    diamond(ctx, W / 2, y, 6, ILL_INK);

    if (dates) {
      y += 16;
      ctx.fillStyle = ILL_INK;
      ctx.font = '500 ' + dateSize + 'px ' + ILL_SERIF;
      y += dateSize * 0.9;
      spaced(ctx, dates.toUpperCase(), W / 2, y, dateSize * 0.06);
      y += dateH - dateSize * 0.9;
    }
    y += 14;
    ctx.fillStyle = C.forest;
    ctx.font = '600 ' + fulfilSize + 'px ' + ILL_SERIF;
    y += fulfilSize * 0.9;
    spaced(ctx, fulfil, W / 2, y, fulfilSize * 0.1);
    y += fulfilH - fulfilSize * 0.9;

    if (pickLines.length) {
      y += 6;
      ctx.fillStyle = ILL_INK;
      ctx.font = '500 ' + pickSize + 'px ' + ILL_SERIF;
      pickLines.forEach(function (ln) {
        y += pickSize * 0.95;
        ctx.textAlign = 'center';
        ctx.fillText(ln, W / 2, y);
        y += pickSize * 0.35;
      });
    }
    if (prodLines.length) {
      y += 10;
      ctx.fillStyle = 'rgba(24,26,23,0.82)';
      ctx.font = 'italic 400 ' + prodSize + 'px ' + ILL_SERIF;
      prodLines.forEach(function (ln) {
        y += prodSize * 0.95;
        ctx.textAlign = 'center';
        ctx.fillText(ln, W / 2, y);
        y += prodSize * 0.35;
      });
    }

    ctx.fillStyle = 'rgba(44,48,41,0.66)';
    ctx.font = '500 ' + (story ? 26 : 22) + 'px ' + ILL_SERIF;
    ctx.fillText(FOOTER, W / 2, H - (story ? 64 : 42));
  }

  // ---------- Scenic Photo ----------
  function drawBadge(ctx, W, name, top) {
    var label = clean(name || 'Local Producer').toUpperCase();
    var size = 40;
    ctx.font = '700 ' + size + 'px ' + SANS;
    var maxText = W * 0.66;
    while (ctx.measureText(label).width + label.length * 4 > maxText && size > 20) { size -= 1; ctx.font = '700 ' + size + 'px ' + SANS; }
    var textW = ctx.measureText(label).width + label.length * 4;
    var bw = Math.max(W * 0.46, textW + 150), bh = 124;
    var x = (W - bw) / 2, y = top;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 28; ctx.shadowOffsetY = 10;
    var bg = ctx.createLinearGradient(0, y, 0, y + bh);
    bg.addColorStop(0, '#143d2a'); bg.addColorStop(0.5, C.forest); bg.addColorStop(1, C.deep);
    ctx.fillStyle = bg;
    roundRect(ctx, x, y, bw, bh, 18); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = C.gold; ctx.lineWidth = 3;
    roundRect(ctx, x + 7, y + 7, bw - 14, bh - 14, 13); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,212,138,0.55)'; ctx.lineWidth = 1.2;
    roundRect(ctx, x + 14, y + 14, bw - 28, bh - 28, 9); ctx.stroke();
    [[x + 7, y + 7], [x + bw - 7, y + 7], [x + 7, y + bh - 7], [x + bw - 7, y + bh - 7]].forEach(function (c) { diamond(ctx, c[0], c[1], 6, C.goldLight); });
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = C.goldLight;
    ctx.font = '700 ' + size + 'px ' + SANS;
    spaced(ctx, label, W / 2, y + 50, 4);
    ctx.fillStyle = 'rgba(250,246,238,0.92)';
    ctx.font = '600 22px ' + SANS;
    var sub = 'PRODUCER SPECIAL';
    var sw = ctx.measureText(sub).width + sub.length * 6;
    spaced(ctx, sub, W / 2, y + 90, 6);
    ctx.strokeStyle = C.gold; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(W / 2 - sw / 2 - 60, y + 90); ctx.lineTo(W / 2 - sw / 2 - 16, y + 90);
    ctx.moveTo(W / 2 + sw / 2 + 16, y + 90); ctx.lineTo(W / 2 + sw / 2 + 60, y + 90); ctx.stroke();
  }

  function renderPhoto(ctx, W, H, st, d) {
    var story = H / W > 1.5;
    if (st.bg) drawCover(ctx, st.bg, W, H);
    else drawBuiltinScene(ctx, W, H, st.seed);

    var scrimTop = H * (story ? 0.40 : 0.30);
    var sc = ctx.createLinearGradient(0, scrimTop, 0, H);
    sc.addColorStop(0, 'rgba(11,37,20,0)');
    sc.addColorStop(0.28, 'rgba(11,37,20,0.66)');
    sc.addColorStop(0.6, 'rgba(11,37,20,0.92)');
    sc.addColorStop(1, 'rgba(7,24,13,0.97)');
    ctx.fillStyle = sc; ctx.fillRect(0, scrimTop, W, H - scrimTop);
    var ts = ctx.createLinearGradient(0, 0, 0, H * 0.22);
    ts.addColorStop(0, 'rgba(11,37,20,0.42)'); ts.addColorStop(1, 'rgba(11,37,20,0)');
    ctx.fillStyle = ts; ctx.fillRect(0, 0, W, H * 0.22);

    drawBadge(ctx, W, d.producerName, story ? 110 : 54);

    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    var maxW = W * 0.86;
    var footerY = H - (story ? 96 : 62);
    var bottomLimit = footerY - (story ? 96 : 70);

    var titleFit = fitLines(ctx, clean(d.headline) || 'Seasonal Farm Special', maxW, story ? 3 : 2, story ? 116 : 100, 50, '700', SERIF);
    var disc = discountLabel(d.discountType, d.discountValue);
    var dates = (d.startDate || d.endDate) ? dateLabel(d.startDate, d.endDate) : '';
    var pill = [disc, dates].filter(Boolean).join('   ·   ');
    var fulfil = fulfillmentLabel(d.fulfillment);
    var pick = pickupLine(d);
    var prods = productNames(d.products).slice(0, 3).join('  ·  ');
    var bodySize = story ? 40 : 34;
    ctx.font = '500 ' + bodySize + 'px ' + SANS;
    var pickLines = pick ? wrapLines(ctx, pick, maxW * 0.94, 2) : [];
    var prodSize = bodySize - 4;
    var prodLines = [];
    if (prods) {
      prodLines = wrapLines((ctx.font = 'italic 500 ' + prodSize + 'px ' + SERIF, ctx), prods, maxW * 0.94, 0);
      while (prodLines.length > 2 && prodSize > 18) {
        prodSize -= 2;
        ctx.font = 'italic 500 ' + prodSize + 'px ' + SERIF;
        prodLines = wrapLines(ctx, prods, maxW * 0.94, 0);
      }
      if (prodLines.length > 2) prodLines = prodLines.slice(0, 2);
    }

    var pillH = story ? 84 : 74;
    var total = titleFit.lines.length * titleFit.size * 1.08;
    if (pill) total += (story ? 50 : 38) + pillH;
    total += (story ? 44 : 34) + bodySize * 1.2;
    total += pickLines.length * bodySize * 1.25;
    if (prodLines.length) total += 10 + prodLines.length * (bodySize - 4) * 1.25;

    var y = bottomLimit - total;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 4;
    ctx.fillStyle = C.cream;
    ctx.font = '700 ' + titleFit.size + 'px ' + SERIF;
    titleFit.lines.forEach(function (ln) {
      y += titleFit.size * 0.86;
      ctx.fillText(ln, W / 2, y);
      y += titleFit.size * 0.22;
    });
    ctx.restore();

    if (pill) {
      y += story ? 50 : 38;
      var ps = story ? 42 : 38;
      ctx.font = '700 ' + ps + 'px ' + SANS;
      while (ctx.measureText(pill).width > maxW - 90 && ps > 22) { ps -= 2; ctx.font = '700 ' + ps + 'px ' + SANS; }
      var pw = Math.min(W * 0.9, ctx.measureText(pill).width + 96);
      var px = (W - pw) / 2;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4;
      var pg = ctx.createLinearGradient(px, y, px + pw, y + pillH);
      pg.addColorStop(0, '#E6C26A'); pg.addColorStop(0.5, C.gold); pg.addColorStop(1, '#C2933B');
      ctx.fillStyle = pg;
      roundRect(ctx, px, y, pw, pillH, pillH / 2); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = 'rgba(250,246,238,0.55)'; ctx.lineWidth = 2;
      roundRect(ctx, px + 5, y + 5, pw - 10, pillH - 10, (pillH - 10) / 2); ctx.stroke();
      ctx.fillStyle = C.deep;
      ctx.textBaseline = 'middle';
      ctx.fillText(pill, W / 2, y + pillH / 2 + 2);
      ctx.textBaseline = 'alphabetic';
      y += pillH;
    }

    y += story ? 44 : 34;
    ctx.fillStyle = C.goldLight;
    ctx.font = '700 ' + bodySize + 'px ' + SANS;
    y += bodySize;
    spaced(ctx, fulfil.toUpperCase(), W / 2, y, 2);
    y += bodySize * 0.2;

    ctx.fillStyle = C.cream;
    ctx.font = '500 ' + bodySize + 'px ' + SANS;
    pickLines.forEach(function (ln) {
      y += bodySize * 1.05;
      ctx.fillText(ln, W / 2, y);
      y += bodySize * 0.2;
    });
    if (prodLines.length) {
      y += 10;
      ctx.fillStyle = 'rgba(250,246,238,0.88)';
      ctx.font = 'italic 500 ' + prodSize + 'px ' + SERIF;
      prodLines.forEach(function (ln) {
        y += (bodySize - 4) * 1.05;
        ctx.fillText(ln, W / 2, y);
        y += (bodySize - 4) * 0.2;
      });
    }

    var ruleY = footerY - (story ? 52 : 40);
    var rg = ctx.createLinearGradient(W * 0.1, 0, W * 0.9, 0);
    rg.addColorStop(0, 'rgba(212,168,79,0)'); rg.addColorStop(0.5, C.gold); rg.addColorStop(1, 'rgba(212,168,79,0)');
    ctx.strokeStyle = rg; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(W * 0.1, ruleY); ctx.lineTo(W * 0.9, ruleY); ctx.stroke();
    diamond(ctx, W / 2, ruleY, 7, C.goldLight);
    ctx.fillStyle = 'rgba(250,246,238,0.92)';
    ctx.font = '600 ' + (story ? 30 : 27) + 'px ' + SANS;
    ctx.fillText(FOOTER, W / 2, footerY);
    ctx.strokeStyle = 'rgba(212,168,79,0.75)'; ctx.lineWidth = 4;
    ctx.strokeRect(22, 22, W - 44, H - 44);
  }

  function paint(canvas, st, d) {
    var size = canvasSize(st.format);
    if (canvas.width !== size.W || canvas.height !== size.H) { canvas.width = size.W; canvas.height = size.H; }
    var ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, size.W, size.H);
    if (st.style === 'illustrated') renderIllustrated(ctx, size.W, size.H, st, d || {});
    else renderPhoto(ctx, size.W, size.H, st, d || {});
  }

  // ---------- UI ----------
  var CSS = ''
    + '.pai-toggle{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:4px 0 12px}'
    + '.pai-mode{border:2px solid #E5DDD0;background:#fff;color:#1E2421;border-radius:10px;padding:10px 8px;cursor:pointer;text-align:left;font:inherit}'
    + '.pai-mode strong{display:block;font-size:.9rem;color:#1B4D3E}'
    + '.pai-mode span{display:block;font-size:.74rem;color:#5C645E;margin-top:2px;line-height:1.3}'
    + '.pai-mode.active{border-color:#1B4D3E;background:#F0F7F4;box-shadow:0 0 0 2px rgba(27,77,62,.18)}'
    + '.pai-mode[data-mode="ai"].active{border-color:#C9A227;background:#FBF6E8;box-shadow:0 0 0 2px rgba(201,162,39,.22)}'
    + '.pai-box{border:1.5px solid #E6D29A;background:#FFFDF7;border-radius:12px;padding:12px;margin-bottom:12px}'
    + '.pai-label{display:block;font-size:.78rem;font-weight:700;color:#1B4D3E;margin:10px 0 5px;text-transform:uppercase;letter-spacing:.04em}'
    + '.pai-label:first-child{margin-top:0}'
    + '.pai-opt{font-weight:500;color:#888;text-transform:none;letter-spacing:0}'
    + '.pai-styles{display:grid;grid-template-columns:1fr 1fr;gap:8px}'
    + '.pai-style{border:1.5px solid #D8D2C6;background:#fff;border-radius:9px;padding:8px 9px;cursor:pointer;text-align:left;font:inherit}'
    + '.pai-style strong{display:block;font-size:.84rem;color:#1B4D3E}'
    + '.pai-style span{display:block;font-size:.72rem;color:#5C645E;margin-top:2px;line-height:1.3}'
    + '.pai-style.active{border-color:#1B4D3E;box-shadow:0 0 0 2px rgba(27,77,62,.2);background:#F0F7F4}'
    + '.pai-box input[type=text]{width:100%;padding:9px 11px;border:1px solid #D8D2C6;border-radius:8px;font-size:.92rem;font-family:inherit;box-sizing:border-box}'
    + '.pai-pills,.pai-swatches{display:flex;flex-wrap:wrap;gap:6px}'
    + '.pai-pill{border:1px solid #C9C1B4;background:#fff;color:#333;padding:6px 12px;border-radius:999px;font-size:.78rem;font-weight:700;cursor:pointer}'
    + '.pai-pill.active{background:#1B4D3E;color:#fff;border-color:#1B4D3E}'
    + '.pai-swatch{display:inline-flex;align-items:center;gap:6px;border:1.5px solid #D8D2C6;background:#fff;border-radius:999px;padding:5px 10px 5px 6px;font-size:.76rem;font-weight:600;cursor:pointer}'
    + '.pai-swatch i{width:18px;height:18px;border-radius:50%;border:1px solid rgba(0,0,0,.15);display:inline-block}'
    + '.pai-swatch.active{border-color:#1B4D3E;box-shadow:0 0 0 2px rgba(27,77,62,.2)}'
    + '.pai-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}'
    + '.pai-btn{background:#1B4D3E;color:#fff;border:none;padding:9px 14px;border-radius:8px;font-weight:700;cursor:pointer;font-size:.85rem}'
    + '.pai-btn.outline{background:#fff;color:#1B4D3E;border:1.5px solid #1B4D3E}'
    + '.pai-btn[disabled]{opacity:.6;cursor:wait}'
    + '.pai-status{font-size:.8rem;color:#1B4D3E;margin-top:8px;font-weight:600;min-height:1em}'
    + '.pai-status.err{color:#9b2c2c}'
    + '.pai-badge{display:inline-block;font-size:.72rem;font-weight:700;padding:3px 9px;border-radius:999px;background:#FBF3DC;color:#7A5B12;border:1px solid #E6D29A;margin-left:6px}'
    + '.pai-badge.ai{background:#e8f0ec;color:#1B4D3E;border-color:#B9D3C6}'
    + '.pai-preview{display:flex;flex-direction:column;align-items:center;gap:8px;width:100%}'
    + '.pai-preview canvas{width:100%;max-width:520px;height:auto;border-radius:10px;box-shadow:0 8px 26px rgba(11,37,20,.28);display:block}'
    + '.pai-preview.story canvas{max-width:340px}'
    + '.pai-note{font-size:.78rem;color:#5C645E;text-align:center;margin:0}'
    + '.pai-social{width:100%;margin-top:8px}'
    + '@media (max-width:480px){.pai-styles,.pai-toggle{grid-template-columns:1fr}}';

  function injectCss() {
    if (document.getElementById('pai-css')) return;
    var s = document.createElement('style');
    s.id = 'pai-css';
    s.textContent = CSS;
    document.head.appendChild(s);
    if (!document.getElementById('pai-fonts')) {
      var l = document.createElement('link');
      l.id = 'pai-fonts';
      l.rel = 'stylesheet';
      l.href = 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;500;600;700&family=Playfair+Display:wght@400;500;600&display=swap';
      document.head.appendChild(l);
    }
  }

  var uidSeq = 0;

  /**
   * mount({ controls, preview, getData, onModeChange, share:{kind,id,supabaseUrl,key}, showPreviewInControls })
   * controls: element that receives the mode toggle + AI controls
   * preview: element that receives the AI canvas preview (shown only in AI mode)
   */
  function mount(opts) {
    injectCss();
    var uid = 'pai' + (++uidSeq);
    var controls = typeof opts.controls === 'string' ? document.querySelector(opts.controls) : opts.controls;
    var previewHost = typeof opts.preview === 'string' ? document.querySelector(opts.preview) : opts.preview;
    var getData = opts.getData || function () { return {}; };
    var st = { mode: 'templates', style: 'illustrated', format: 'flyer', bgHex: '#D8DAC8', spot: null, spotUrl: '', bg: null, bgUrl: '', generated: false, busy: false, seed: 7, artMode: 'builtin' };

    var root = document.createElement('div');
    root.className = 'pai-root';
    root.id = uid;
    root.innerHTML = ''
      + '<div class="pai-toggle" role="group" aria-label="Graphic design source">'
      + '<button type="button" class="pai-mode active" data-mode="templates" aria-pressed="true"><strong>🎨 13 Seasonal Templates</strong><span>Built-in seasonal &amp; holiday designs</span></button>'
      + '<button type="button" class="pai-mode" data-mode="ai" aria-pressed="false"><strong>✨ AI Custom Graphic</strong><span>Illustrated Flyer or Scenic Photo made with AI</span></button>'
      + '</div>'
      + '<div class="pai-box" hidden>'
      + '<label class="pai-label">AI Style</label>'
      + '<div class="pai-styles" role="group" aria-label="AI style">'
      + '<button type="button" class="pai-style active" data-style="illustrated" aria-pressed="true"><strong>Illustrated Flyer</strong><span>Boutique pastel invitation with your arched producer name and a centered illustration.</span></button>'
      + '<button type="button" class="pai-style" data-style="photo" aria-pressed="false"><strong>Scenic Photo</strong><span>Full-bleed Montana photo background with your special in Farm Fresh green and gold.</span></button>'
      + '</div>'
      + '<label class="pai-label" for="' + uid + '-prompt">Artwork / Theme Prompt <span class="pai-opt">(optional — suggested from your headline &amp; products)</span></label>'
      + '<input type="text" id="' + uid + '-prompt" maxlength="160" autocomplete="off">'
      + '<label class="pai-label">Format</label>'
      + '<div class="pai-pills" role="group" aria-label="Graphic format">'
      + '<button type="button" class="pai-pill active" data-format="flyer">Flyer (4:5 Feed)</button>'
      + '<button type="button" class="pai-pill" data-format="square">Square (1:1 Feed)</button>'
      + '<button type="button" class="pai-pill" data-format="story">Story (9:16)</button>'
      + '</div>'
      + '<div class="pai-palette"><label class="pai-label">Background Palette <span class="pai-opt">(Illustrated Flyer)</span></label>'
      + '<div class="pai-swatches" role="group" aria-label="Background palette">'
      + PALETTES.map(function (p, i) { return '<button type="button" class="pai-swatch' + (i === 0 ? ' active' : '') + '" data-bg="' + p[0] + '" aria-pressed="' + (i === 0) + '"><i style="background:' + p[0] + '"></i>' + p[1] + '</button>'; }).join('')
      + '</div></div>'
      + '<div class="pai-actions">'
      + '<button type="button" class="pai-btn pai-generate">✨ Generate AI Artwork</button>'
      + '<button type="button" class="pai-btn outline pai-regen" hidden>↻ Regenerate Artwork</button>'
      + '</div>'
      + '<div class="pai-status" role="status" aria-live="polite"></div>'
      + '</div>';
    controls.appendChild(root);

    var pv = document.createElement('div');
    pv.className = 'pai-preview';
    pv.hidden = true;
    pv.innerHTML = '<canvas width="1080" height="1350" aria-label="AI producer graphic preview"></canvas>'
      + '<p class="pai-note">Edit your headline, dates, discount, products, fulfillment, or pickup locations and the graphic updates instantly — no need to generate again. <span class="pai-badge">Built-in Artwork</span></p>'
      + '<div class="pai-actions" style="justify-content:center">'
      + '<button type="button" class="pai-btn pai-download">⬇ Download PNG</button>'
      + '<button type="button" class="pai-btn outline pai-regen2">↻ Regenerate Artwork</button>'
      + '<button type="button" class="pai-btn outline pai-share">📣 Share to Social Media</button>'
      + '</div>'
      + '<div class="pai-social" hidden></div>';
    previewHost.appendChild(pv);
    var canvas = pv.querySelector('canvas');

    var q = function (sel) { return root.querySelector(sel); };
    var promptEl = root.querySelector('#' + uid + '-prompt');
    var statusEl = q('.pai-status');

    function setStatus(t, err) { statusEl.textContent = t || ''; statusEl.className = 'pai-status' + (err ? ' err' : ''); }
    function refreshSuggestion() {
      try { promptEl.placeholder = 'e.g. ' + suggestPrompt(getData() || {}); } catch (e) {}
    }
    function render() {
      if (st.mode !== 'ai') return;
      var d = {};
      try { d = getData() || {}; } catch (e) {}
      paint(canvas, st, d);
      pv.classList.toggle('story', st.format === 'story');
      var badge = pv.querySelector('.pai-badge');
      badge.textContent = st.artMode === 'ai' ? 'Live AI Artwork' : 'Built-in Artwork';
      badge.classList.toggle('ai', st.artMode === 'ai');
      refreshSuggestion();
    }
    function setMode(mode) {
      st.mode = mode === 'ai' ? 'ai' : 'templates';
      root.querySelectorAll('.pai-mode').forEach(function (b) {
        var on = b.getAttribute('data-mode') === st.mode;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      q('.pai-box').hidden = st.mode !== 'ai';
      pv.hidden = st.mode !== 'ai';
      if (opts.onModeChange) opts.onModeChange(st.mode);
      if (st.mode === 'ai') {
        refreshSuggestion();
        ensureFonts().then(render);
        render();
      }
    }
    root.querySelectorAll('.pai-mode').forEach(function (b) {
      b.addEventListener('click', function () { setMode(b.getAttribute('data-mode')); });
    });
    root.querySelectorAll('.pai-style').forEach(function (b) {
      b.addEventListener('click', function () {
        st.style = b.getAttribute('data-style');
        root.querySelectorAll('.pai-style').forEach(function (x) {
          var on = x === b; x.classList.toggle('active', on); x.setAttribute('aria-pressed', String(on));
        });
        q('.pai-palette').style.display = st.style === 'illustrated' ? '' : 'none';
        // Switching style shows that style's artwork if it was generated; otherwise built-in art.
        ensureFonts().then(render);
      });
    });
    root.querySelectorAll('.pai-pill').forEach(function (b) {
      b.addEventListener('click', function () {
        st.format = b.getAttribute('data-format');
        root.querySelectorAll('.pai-pill').forEach(function (x) { x.classList.toggle('active', x === b); });
        render();
      });
    });
    root.querySelectorAll('.pai-swatch').forEach(function (b) {
      b.addEventListener('click', function () {
        st.bgHex = b.getAttribute('data-bg');
        root.querySelectorAll('.pai-swatch').forEach(function (x) {
          var on = x === b; x.classList.toggle('active', on); x.setAttribute('aria-pressed', String(on));
        });
        if (st.spotUrl) {
          loadImage(st.spotUrl).then(function (img) { st.spot = prepareSpot(img, st.bgHex); render(); }).catch(render);
        } else render();
      });
    });

    async function generate() {
      if (st.busy) return;
      st.busy = true;
      var d = {};
      try { d = getData() || {}; } catch (e) {}
      var btns = [q('.pai-generate'), q('.pai-regen'), pv.querySelector('.pai-regen2')];
      btns.forEach(function (b) { b.disabled = true; });
      var gen = q('.pai-generate');
      var old = gen.textContent;
      gen.textContent = '✨ Creating artwork…';
      setStatus('Creating your AI artwork… this can take up to 30 seconds.');
      st.seed = (Date.now() % 100000) + 1;
      var prompt = clean(promptEl.value) || suggestPrompt(d);
      var result = null;
      try {
        var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 35000) : null;
        var res = await fetch('/.netlify/functions/generate-event-graphic', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            eventTitle: clean(d.headline) || 'Producer Special',
            themeStyle: prompt,
            highlights: productNames(d.products).slice(0, 6).join(', '),
            format: st.format,
            locationId: '',
            locationName: clean(d.producerName),
            layoutStyle: st.style === 'illustrated' ? 'illustrated' : 'photo',
            bgHex: st.bgHex
          }),
          signal: ctrl ? ctrl.signal : undefined
        });
        if (timer) clearTimeout(timer);
        result = await res.json().catch(function () { return null; });
      } catch (e) { result = null; }
      var aiOk = false;
      if (result && result.mode === 'ai' && typeof result.dataUrl === 'string' && result.dataUrl.indexOf('data:image/') === 0) {
        try {
          var img = await loadImage(result.dataUrl);
          if (st.style === 'illustrated') { st.spotUrl = result.dataUrl; st.spot = prepareSpot(img, st.bgHex); }
          else { st.bg = img; st.bgUrl = result.dataUrl; }
          aiOk = true;
        } catch (e) { aiOk = false; }
      }
      if (!aiOk) {
        if (st.style === 'illustrated') { st.spot = null; st.spotUrl = ''; }
        else { st.bg = null; st.bgUrl = ''; }
      }
      st.artMode = aiOk ? 'ai' : 'builtin';
      st.generated = true;
      await ensureFonts();
      render();
      q('.pai-regen').hidden = false;
      setStatus(aiOk
        ? (st.style === 'illustrated' ? 'Your AI illustrated flyer is ready.' : 'Your AI scenic photo graphic is ready.')
        : ((result && result.message) ? result.message : 'Live AI artwork was not available this time. Showing built-in Montana artwork — tap Regenerate Artwork to try again.'));
      gen.textContent = old;
      btns.forEach(function (b) { b.disabled = false; });
      st.busy = false;
      try { pv.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
      return { aiOk: aiOk, result: result };
    }
    q('.pai-generate').addEventListener('click', generate);
    q('.pai-regen').addEventListener('click', generate);
    pv.querySelector('.pai-regen2').addEventListener('click', generate);

    function fileName() {
      var d = {};
      try { d = getData() || {}; } catch (e) {}
      return slug(d.producerName) + '-' + slug(d.headline || 'special') + (st.style === 'illustrated' ? '-ai-illustrated' : '-ai-scenic') + (st.format === 'story' ? '-story' : (st.format === 'square' ? '-square' : '-4x5')) + '.png';
    }
    function canvasBlob() {
      render();
      return new Promise(function (resolve, reject) {
        try { canvas.toBlob(function (b) { b ? resolve(b) : reject(new Error('Could not export image')); }, 'image/png'); }
        catch (e) { reject(e); }
      });
    }
    function downloadBlob(blob, name) {
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    }
    async function downloadPng() {
      try {
        var blob = await canvasBlob();
        var name = fileName();
        downloadBlob(blob, name);
        setStatus('Downloaded ' + name);
        return true;
      } catch (e) { setStatus('Could not export the image: ' + e.message, true); return false; }
    }
    pv.querySelector('.pai-download').addEventListener('click', downloadPng);

    function caption() {
      var d = {};
      try { d = getData() || {}; } catch (e) {}
      if (window.FFMMarketing && FFMMarketing.buildSocialCaption) {
        try { return FFMMarketing.buildSocialCaption(d); } catch (e) {}
      }
      return clean(d.producerName) + ' — ' + clean(d.headline) + '\nhttps://farmfreshmt.com/market.html\n\nPowered by Farm Fresh Montana · www.farmfreshmt.com';
    }
    pv.querySelector('.pai-share').addEventListener('click', async function () {
      var wrap = pv.querySelector('.pai-social');
      if (!wrap.hidden) { wrap.hidden = true; return; }
      wrap.hidden = false;
      if (!window.FFMSocial) { wrap.innerHTML = '<p>Sharing tools could not load. Use Download PNG instead.</p>'; return; }
      var sh = opts.share || {};
      var id = typeof sh.id === 'function' ? sh.id() : sh.id;
      var url = (id && FFMSocial.publicUrl) ? FFMSocial.publicUrl('producer', id) : 'https://farmfreshmt.com/market.html';
      var d = {};
      try { d = getData() || {}; } catch (e) {}
      await FFMSocial.renderSharePanel(wrap, {
        kind: 'producer', id: id || '', supabaseUrl: sh.supabaseUrl, key: sh.key,
        name: clean(d.producerName) || 'Farm Fresh Montana Producer',
        title: 'Share AI Producer Graphic',
        url: url,
        caption: caption(),
        getFile: async function () {
          var blob = await canvasBlob();
          return new File([blob], fileName(), { type: 'image/png' });
        }
      });
    });

    // Live updates when the page's promotion fields change.
    var liveTimer = null;
    function schedule() {
      if (st.mode !== 'ai') return;
      clearTimeout(liveTimer);
      liveTimer = setTimeout(render, 60);
    }
    document.addEventListener('input', schedule, true);
    document.addEventListener('change', schedule, true);
    document.addEventListener('click', function (e) {
      if (e.target && root.contains(e.target)) return;
      schedule();
    }, true);

    return {
      state: st,
      isAI: function () { return st.mode === 'ai'; },
      setMode: setMode,
      render: render,
      generate: generate,
      downloadPng: downloadPng,
      canvas: canvas,
      preview: pv,
      refresh: schedule
    };
  }

  /**
   * Standalone panel for a saved promotion (marketing.html Preview & Share modal).
   * Renders its own controls + preview inside container.
   */
  function mountStandalone(container, opts) {
    injectCss();
    var host = typeof container === 'string' ? document.querySelector(container) : container;
    var ctl = document.createElement('div');
    var prev = document.createElement('div');
    host.appendChild(ctl);
    host.appendChild(prev);
    var api = mount(Object.assign({}, opts, { controls: ctl, preview: prev }));
    // Hide the templates/AI toggle: this panel is AI-only.
    ctl.querySelector('.pai-toggle').style.display = 'none';
    api.setMode('ai');
    return api;
  }

  window.FFMProducerAI = { mount: mount, mountStandalone: mountStandalone, paint: paint, suggestPrompt: suggestPrompt, prepareSpot: prepareSpot };
})();
