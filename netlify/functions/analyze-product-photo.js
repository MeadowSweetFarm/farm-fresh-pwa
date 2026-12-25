// Farm Fresh Montana — AI Product Listing Helper (ffm-v138)
// Used by the Producer Dashboard (+ Add Product / Edit Product on producer.html).
//
// POST JSON: { mode: 'product' | 'barcode', imageDataUrl: 'data:image/jpeg;base64,...', categories?: string[] }
//   mode 'product' -> { ok: true, mode, name, description, category, taxable, price, model }
//   mode 'barcode' -> { ok: true, mode, barcode, model }
//   failure        -> { ok: false, error, upstreamStatus }
//
// Vision provider: xAI chat completions (https://api.x.ai/v1/chat/completions) with XAI_API_KEY.
// Model list: XAI_VISION_MODEL (optional) then grok-4.7, grok-4.3, grok-4.20-0309-non-reasoning.
// The next model is tried only when the previous slug is rejected (400/404/422).
//
// No database access, no private data stored. The photo is sent to xAI only for analysis.

const CORS_HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store'
};

const XAI_CHAT_URL = 'https://api.x.ai/v1/chat/completions';
const DEFAULT_MODELS = ['grok-4.7', 'grok-4.3', 'grok-4.20-0309-non-reasoning'];
const DEFAULT_DAILY_LIMIT = 60;
const UPSTREAM_TIMEOUT_MS = 22000;
const MAX_BODY_CHARS = 2 * 1024 * 1024 + 4096; // ~2 MB payload
const MAX_IMAGE_DATAURL_CHARS = 2 * 1024 * 1024;

const dailyCounts = new Map();

function json(statusCode, payload) {
  return { statusCode, headers: CORS_HEADERS, body: JSON.stringify(payload) };
}

function fail(statusCode, error, upstreamStatus) {
  return json(statusCode, { ok: false, error, upstreamStatus: upstreamStatus || 0 });
}

function clean(value, max) {
  return String(value == null ? '' : value)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function dailyLimit() {
  const n = parseInt(process.env.PRODUCT_AI_DAILY_LIMIT, 10);
  return Number.isFinite(n) && n >= 0 ? n : DEFAULT_DAILY_LIMIT;
}

function utcDay(now) {
  return new Date(now == null ? Date.now() : now).toISOString().slice(0, 10);
}

function clientIp(event) {
  const h = (event && event.headers) || {};
  const raw = h['x-nf-client-connection-ip'] || h['X-Nf-Client-Connection-Ip'] || h['x-forwarded-for'] || h['X-Forwarded-For'] || '';
  return String(raw).split(',')[0].trim().slice(0, 64) || 'unknown';
}

function takeDailySlot(key, now) {
  const limit = dailyLimit();
  const day = utcDay(now);
  if (dailyCounts.size > 5000) {
    for (const [k, v] of dailyCounts) if (v.day !== day) dailyCounts.delete(k);
  }
  const cur = dailyCounts.get(key);
  if (!cur || cur.day !== day) {
    if (limit <= 0) return false;
    dailyCounts.set(key, { day, count: 1 });
    return true;
  }
  if (cur.count >= limit) return false;
  cur.count += 1;
  return true;
}

function modelList() {
  const preferred = clean(process.env.XAI_VISION_MODEL, 80);
  const list = preferred ? [preferred] : [];
  for (const m of DEFAULT_MODELS) if (!list.includes(m)) list.push(m);
  return list;
}

const IMAGE_RE = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

function validateImage(dataUrl) {
  if (typeof dataUrl !== 'string' || !dataUrl) return 'Missing photo.';
  if (dataUrl.length > MAX_IMAGE_DATAURL_CHARS) return 'Photo is too large. Please use a smaller photo.';
  if (!IMAGE_RE.test(dataUrl)) return 'Photo must be a JPEG, PNG, or WebP image.';
  return '';
}

function sanitizeBarcode(value) {
  let s = String(value == null ? '' : value).toUpperCase();
  s = s.replace(/[^A-Z0-9-]/g, '');
  return s.slice(0, 32);
}

function parseJsonLoose(text) {
  let s = String(text || '').trim();
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  try { return JSON.parse(s); } catch (e) {}
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try { return JSON.parse(s.slice(start, end + 1)); } catch (e) {}
  }
  return null;
}

