// Farm Fresh Montana — AI Event Graphic Builder background generator (ffm-v132)
// Used by the "AI Event Graphic Builder" on location-promotions.html.
//
// POST JSON: { eventTitle, themeStyle, highlights, format: 'square'|'story'|'flyer', locationId, locationName,
//              layoutStyle: 'photo'|'illustrated', bgHex: '#D8DAC8' }
// layoutStyle defaults to 'photo' (full-bleed scenic background) for backwards compatibility.
// layoutStyle 'illustrated' returns a centered storybook spot illustration on a flat solid bgHex background (always 1:1).
//
// Provider selection (whichever key is configured in Netlify):
//   XAI_API_KEY     -> https://api.x.ai/v1/images/generations (XAI_IMAGE_MODEL || 'grok-imagine-image')
//   OPENAI_API_KEY  -> https://api.openai.com/v1/images/generations (OPENAI_IMAGE_MODEL || 'gpt-image-1')
//   neither         -> { ok: true, mode: 'styled-fallback' } so the browser draws built-in Montana artwork.
//
// The image is always returned as a base64 data: URL so the browser <canvas> is never CORS-tainted.
// No database access, no private data. Only the event text the location typed is sent to the image provider.

const CORS_HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store'
};

const XAI_IMAGE_URL = 'https://api.x.ai/v1/images/generations';
const OPENAI_IMAGE_URL = 'https://api.openai.com/v1/images/generations';
const DEFAULT_DAILY_LIMIT = 10;
const UPSTREAM_TIMEOUT_MS = 25000;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

const FALLBACK_NO_KEY = 'Add XAI_API_KEY or OPENAI_API_KEY in Netlify to enable live AI photo backgrounds. Using built-in Montana styled artwork for now.';

// Warm-memory daily counters: key -> { day, count }
const dailyCounts = new Map();

function json(statusCode, payload) {
  return { statusCode, headers: CORS_HEADERS, body: JSON.stringify(payload) };
}

function fallback(message, extra) {
  return json(200, Object.assign({ ok: true, mode: 'styled-fallback', provider: 'none', message }, extra || {}));
}

function clean(value, max) {
  return String(value == null ? '' : value)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function dailyLimit() {
  const n = parseInt(process.env.EVENT_GRAPHIC_DAILY_LIMIT, 10);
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

/** Returns true and records the use when under the cap; false when the cap is reached. */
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

function buildPrompt(input) {
  const format = input.format === 'story' ? 'story' : (input.format === 'flyer' ? 'flyer' : 'square');
  const theme = clean(input.themeStyle, 200) || 'Montana golden hour, warm natural light, rustic and inviting';
  const title = clean(input.eventTitle, 120);
  const highlights = clean(input.highlights, 240);
  const loc = clean(input.locationName, 100);
  const parts = [
    'Photorealistic, editorial-quality background photograph for a farmstead event poster.',
    'Authentic Montana farmstead and local food aesthetic: big sky, distant Rocky Mountain ridges, weathered timber barn or farm stand, fresh harvest produce, warm natural light.',
    'Theme and style: ' + theme + '.',
    title ? 'Mood inspired by the event "' + title + '".' : '',
    highlights ? 'Subtly include these local foods as visual elements: ' + highlights + '.' : '',
    loc ? 'Setting: a welcoming Montana farmstead market.' : '',
    format === 'story'
      ? 'Vertical portrait 9:16 composition.'
      : (format === 'flyer' ? 'Vertical portrait 3:4 composition, suitable for a 4:5 flyer crop.' : 'Square 1:1 composition.'),
    'Place the scenic interest (sky, mountains, barn, produce) in the upper half.',
    'Keep the lower half of the image calm, darker, softly blurred and uncluttered, leaving clean negative space for typography to be added later.',
    'Absolutely no text, no words, no letters, no numbers, no typography, no captions, no signs with writing, no logos, no labels, no watermarks, no borders.',
    'No people\'s faces in close-up. Natural colors, rich but not oversaturated.'
  ];
  return parts.filter(Boolean).join(' ');
}

const PALETTE_NAMES = {
  '#D8DAC8': 'soft muted sage green',
  '#F6F1E7': 'soft warm cream',
  '#EAE4D7': 'warm natural linen beige',
  '#EFE2DB': 'soft harvest blush pink',
  '#DCE6EA': 'soft pale sky blue'
};

function normalizeHex(value) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(value == null ? '' : value).trim());
  return m ? '#' + m[1].toUpperCase() : '#D8DAC8';
}

