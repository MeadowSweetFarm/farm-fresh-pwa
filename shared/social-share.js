/*!
 * Farm Fresh Montana — Social Media Links & one-tap "Post to Social Media" (ffm-v122)
 * Shared by producer.html, location-admin.html, location-promotions.html, marketing.html,
 * and the public producer-public.html / location.html pages.
 *
 * - Normalizes handles / partial URLs into safe https:// links (blocks javascript:, data:, etc.)
 * - Builds ready-to-post captions with the Farm Fresh Montana public link
 * - One-tap Native Share, Facebook, Instagram, X, and Copy Post actions
 * - Saves Facebook / Instagram / TikTok / X links to Supabase (facebook_url, instagram_url,
 *   tiktok_url, x_url) and gracefully falls back to this device's localStorage until
 *   sql/SUPABASE_SOCIAL_LINKS_2026-12-24.sql has been run. Website reuses the existing
 *   "website" column on vendors / locations.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.FFMSocial = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null), function () {
  'use strict';

  var SITE = 'https://farmfreshmt.com';
  var FOOTER = 'Powered by Farm Fresh Montana \u00b7 www.farmfreshmt.com';

  var NETWORKS = [
    { key: 'facebook', column: 'facebook_url', label: 'Facebook Page URL', short: 'Facebook', placeholder: 'facebook.com/yourfarm or @yourfarm', base: 'https://www.facebook.com/', db: true },
    { key: 'instagram', column: 'instagram_url', label: 'Instagram Handle or URL', short: 'Instagram', placeholder: '@yourfarm or instagram.com/yourfarm', base: 'https://www.instagram.com/', db: true },
    { key: 'tiktok', column: 'tiktok_url', label: 'TikTok Handle or URL', short: 'TikTok', placeholder: '@yourfarm or tiktok.com/@yourfarm', base: 'https://www.tiktok.com/@', db: true },
    { key: 'x', column: 'x_url', label: 'X (Twitter) Handle or URL', short: 'X', placeholder: '@yourfarm or x.com/yourfarm', base: 'https://x.com/', db: true },
    { key: 'website', column: 'website', label: 'Website', short: 'Website', placeholder: 'www.yourfarm.com', base: 'https://', db: false }
  ];
  var SOCIAL_COLUMNS = ['facebook_url', 'instagram_url', 'tiktok_url', 'x_url'];

  function network(key) {
    for (var i = 0; i < NETWORKS.length; i++) if (NETWORKS[i].key === key) return NETWORKS[i];
    return null;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var DANGEROUS = /^\s*(javascript|data|vbscript|file|blob|about)\s*:/i;

  /**
   * Normalize a handle or partial URL for a network into a safe https URL.
   * Returns '' for blank input, null for unsafe / invalid input.
   */
  function normalizeUrl(key, input) {
    var n = network(key) || network('website');
    var s = String(input == null ? '' : input).trim();
    if (!s) return '';
    if (DANGEROUS.test(s) || /[\s<>"']/.test(s)) {
      // Allow spaces only if it is clearly not a scheme trick
      if (DANGEROUS.test(s) || /[<>"']/.test(s)) return null;
      if (/\s/.test(s)) return null;
    }
    if (/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^https?:/i.test(s)) return null; // other schemes
    s = s.replace(/^https?:\/\//i, '').replace(/^\/+/, '');
    if (/^https?:/i.test(s)) return null;
    var isHandle = s.charAt(0) === '@' || s.indexOf('.') === -1 && s.indexOf('/') === -1;
    if (isHandle) {
      var h = s.replace(/^@+/, '').replace(/^\/+|\/+$/g, '');
      if (!/^[A-Za-z0-9._-]{1,80}$/.test(h)) return null;
      if (n.key === 'website') return null; // a bare word is not a website
      return n.base + h;
    }
    s = s.replace(/^@/, '');
    // Domain must look like a domain
    var host = s.split(/[\/?#]/)[0];
    if (!/^[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(host)) return null;
    if (n.key === 'tiktok') {
      // tiktok.com/yourfarm -> tiktok.com/@yourfarm
      s = s.replace(/^(www\.|m\.)?tiktok\.com\/(?!@)/i, 'tiktok.com/@');
    }
    if (n.key === 'x') s = s.replace(/^(www\.|mobile\.)?twitter\.com/i, 'x.com');
    return 'https://' + s;
  }

  function isSafeHttpUrl(u) {
    return /^https?:\/\/[^\s<>"']+$/i.test(String(u || ''));
  }

  /** Pull a friendly handle (@name) out of a saved profile URL, if possible. */
  function handleFromUrl(u) {
    try {
      var m = String(u || '').match(/^https?:\/\/[^\/]+\/(?:@)?([A-Za-z0-9._-]+)\/?$/);
      return m ? '@' + m[1] : '';
    } catch (e) { return ''; }
  }

  function publicUrl(kind, id) {
    var page = kind === 'location' ? 'location.html' : 'producer-public.html';
    return SITE + '/' + page + (id != null && id !== '' ? '?id=' + encodeURIComponent(id) : '');
  }

  function fmtDay(d) {
    if (!d) return '';
    var dt = new Date(String(d).length === 10 ? d + 'T12:00:00' : d);
    if (isNaN(dt)) return String(d);
    return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  /**
   * Build a ready-to-post caption.
   * opts: { kind:'producer'|'location', name, url, id, hours:[strings], promo:{headline,message,producerName,dates,discount}, links }
   */
  function buildCaption(opts) {
    opts = opts || {};
    var kind = opts.kind === 'location' ? 'location' : 'producer';
    var name = String(opts.name || (kind === 'location' ? 'Our market' : 'Our farm')).trim();
    var url = opts.url || publicUrl(kind, opts.id);
    var lines = [];
    var p = opts.promo;
    if (p && (p.headline || p.message)) {
      lines.push('\ud83c\udf3f ' + (p.headline || 'Market Special') + (p.producerName && kind === 'location' ? ' from ' + p.producerName : ''));
      if (p.discount) lines.push(p.discount);
      if (p.message) lines.push(String(p.message).trim());
      if (p.dates) lines.push('\ud83d\udcc5 ' + p.dates);
      lines.push('');
      lines.push(kind === 'location' ? 'Find it at ' + name + ' on Farm Fresh Montana:' : 'Order from ' + name + ' on Farm Fresh Montana:');
    } else if (kind === 'location') {
      lines.push('\ud83c\udf3f Shop local at ' + name + '!');
      lines.push('Fresh Montana-grown and locally made products from our producers, all in one place.');
      if (opts.hours && opts.hours.length) {
        lines.push('');
        lines.push('\ud83d\udd52 Hours:');
        opts.hours.forEach(function (h) { lines.push(h); });
      }
      lines.push('');
      lines.push('See what\u2019s available:');
    } else {
      lines.push('\ud83c\udf3f Shop fresh from ' + name + '!');
      lines.push('Locally grown and made in Montana \u2014 see our products and order online:');
    }
    lines.push(url);
    lines.push('');
    lines.push('#FarmFreshMontana #ShopLocal #MontanaMade #SupportLocal');
    lines.push(FOOTER);
    return lines.join('\n');
  }

  /** Hours rows for a location record with monday_open/monday_close ... columns. */
  function hoursFromLocation(loc) {
    if (!loc) return [];
    var days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
    var out = [];
    days.forEach(function (d) {
      var o = loc[d + '_open'], c = loc[d + '_close'];
      if (o && c) out.push(d.charAt(0).toUpperCase() + d.slice(1, 3) + ': ' + o + ' \u2013 ' + c);
    });
    return out;
  }

  /** Caption without the trailing URL (for share targets that attach the URL separately). */
  function captionWithoutUrl(caption, url) {
    if (!url) return caption;
    return String(caption).split('\n').filter(function (l) { return l.trim() !== url; }).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  function firstUrlIn(text) {
    var m = String(text || '').match(/https?:\/\/[^\s]+/);
    return m ? m[0] : '';
  }

  function facebookShareUrl(url, caption) {
    return 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(url || SITE) + (caption ? '&quote=' + encodeURIComponent(caption) : '');
  }
  function xIntentUrl(caption, url) {
    var text = captionWithoutUrl(caption || '', url);
    // Keep tweets reasonable; X counts URLs as 23 chars.
    if (text.length > 240) text = text.slice(0, 237).trim() + '\u2026';
    return 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(text) + (url ? '&url=' + encodeURIComponent(url) : '');
  }
  function instagramOpenUrl(links) {
    return (links && isSafeHttpUrl(links.instagram_url) && links.instagram_url) || 'https://www.instagram.com/';
  }

  /* ---------------------------------------------------------------- *
   * Persistence with graceful pre-migration fallback
   * ---------------------------------------------------------------- */
  function lsKey(kind, id) { return 'ffm_social_links_' + (kind === 'location' ? 'location' : 'producer') + '_' + id; }
  function table(kind) { return kind === 'location' ? 'locations' : 'vendors'; }

  function readLocal(kind, id, storage) {
    try {
      storage = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
      return storage ? JSON.parse(storage.getItem(lsKey(kind, id)) || '{}') || {} : {};
    } catch (e) { return {}; }
  }
  function writeLocal(kind, id, links, storage) {
    try {
      storage = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
      if (storage) storage.setItem(lsKey(kind, id), JSON.stringify(links || {}));
    } catch (e) {}
  }

  function isMissingColumnError(status, bodyText) {
    var t = String(bodyText || '');
    return (status === 400 || status === 404) && (/42703/.test(t) || /PGRST204/.test(t) || /column .* does not exist/i.test(t) || /could not find the '.*' column/i.test(t));
  }

  function defaultRequest(cfg) {
    return async function (path, opts) {
      opts = opts || {};
      var headers = Object.assign({ 'Content-Type': 'application/json', 'Prefer': 'return=representation' }, cfg.headers || {});
      if (cfg.key) { headers.apikey = cfg.key; if (!headers.Authorization) headers.Authorization = 'Bearer ' + cfg.key; }
      var r = await (cfg.fetchImpl || fetch)(cfg.supabaseUrl + '/rest/v1/' + path, {
        method: opts.method || 'GET', headers: headers, body: opts.body ? JSON.stringify(opts.body) : undefined
      });
      var text = await r.text();
      var json = null; try { json = text ? JSON.parse(text) : null; } catch (e) {}
      return { ok: r.ok, status: r.status, json: json, text: text };
    };
  }

  /**
   * Load links. cfg: { kind, id, supabaseUrl, key, headers, fetchImpl, request, storage }
   * Returns { links:{facebook_url,...website}, source:'db'|'local'|'mixed', dbReady:boolean }
   */
  async function loadLinks(cfg) {
    var req = cfg.request || defaultRequest(cfg);
    var local = readLocal(cfg.kind, cfg.id, cfg.storage);
    var links = { facebook_url: '', instagram_url: '', tiktok_url: '', x_url: '', website: '' };
    var dbReady = false, gotRow = false;
    try {
      var res = await req(table(cfg.kind) + '?id=eq.' + encodeURIComponent(cfg.id) + '&select=id,website,' + SOCIAL_COLUMNS.join(','));
      if (res.ok && Array.isArray(res.json)) {
        dbReady = true;
        var row = res.json[0] || {};
        gotRow = !!res.json[0];
        ['website'].concat(SOCIAL_COLUMNS).forEach(function (c) { links[c] = row[c] || ''; });
      } else if (isMissingColumnError(res.status, res.text)) {
        var res2 = await req(table(cfg.kind) + '?id=eq.' + encodeURIComponent(cfg.id) + '&select=id,website');
        if (res2.ok && Array.isArray(res2.json) && res2.json[0]) { links.website = res2.json[0].website || ''; gotRow = true; }
      }
    } catch (e) {}
    var usedLocal = false;
    SOCIAL_COLUMNS.forEach(function (c) {
      if (!links[c] && local[c]) { links[c] = local[c]; usedLocal = true; }
    });
    if (!links.website && local.website) { links.website = local.website; usedLocal = true; }
    return { links: links, dbReady: dbReady, source: dbReady && !usedLocal ? 'db' : (dbReady ? 'mixed' : 'local'), found: gotRow };
  }

  /**
   * Save links. input uses keys facebook/instagram/tiktok/x/website OR column names.
   * Normalizes every value; rejects unsafe ones.
   * Returns { ok, links, invalid:[keys], dbReady, savedToDb, savedLocally, websiteSavedToDb, note }
   */
  async function saveLinks(cfg, input) {
    input = input || {};
    var clean = {}, invalid = [];
    NETWORKS.forEach(function (n) {
      var raw = input[n.key] !== undefined ? input[n.key] : input[n.column];
      if (raw === undefined) return;
      var v = normalizeUrl(n.key, raw);
      if (v === null) invalid.push(n.key); else clean[n.column] = v;
    });
    if (invalid.length) return { ok: false, invalid: invalid, links: clean };

    var req = cfg.request || defaultRequest(cfg);
    var path = table(cfg.kind) + '?id=eq.' + encodeURIComponent(cfg.id);
    var social = {};
    SOCIAL_COLUMNS.forEach(function (c) { if (clean[c] !== undefined) social[c] = clean[c] || null; });
    var hasWebsite = clean.website !== undefined;
    var savedToDb = false, dbReady = false, websiteSavedToDb = false, error = '';

    var body = Object.assign({}, social);
    if (hasWebsite) body.website = clean.website || null;
    try {
      var res = await req(path, { method: 'PATCH', body: body });
      if (res.ok) {
        // PostgREST returns [] when RLS filtered every row: treat as not saved
        if (Array.isArray(res.json) && res.json.length === 0) { error = 'no rows updated'; }
        else { savedToDb = true; dbReady = true; websiteSavedToDb = hasWebsite; }
      } else if (isMissingColumnError(res.status, res.text)) {
        dbReady = false;
        if (hasWebsite) {
          var res2 = await req(path, { method: 'PATCH', body: { website: clean.website || null } });
          websiteSavedToDb = !!(res2.ok && !(Array.isArray(res2.json) && res2.json.length === 0));
        }
      } else {
        error = 'HTTP ' + res.status;
        // Still try website alone if social columns were the problem? no — keep local copy.
      }
    } catch (e) { error = e && e.message || 'network'; }

    var local = readLocal(cfg.kind, cfg.id, cfg.storage);
    Object.keys(clean).forEach(function (c) { local[c] = clean[c]; });
    if (savedToDb) {
      // DB is the source of truth now; keep a local mirror for offline display only
      writeLocal(cfg.kind, cfg.id, local, cfg.storage);
    } else {
      writeLocal(cfg.kind, cfg.id, local, cfg.storage);
    }
    var note = savedToDb ? 'Social media links saved.'
      : (dbReady || !error ? 'Saved on this device for now. They\u2019ll sync to your account once the social links database update is applied.'
        : 'Saved on this device for now (' + error + '). They\u2019ll sync to your account next time saving succeeds.');
    if (!savedToDb && hasWebsite && websiteSavedToDb) note = 'Website saved. Social links saved on this device for now \u2014 they\u2019ll sync to your account once the social links database update is applied.';
    return { ok: true, links: clean, invalid: [], dbReady: dbReady, savedToDb: savedToDb, savedLocally: !savedToDb, websiteSavedToDb: websiteSavedToDb, note: note };
  }

  /* ---------------------------------------------------------------- *
   * UI
   * ---------------------------------------------------------------- */
  var styled = false;
  function injectStyles(doc) {
    doc = doc || document;
    if (styled && doc.getElementById('ffm-social-style')) return;
    var css = [
      '.ffm-social-card{background:#fff;border-radius:12px;padding:18px;margin:14px 0;box-shadow:0 1px 4px rgba(0,0,0,.07);border:1px solid #EAE4D9}',
      '.ffm-social-card h3,.ffm-social-title{color:#1B4D3E;font-size:1.1rem;margin:0 0 6px;font-weight:700}',
      '.ffm-social-sub{color:#5b5b5b;font-size:.86rem;margin:0 0 12px;line-height:1.45}',
      '.ffm-social-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px 14px}',
      '@media (max-width:640px){.ffm-social-grid{grid-template-columns:1fr}}',
      '.ffm-social-field label{display:block;font-weight:600;font-size:.85rem;margin-bottom:4px;color:#2c2c2c}',
      '.ffm-social-field input{width:100%;padding:9px 10px;border:1px solid #d6d1c7;border-radius:8px;font-size:.9rem;background:#fff;margin:0;box-sizing:border-box}',
      '.ffm-social-field input.ffm-invalid{border-color:#c0392b;background:#fff5f5}',
      '.ffm-social-preview{font-size:.76rem;color:#1B4D3E;margin-top:3px;word-break:break-all;min-height:1em}',
      '.ffm-social-preview.bad{color:#c0392b}',
      '.ffm-social-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px;align-items:center}',
      '.ffm-social-btn{display:inline-flex;align-items:center;gap:6px;border:none;border-radius:8px;padding:9px 13px;font-weight:600;font-size:.86rem;cursor:pointer;text-decoration:none;line-height:1.2;background:#1B4D3E;color:#fff}',
      '.ffm-social-btn:hover{filter:brightness(.93)}',
      '.ffm-social-btn.fb{background:#1877F2}.ffm-social-btn.ig{background:linear-gradient(45deg,#F58529,#DD2A7B,#8134AF)}.ffm-social-btn.x{background:#111}',
      '.ffm-social-btn.copy{background:#fff;color:#1B4D3E;border:1.5px solid #1B4D3E}',
      '.ffm-social-btn.share{background:#C9A227;color:#1E2421}',
      '.ffm-social-caption{width:100%;min-height:150px;padding:10px;border:1px solid #d6d1c7;border-radius:8px;font:inherit;font-size:.9rem;background:#F7F6F2;box-sizing:border-box;resize:vertical;line-height:1.45}',
      '.ffm-social-note{font-size:.8rem;color:#5b5b5b;margin-top:8px}',
      '.ffm-social-note.warn{color:#856404;background:#fff3cd;border:1px solid #ffeeba;padding:7px 10px;border-radius:6px}',
      '.ffm-social-note.ok{color:#155724}',
      '.ffm-social-pills{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;align-items:center}',
      '.ffm-social-pills .lbl{font-size:.8rem;color:#5b5b5b;font-weight:600}',
      '.ffm-social-pill{display:inline-flex;align-items:center;gap:4px;padding:5px 11px;border-radius:999px;background:#F7F6F2;border:1px solid #d6d1c7;color:#1B4D3E;font-size:.8rem;font-weight:600;text-decoration:none}',
      '.ffm-social-pill:hover{background:#e8f0ec}',
      '.ffm-social-toast{position:fixed;left:50%;bottom:84px;transform:translateX(-50%);background:#1B4D3E;color:#fff;padding:11px 18px;border-radius:10px;font-size:.9rem;font-weight:600;box-shadow:0 4px 16px rgba(0,0,0,.25);z-index:2147483000;max-width:90vw;text-align:center;opacity:0;transition:opacity .2s;pointer-events:none}',
      '.ffm-social-toast.show{opacity:1}',
      '.ffm-social-public{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 0}',
      '.ffm-social-public a{display:inline-flex;align-items:center;gap:5px;padding:6px 12px;border-radius:20px;background:#e8f5e9;color:#1B4D3E;font-size:.85rem;font-weight:500;text-decoration:none}'
    ].join('\n');
    var st = doc.createElement('style'); st.id = 'ffm-social-style'; st.textContent = css;
    (doc.head || doc.documentElement).appendChild(st);
    styled = true;
  }

  function toast(msg, doc) {
    doc = doc || document;
    var t = doc.getElementById('ffm-social-toast');
    if (!t) { t = doc.createElement('div'); t.id = 'ffm-social-toast'; t.className = 'ffm-social-toast'; t.setAttribute('role', 'status'); doc.body.appendChild(t); }
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._timer);
    t._timer = setTimeout(function () { t.classList.remove('show'); }, 3200);
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); return true; }
    } catch (e) {}
    try {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }

  function openWin(url) {
    if (!isSafeHttpUrl(url)) return null;
    try { return window.open(url, '_blank', 'noopener'); } catch (e) { return null; }
  }

  var ICON = { facebook: 'f', instagram: '\ud83d\udcf7', tiktok: '\u266a', x: '\ud835\udd4f', website: '\ud83c\udf10' };

  function pillsHtml(links, label) {
    links = links || {};
    var out = [];
    NETWORKS.forEach(function (n) {
      var u = links[n.column];
      if (u && !/^https?:/i.test(u) && n.key === 'website') u = normalizeUrl('website', u);
      if (u && isSafeHttpUrl(u)) out.push('<a class="ffm-social-pill" target="_blank" rel="noopener noreferrer" href="' + esc(u) + '">' + esc(n.short) + '</a>');
    });
    if (!out.length) return '';
    return '<div class="ffm-social-pills"><span class="lbl">' + esc(label || 'Open My Pages:') + '</span>' + out.join('') + '</div>';
  }

  /** Render the Social Media Links form into container. opts: cfg + { title, onSaved(links) } */
  async function renderLinksForm(container, opts) {
    if (typeof container === 'string') container = document.getElementById(container);
    if (!container) return null;
    injectStyles();
    var uid = 'ffms' + Math.random().toString(36).slice(2, 7);
    container.innerHTML = '<div class="ffm-social-card"><div class="ffm-social-title">' + esc(opts.title || (opts.kind === 'location' ? 'Location Social Media Links' : 'Social Media Links')) + '</div>'
      + '<p class="ffm-social-sub">Add your pages once. Handles like <b>@yourfarm</b> are fine \u2014 we turn them into full links. They power the \u201cOpen My Pages\u201d shortcuts when you post, and show on your public Farm Fresh Montana page.</p>'
      + '<div class="ffm-social-grid">' + NETWORKS.map(function (n) {
        return '<div class="ffm-social-field"><label for="' + uid + '-' + n.key + '">' + esc(n.label) + '</label>'
          + '<input id="' + uid + '-' + n.key + '" type="text" inputmode="url" autocomplete="off" placeholder="' + esc(n.placeholder) + '">'
          + '<div class="ffm-social-preview" id="' + uid + '-p-' + n.key + '"></div></div>';
      }).join('') + '</div>'
      + '<div class="ffm-social-actions"><button type="button" class="ffm-social-btn" id="' + uid + '-save">Save Social Links</button></div>'
      + '<div class="ffm-social-note" id="' + uid + '-note"></div></div>';

    var loaded = await loadLinks(opts);
    NETWORKS.forEach(function (n) {
      var inp = document.getElementById(uid + '-' + n.key);
      inp.value = loaded.links[n.column] || '';
      var prev = document.getElementById(uid + '-p-' + n.key);
      function upd() {
        var v = normalizeUrl(n.key, inp.value);
        inp.classList.toggle('ffm-invalid', v === null);
        prev.classList.toggle('bad', v === null);
        prev.textContent = v === null ? 'Please enter a valid ' + n.short + ' link or handle.' : (v ? '\u2192 ' + v : '');
      }
      inp.addEventListener('input', upd); upd();
    });
    var note = document.getElementById(uid + '-note');
    if (!loaded.dbReady) {
      note.textContent = 'Note: social links are stored on this device until the social links database update is applied. Nothing else is affected.';
    }
    document.getElementById(uid + '-save').onclick = async function () {
      var input = {};
      NETWORKS.forEach(function (n) { input[n.key] = document.getElementById(uid + '-' + n.key).value; });
      var res = await saveLinks(opts, input);
      if (!res.ok) {
        note.className = 'ffm-social-note warn';
        note.textContent = 'Please fix: ' + res.invalid.map(function (k) { return network(k).short; }).join(', ');
        return;
      }
      NETWORKS.forEach(function (n) { if (res.links[n.column] !== undefined) document.getElementById(uid + '-' + n.key).value = res.links[n.column]; });
      note.className = 'ffm-social-note ' + (res.savedToDb ? 'ok' : 'warn');
      note.textContent = res.note;
      toast(res.savedToDb ? 'Social links saved' : 'Social links saved on this device');
      if (opts.onSaved) opts.onSaved(res);
    };
    return loaded;
  }

  /**
   * Render a "Post to Social Media" panel.
   * opts: cfg (kind,id,...) + { caption, url, title, getFile():Promise<File|null>, links }
   */
  async function renderSharePanel(container, opts) {
    if (typeof container === 'string') container = document.getElementById(container);
    if (!container) return null;
    injectStyles();
    opts = opts || {};
    var uid = 'ffmp' + Math.random().toString(36).slice(2, 7);
    var url = opts.url || publicUrl(opts.kind, opts.id);
    var caption = opts.caption || buildCaption({ kind: opts.kind, name: opts.name, url: url, hours: opts.hours, promo: opts.promo });
    var canNative = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
    container.innerHTML = '<div class="ffm-social-card ffm-social-post"><div class="ffm-social-title">' + esc(opts.title || 'Post to Social Media') + '</div>'
      + '<p class="ffm-social-sub">Edit your ready-to-post caption, then tap a button. Facebook, Instagram and Copy put the caption on your clipboard so you can paste it right into your post.</p>'
      + '<textarea class="ffm-social-caption" id="' + uid + '-cap" aria-label="Social media caption">' + esc(caption) + '</textarea>'
      + '<div class="ffm-social-actions">'
      + (canNative || opts.alwaysShowShare !== false ? '<button type="button" class="ffm-social-btn share" id="' + uid + '-share">\ud83d\udcf1 Share</button>' : '')
      + '<button type="button" class="ffm-social-btn fb" id="' + uid + '-fb">Facebook</button>'
      + '<button type="button" class="ffm-social-btn ig" id="' + uid + '-ig">Instagram</button>'
      + '<button type="button" class="ffm-social-btn x" id="' + uid + '-x">X (Twitter)</button>'
      + '<button type="button" class="ffm-social-btn copy" id="' + uid + '-copy">Copy Post</button>'
      + '</div><div id="' + uid + '-pills"></div>'
      + '<div class="ffm-social-note">Link in post: <a href="' + esc(url) + '" target="_blank" rel="noopener" style="color:#1B4D3E">' + esc(url) + '</a></div></div>';

    var links = opts.links || {};
    if (!opts.links && opts.id != null && (opts.supabaseUrl || opts.request)) {
      try { links = (await loadLinks(opts)).links; } catch (e) { links = {}; }
    }
    var pills = document.getElementById(uid + '-pills');
    function drawPills() { pills.innerHTML = pillsHtml(links); }
    drawPills();

    function cap() { return document.getElementById(uid + '-cap').value; }
    function shareUrl() { return firstUrlIn(cap()) || url; }

    document.getElementById(uid + '-copy').onclick = async function () {
      var ok = await copyText(cap());
      toast(ok ? 'Post copied! Paste it anywhere.' : 'Could not copy automatically \u2014 select the caption and copy it.');
    };
    document.getElementById(uid + '-fb').onclick = async function () {
      await copyText(cap());
      var page = links.facebook_url && isSafeHttpUrl(links.facebook_url) ? links.facebook_url : '';
      toast(page ? 'Caption copied! Paste it into a post on your Facebook Page.' : 'Caption copied! Paste it into your Facebook post.');
      openWin(page || facebookShareUrl(shareUrl(), cap()));
    };
    document.getElementById(uid + '-ig').onclick = async function () {
      await copyText(cap());
      toast('Caption copied! Paste in your Instagram post or story');
      openWin(instagramOpenUrl(links));
    };
    document.getElementById(uid + '-x').onclick = function () {
      openWin(xIntentUrl(cap(), shareUrl()));
    };
    var shareBtn = document.getElementById(uid + '-share');
    if (shareBtn) shareBtn.onclick = async function () {
      var text = cap();
      var u = shareUrl();
      if (typeof navigator.share !== 'function') {
        var ok = await copyText(text);
        toast(ok ? 'Sharing isn\u2019t available in this browser \u2014 post copied instead!' : 'Use Copy Post to copy your caption.');
        return;
      }
      var data = { title: opts.name || 'Farm Fresh Montana', text: captionWithoutUrl(text, u), url: u };
      try {
        if (opts.getFile) {
          var file = await opts.getFile();
          if (file && navigator.canShare && navigator.canShare({ files: [file] })) data.files = [file];
        }
      } catch (e) {}
      try { await navigator.share(data); } catch (e) { if (!e || e.name !== 'AbortError') { await copyText(text); toast('Post copied! Paste it into your social app.'); } }
    };

    return {
      setCaption: function (c) { document.getElementById(uid + '-cap').value = c; },
      getCaption: cap,
      setLinks: function (l) { links = l || {}; drawPills(); },
      refreshLinks: async function () { try { links = (await loadLinks(opts)).links; drawPills(); } catch (e) {} }
    };
  }

  /** Public pages: show saved social links under the contact info. */
  async function renderPublicLinks(container, opts) {
    if (typeof container === 'string') container = document.getElementById(container);
    if (!container || opts.id == null) return;
    var links = {};
    try {
      var req = opts.request || defaultRequest(opts);
      var res = await req(table(opts.kind) + '?id=eq.' + encodeURIComponent(opts.id) + '&select=' + SOCIAL_COLUMNS.join(','));
      if (res.ok && Array.isArray(res.json) && res.json[0]) links = res.json[0];
    } catch (e) {}
    var out = [];
    NETWORKS.forEach(function (n) {
      if (!n.db) return;
      var u = links[n.column];
      if (u && isSafeHttpUrl(u)) out.push('<a target="_blank" rel="noopener noreferrer" href="' + esc(u) + '">' + ICON[n.key] + ' ' + esc(n.short) + (handleFromUrl(u) ? ' ' + esc(handleFromUrl(u)) : '') + '</a>');
    });
    if (!out.length) { container.innerHTML = ''; return; }
    injectStyles();
    container.innerHTML = '<div class="ffm-social-public">' + out.join('') + '</div>';
  }

  return {
    SITE: SITE, FOOTER: FOOTER, NETWORKS: NETWORKS, SOCIAL_COLUMNS: SOCIAL_COLUMNS,
    normalizeUrl: normalizeUrl, isSafeHttpUrl: isSafeHttpUrl, handleFromUrl: handleFromUrl,
    publicUrl: publicUrl, buildCaption: buildCaption, hoursFromLocation: hoursFromLocation,
    captionWithoutUrl: captionWithoutUrl, facebookShareUrl: facebookShareUrl, xIntentUrl: xIntentUrl, instagramOpenUrl: instagramOpenUrl,
    loadLinks: loadLinks, saveLinks: saveLinks, isMissingColumnError: isMissingColumnError, lsKey: lsKey,
    renderLinksForm: renderLinksForm, renderSharePanel: renderSharePanel, renderPublicLinks: renderPublicLinks,
    pillsHtml: pillsHtml, toast: toast, copyText: copyText, fmtDay: fmtDay, esc: esc
  };
});