function cleanCategories(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const c of list) {
    const v = clean(c, 60);
    if (v && !out.includes(v)) out.push(v);
    if (out.length >= 60) break;
  }
  return out;
}

function productPrompt(categories) {
  const catLine = categories.length
    ? 'Choose "category" as the single best exact match (copied exactly) from this list: ' + JSON.stringify(categories) + '. Always choose the closest category from this list, even if none is a perfect fit (for example honey, jam, or syrup can go under the closest food category available). Use an empty string only if the list is empty.'
    : 'Set "category" to a short category name such as Bakery, Cheese, Dairy, Flour, Flowers, Fruit, Health, Meat, Pet Products, or Vegetables.';
  return [
    'You are helping a Montana farmstead producer list a product for sale on Farm Fresh Montana.',
    'Inspect the product photo (the product itself, its label, or packaging).',
    'Return STRICT JSON only, with no markdown and no extra text, in exactly this shape:',
    '{"name":"short clear product name (e.g. Raw Montana Wildflower Honey 16 oz)","description":"1-2 appetizing sentences for Montana shoppers","category":"best exact match from provided categories list","taxable":false,"price":null}',
    'Rules:',
    '- "name": short, clear, include size or weight only if printed on the label.',
    '- "description": 1-2 friendly, appetizing sentences. Do not invent certifications or claims that are not visible.',
    '- ' + catLine,
    '- "taxable": true only if the item is clearly a non-food taxable good (for example soap, candles, crafts). Food and farm goods are usually false.',
    '- "price": a number only if a price is clearly printed on the label or a price tag in the photo, otherwise null.',
    '- If the photo is not a product, still give your best short name and description of what is shown.'
  ].join('\n');
}

function barcodePrompt() {
  return [
    'Read the barcode in this photo. It may be a UPC, EAN, Code 128, Code 39, QR code, or a printed SKU number.',
    'Return STRICT JSON only, with no markdown and no extra text, in exactly this shape:',
    '{"barcode":"digits/code only, or empty string if unreadable"}',
    'Prefer the human-readable digits printed under the bars when visible. Do not guess missing digits; if unreadable return an empty string.'
  ].join('\n');
}

function extractText(data) {
  const msg = data && data.choices && data.choices[0] && data.choices[0].message;
  if (!msg) return '';
  if (typeof msg.content === 'string') return msg.content;
  if (Array.isArray(msg.content)) return msg.content.map(p => (p && typeof p.text === 'string' ? p.text : '')).join('');
  return '';
}

async function callVision(apiKey, prompt, imageDataUrl, fetchImpl) {
  const f = fetchImpl || fetch;
  const models = modelList();
  let lastStatus = 0;
  for (const model of models) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS) : null;
    let res;
    try {
      res = await f(XAI_CHAT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + apiKey },
        body: JSON.stringify({
          model,
          temperature: 0.1,
          max_tokens: 500,
          messages: [{
            role: 'user',
            content: [
              { type: 'image_url', image_url: { url: imageDataUrl, detail: 'high' } },
              { type: 'text', text: prompt }
            ]
          }]
        }),
        signal: controller ? controller.signal : undefined
      });
    } catch (e) {
      return { ok: false, status: 0, error: 'timeout' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    lastStatus = res.status;
    if (res.ok) {
      let data = null;
      try { data = await res.json(); } catch (e) { data = null; }
      const text = extractText(data);
      if (text) return { ok: true, text, model, status: res.status };
      return { ok: false, status: res.status, error: 'empty' };
    }
    // Try the next model only if this model slug / request shape was rejected.
    if (![400, 404, 422].includes(res.status)) {
      return { ok: false, status: res.status, error: 'upstream' };
    }
  }
  return { ok: false, status: lastStatus, error: 'model' };
}