function colorName(hex) {
  if (PALETTE_NAMES[hex]) return PALETTE_NAMES[hex];
  const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
  if (g >= r && g >= b) return 'soft muted green';
  if (b >= r && b >= g) return 'soft pale blue';
  if (r > g && g > b && r - b < 40) return 'soft warm beige';
  if (r >= g && r >= b) return 'soft warm pastel';
  return 'soft pastel';
}

function buildIllustratedPrompt(input) {
  const hex = normalizeHex(input.bgHex);
  const name = colorName(hex);
  const theme = clean(input.themeStyle, 200);
  const title = clean(input.eventTitle, 120);
  const highlights = clean(input.highlights, 240);
  const subject = theme || highlights || title || 'a welcoming Montana farmstead market basket with fresh produce and wildflowers';
  const parts = [
    'Charming hand-painted storybook spot illustration in a soft gouache and watercolor style, like a boutique illustrated invitation.',
    'Subject: ' + subject + '.',
    title && theme ? 'Inspired by the event "' + title + '".' : '',
    highlights && highlights !== subject ? 'Include these as charming illustrated details: ' + highlights + '.' : '',
    'Warm, cozy, whimsical and inviting, with gentle painterly texture, soft outlines and a cohesive muted palette.',
    'One single centered illustration, or a small centered cluster of related objects, occupying roughly the middle 55 to 65 percent of the square canvas.',
    'Leave a generous empty margin of plain background on every side, at least 18 percent of the canvas width.',
    'The background must be a completely flat, solid, uniform ' + name + ' ' + hex + ' color across the entire image, including every corner and edge.',
    'No scenery, no landscape, no table, no ground line, no cast shadow, no gradient, no vignette, no paper border, and no texture in the background.',
    'Absolutely no text, no words, no letters, no numbers, no typography, no captions, no labels, no logos, no signatures, no watermarks.',
    'No frames, no borders, no boxes, no decorative outlines around the edge, and no shadows on the outer edges.',
    'Square 1:1 composition.'
  ];
  return parts.filter(Boolean).join(' ');
}

function detectMime(buf) {
  if (!buf || buf.length < 12) return 'image/png';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'image/jpeg';
  if (buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  return 'image/png';
}

function bufferToDataUrl(buf, mimeHint) {
  const mime = mimeHint && /^image\//.test(mimeHint) ? mimeHint.split(';')[0] : detectMime(buf);
  return 'data:' + mime + ';base64,' + buf.toString('base64');
}

function withTimeout(ms) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), ms) : null;
  return { signal: controller ? controller.signal : undefined, done: () => { if (timer) clearTimeout(timer); } };
}

async function fetchImageAsDataUrl(url, f) {
  if (!/^https:\/\//i.test(String(url || ''))) return null;
  const t = withTimeout(15000);
  try {
    const res = await f(url, { signal: t.signal });
    if (!res.ok) return null;
    const ab = await res.arrayBuffer();
    const buf = Buffer.from(ab);
    if (!buf.length || buf.length > MAX_IMAGE_BYTES) return null;
    const ct = res.headers && typeof res.headers.get === 'function' ? res.headers.get('content-type') : null;
    return bufferToDataUrl(buf, ct);
  } catch (e) {
    return null;
  } finally {
    t.done();
  }
}

/** Turn a provider JSON response into a data URL (b64_json preferred, otherwise download url). */
async function imageFromResponse(data, f) {
  const item = data && Array.isArray(data.data) ? data.data[0] : null;
  if (!item) return null;
  if (typeof item.b64_json === 'string' && item.b64_json.length > 100) {
    const buf = Buffer.from(item.b64_json, 'base64');
    if (buf.length && buf.length <= MAX_IMAGE_BYTES) return bufferToDataUrl(buf, null);
  }
  if (item.url) return fetchImageAsDataUrl(item.url, f);
  return null;
}

async function callProvider(url, apiKey, body, f) {
  const t = withTimeout(UPSTREAM_TIMEOUT_MS);
  try {
    const res = await f(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + apiKey },
      body: JSON.stringify(body),
      signal: t.signal
    });
    if (!res.ok) return { ok: false, status: res.status };
    const data = await res.json();
    const dataUrl = await imageFromResponse(data, f);
    return dataUrl ? { ok: true, dataUrl } : { ok: false, status: res.status };
  } catch (e) {
    return { ok: false, status: 0 };
  } finally {
    t.done();
  }
}

function xaiAspect(format) {
  if (format === 'story') return '9:16';
  if (format === 'flyer') return '3:4';
  return '1:1';
}