function friendlyUpstream(status) {
  if (status === 401 || status === 403) return 'The AI service key was not accepted. Please tell Farm Fresh Montana admin.';
  if (status === 429) return 'The AI service is busy right now. Please try again in a minute.';
  if (status === 0) return 'The AI service took too long to answer. Please try again.';
  return 'The AI service could not read this photo. Please try again or enter the details yourself.';
}

async function handle(event, fetchImpl) {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: CORS_HEADERS, body: '' };
  if (event.httpMethod !== 'POST') return fail(405, 'Method not allowed');

  const raw = event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : String(event.body || '');
  if (raw.length > MAX_BODY_CHARS) return fail(413, 'Photo is too large. Please use a smaller photo.');

  let body;
  try { body = JSON.parse(raw || '{}') || {}; } catch (e) { return fail(400, 'Invalid request.'); }

  const mode = body.mode === 'barcode' ? 'barcode' : (body.mode === 'product' || body.mode == null ? 'product' : '');
  if (!mode) return fail(400, 'mode must be "product" or "barcode".');

  const imgErr = validateImage(body.imageDataUrl);
  if (imgErr) return fail(400, imgErr);

  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) return fail(503, 'AI photo analysis is not configured yet. Please enter the details yourself.');

  if (!takeDailySlot(clientIp(event))) {
    return fail(429, 'Daily AI photo limit reached (' + dailyLimit() + ' per day). Please enter the details yourself.');
  }

  const categories = cleanCategories(body.categories);
  const prompt = mode === 'barcode' ? barcodePrompt() : productPrompt(categories);
  const result = await callVision(apiKey, prompt, body.imageDataUrl, fetchImpl);
  if (!result.ok) return fail(502, friendlyUpstream(result.status), result.status);

  const parsed = parseJsonLoose(result.text);

  if (mode === 'barcode') {
    let code = parsed && typeof parsed === 'object' ? parsed.barcode : null;
    if (code == null) {
      // Model returned plain text instead of JSON: accept it only if it looks like a code.
      const t = clean(result.text, 64);
      code = /^[A-Za-z0-9\s-]+$/.test(t) ? t : '';
    }
    const barcode = sanitizeBarcode(code);
    return json(200, { ok: true, mode, barcode, model: result.model });
  }

  if (!parsed || typeof parsed !== 'object') return fail(502, 'The AI answer could not be read. Please try again.', result.status);

  const name = clean(parsed.name, 120);
  const description = clean(parsed.description, 400);
  let category = clean(parsed.category, 60);
  if (categories.length && category) {
    const hit = categories.find(c => c.toLowerCase() === category.toLowerCase());
    if (hit) category = hit;
    else {
      const partial = categories.find(c => category.toLowerCase().includes(c.toLowerCase()) || c.toLowerCase().includes(category.toLowerCase()));
      category = partial || category;
    }
  }
  const taxable = parsed.taxable === true || String(parsed.taxable).toLowerCase() === 'true';
  let price = null;
  if (parsed.price != null && parsed.price !== '') {
    const p = parseFloat(String(parsed.price).replace(/[^0-9.]/g, ''));
    if (Number.isFinite(p) && p > 0 && p < 100000) price = Math.round(p * 100) / 100;
  }
  if (!name) return fail(502, 'The AI could not identify this product. Please enter the details yourself.', result.status);

  return json(200, { ok: true, mode, name, description, category, taxable, price, model: result.model });
}

exports.handler = async (event) => {
  try {
    return await handle(event);
  } catch (e) {
    return fail(500, 'Photo analysis hit a problem. Please try again.');
  }
};

exports._test = { handle, parseJsonLoose, sanitizeBarcode, validateImage, takeDailySlot, dailyCounts, modelList, productPrompt };