async function generateWithXai(apiKey, prompt, format, f) {
  const preferred = process.env.XAI_IMAGE_MODEL || 'grok-imagine-image';
  const models = preferred === 'grok-imagine-image-2.0'
    ? ['grok-imagine-image-2.0', 'grok-imagine-image']
    : [preferred, 'grok-imagine-image-2.0'];
  const aspect_ratio = xaiAspect(format);
  let last = { ok: false, status: 0 };
  for (const model of models) {
    // Try base64 with aspect_ratio first; if rejected (4xx), retry with minimal payload.
    let r = await callProvider(XAI_IMAGE_URL, apiKey, { model, prompt, n: 1, aspect_ratio, response_format: 'b64_json' }, f);
    if (r.ok) return r;
    last = r;
    if (r.status >= 400 && r.status < 500) {
      r = await callProvider(XAI_IMAGE_URL, apiKey, { model, prompt, n: 1 }, f);
      if (r.ok) return r;
      last = r;
      // Only try next model on 404/400 (model slug / parameter rejection); stop on 401/403/429 (auth/billing/quota).
      if (r.status === 401 || r.status === 403 || r.status === 429) return r;
    } else {
      return r;
    }
  }
  return last;
}

async function generateWithOpenai(apiKey, prompt, format, f) {
  const model = process.env.OPENAI_IMAGE_MODEL || 'gpt-image-1';
  const size = format === 'story' || format === 'flyer' ? '1024x1536' : '1024x1024';
  const body = { model, prompt, n: 1, size };
  if (/^dall-e/i.test(model)) body.response_format = 'b64_json';
  return callProvider(OPENAI_IMAGE_URL, apiKey, body, f);
}

async function handle(event, fetchImpl) {
  const f = fetchImpl || fetch;
  if (!event || event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: CORS_HEADERS, body: '' };
  if (event.httpMethod !== 'POST') return json(405, { ok: false, error: 'Method not allowed' });

  let body = {};
  try { body = JSON.parse(event.body || '{}') || {}; } catch (e) { body = {}; }
  if (typeof body !== 'object' || Array.isArray(body)) body = {};

  const layoutStyle = body.layoutStyle === 'illustrated' ? 'illustrated' : 'photo';
  const requested = body.format === 'story' ? 'story' : (body.format === 'flyer' ? 'flyer' : 'square');
  // The spot illustration is always square so it fits the upper area of any flyer ratio.
  const format = layoutStyle === 'illustrated' ? 'square' : requested;
  const bgHex = normalizeHex(body.bgHex);
  const input = {
    eventTitle: clean(body.eventTitle, 120),
    themeStyle: clean(body.themeStyle, 200),
    highlights: clean(body.highlights, 240),
    locationName: clean(body.locationName, 100),
    format,
    layoutStyle,
    bgHex
  };
  const locationId = clean(body.locationId, 64).replace(/[^a-z0-9_-]/gi, '') || 'anon';

  const xaiKey = process.env.XAI_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;
  if (!xaiKey && !openaiKey) return fallback(FALLBACK_NO_KEY);

  const slotKey = locationId + '|' + clientIp(event);
  if (!takeDailySlot(slotKey)) {
    return fallback('Daily AI artwork limit reached for this location (' + dailyLimit() + ' per day). Using built-in Montana styled artwork. You can still edit all the text.', { reason: 'rate_limited', provider: xaiKey ? 'xai' : 'openai' });
  }

  const prompt = layoutStyle === 'illustrated' ? buildIllustratedPrompt(input) : buildPrompt(input);
  const provider = xaiKey ? 'xai' : 'openai';
  let result;
  try {
    result = xaiKey ? await generateWithXai(xaiKey, prompt, format, f) : await generateWithOpenai(openaiKey, prompt, format, f);
  } catch (e) {
    result = { ok: false };
  }

  // If xAI fails and an OpenAI key is also configured, try OpenAI once.
  if ((!result || !result.ok) && xaiKey && openaiKey) {
    try { result = await generateWithOpenai(openaiKey, prompt, format, f); if (result && result.ok) return json(200, { ok: true, mode: 'ai', provider: 'openai', format, layoutStyle, bgHex, dataUrl: result.dataUrl }); } catch (e) {}
  }

  if (result && result.ok && result.dataUrl) {
    return json(200, { ok: true, mode: 'ai', provider, format, layoutStyle, bgHex, dataUrl: result.dataUrl });
  }
  return fallback('The AI image service did not return artwork this time. Using built-in Montana styled artwork instead — tap Regenerate Artwork to try again.', { reason: 'upstream_failed', provider, upstreamStatus: (result && result.status) || 0 });
}

exports.handler = async (event) => {
  try {
    return await handle(event);
  } catch (e) {
    return fallback('Artwork generation hit a problem. Using built-in Montana styled artwork instead.');
  }
};

exports._test = { buildPrompt, buildIllustratedPrompt, normalizeHex, colorName, xaiAspect, takeDailySlot, dailyCounts, dailyLimit, handle, FALLBACK_NO_KEY, clean };
