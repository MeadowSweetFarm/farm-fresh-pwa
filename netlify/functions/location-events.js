const DEFAULT_SUPABASE_URL = 'https://hypkxnzjljqlryxsixyp.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh5cGt4bnpqbGpxbHJ5eHNpeHlwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU5NzQzODQsImV4cCI6MjExMTU1MDM4NH0.UOkq8cd-jbS5KqwSDgy4HLzcgeOSzYhFGrUGMgoyru0';
const SITE_URL = 'https://farmfreshmt.com';
const STRIPE_PCT = 0.029;
const STRIPE_FIXED_CENTS = 30;
const ADMIN_FEE_RATE = 0.0025;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json'
};

function json(statusCode, body) {
  return { statusCode, headers: CORS, body: JSON.stringify(body) };
}

function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function money(cents) {
  return '$' + ((Number(cents) || 0) / 100).toFixed(2);
}

function calcEventFees(priceCents, seats) {
  const unit = Math.max(0, Math.round(Number(priceCents) || 0));
  const qty = Math.max(1, Math.round(Number(seats) || 1));
  const subtotalCents = unit * qty;
  if (subtotalCents <= 0) {
    return { subtotalCents: 0, serviceFeeCents: 0, adminFeeCents: 0, totalCents: 0 };
  }
  const serviceFeeCents = Math.round(subtotalCents * STRIPE_PCT) + STRIPE_FIXED_CENTS;
  const adminFeeCents = Math.round(subtotalCents * ADMIN_FEE_RATE);
  const totalCents = subtotalCents + serviceFeeCents;
  return { subtotalCents, serviceFeeCents, adminFeeCents, totalCents };
}

function getCtx() {
  const url = (process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  const anonKey = process.env.SUPABASE_ANON_KEY || DEFAULT_SUPABASE_ANON_KEY;
  return { url, serviceKey, anonKey };
}

function isMissingTable(res) {
  if (!res || res.ok) return false;
  const txt = typeof res.data === 'string' ? res.data : JSON.stringify(res.data || {});
  return res.status === 404 || /42P01|PGRST205|does not exist|Could not find the table/i.test(txt);
}

async function sb(ctx, path, opts = {}) {
  const headers = {
    apikey: ctx.serviceKey,
    Authorization: 'Bearer ' + ctx.serviceKey,
    'Content-Type': 'application/json',
    ...(opts.headers || {})
  };
  const res = await fetch(ctx.url + '/rest/v1/' + path, { ...opts, headers });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (_) { data = text; }
  return { ok: res.ok, status: res.status, data };
}

async function verifyCaller(event, ctx) {
  const h = event.headers || {};
  const auth = h.authorization || h.Authorization || '';
  const m = /^Bearer\s+(.+)$/i.exec(auth);
  if (!m) return { ok: false, status: 401, error: 'Sign in required' };
  const token = m[1].trim();
  const res = await fetch(ctx.url + '/auth/v1/user', {
    headers: { apikey: ctx.anonKey, Authorization: 'Bearer ' + token }
  });
  if (!res.ok) return { ok: false, status: 401, error: 'Invalid or expired session. Please sign in again.' };
  const user = await res.json().catch(() => null);
  const meta = (user && user.app_metadata) || {};
  return {
    ok: true,
    user,
    role: String(meta.ffm_role || '').toLowerCase(),
    locationId: meta.ffm_location_id != null ? Number(meta.ffm_location_id) : null,
    customerId: meta.ffm_customer_id != null ? Number(meta.ffm_customer_id) : null,
    email: String(meta.ffm_email || (user && user.email) || '').toLowerCase()
  };
}

function canManageLocation(caller, locationId) {
  if (!caller || !caller.ok) return false;
  if (caller.role === 'admin') return true;
  if (caller.role === 'location' && Number(caller.locationId) === Number(locationId)) return true;
  return false;
}

function formatDateReadable(isoDate) {
  if (!isoDate) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(isoDate));
  if (!m) return String(isoDate);
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return dt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

function formatScheduleSummary(ev, dates) {
  if (!Array.isArray(dates) || !dates.length) return 'Date TBA';
  const sorted = dates.slice().sort((a, b) => String(a.event_date).localeCompare(String(b.event_date)));
  return sorted.map(d => {
    const t = [d.start_time, d.end_time].filter(Boolean).join(' – ');
    return formatDateReadable(d.event_date) + (t ? ' (' + t + ')' : '');
  }).join(' · ');
}

function normalizePhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) return '+1' + digits;
  if (digits.length === 11 && digits.startsWith('1')) return '+' + digits;
  if (String(phone || '').startsWith('+') && digits.length >= 10) return '+' + digits;
  return '';
}

async function sendEmail(to, subject, html, text) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || !to) return { ok: false, skipped: true };
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'Farm Fresh Montana <noreply@farmfreshmt.com>',
        to: [to],
        subject,
        html,
        text
      })
    });
    return { ok: res.ok };
  } catch (_) {
    return { ok: false };
  }
}

async function sendSms(phone, message) {
  const SID = process.env.TWILIO_ACCOUNT_SID;
  const TOKEN = process.env.TWILIO_AUTH_TOKEN;
  const FROM = process.env.TWILIO_PHONE || process.env.TWILIO_PHONE_NUMBER || '+14066126383';
  const to = normalizePhone(phone);
  if (!SID || !TOKEN || !to || !message) return { ok: false, skipped: true };
  try {
    const url = 'https://api.twilio.com/2010-04-01/Accounts/' + SID + '/Messages.json';
    const auth = Buffer.from(SID + ':' + TOKEN).toString('base64');
    const res = await fetch(url, {
      method: 'POST',
      headers: { Authorization: 'Basic ' + auth, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ To: to, From: FROM, Body: message })
    });
    return { ok: res.ok };
  } catch (_) {
    return { ok: false };
  }
}

async function enrichEvents(ctx, events, includeInactive) {
  if (!Array.isArray(events) || !events.length) return [];
  const ids = events.map(e => e.id).join(',');
  const locIds = Array.from(new Set(events.map(e => e.location_id).filter(Boolean))).join(',');
  const [datesRes, regsRes, locsRes] = await Promise.all([
    sb(ctx, 'location_event_dates?event_id=in.(' + ids + ')&order=event_date.asc,start_time.asc'),
    sb(ctx, 'event_registrations?event_id=in.(' + ids + ')&select=id,event_id,event_date_id,seats,subtotal_cents,service_fee_cents,admin_fee_cents,total_cents,status'),
    locIds ? sb(ctx, 'locations?id=in.(' + locIds + ')&select=id,name,address,phone,email,logo_url,stripe_account') : Promise.resolve({ ok: true, data: [] })
  ]);

  const datesByEvent = {};
  (Array.isArray(datesRes.data) ? datesRes.data : []).forEach(d => {
    if (!datesByEvent[d.event_id]) datesByEvent[d.event_id] = [];
    datesByEvent[d.event_id].push(d);
  });

  const regsByEvent = {};
  (Array.isArray(regsRes.data) ? regsRes.data : []).forEach(r => {
    if (!regsByEvent[r.event_id]) regsByEvent[r.event_id] = [];
    regsByEvent[r.event_id].push(r);
  });

  const locMap = {};
  (Array.isArray(locsRes.data) ? locsRes.data : []).forEach(l => {
    locMap[l.id] = {
      id: l.id,
      name: l.name,
      address: l.address,
      phone: l.phone,
      email: l.email,
      logo_url: l.logo_url,
      has_stripe: Boolean(l.stripe_account && String(l.stripe_account).trim().startsWith('acct_'))
    };
  });

  const todayIso = new Date(Date.now() - 7 * 3600 * 1000).toISOString().slice(0, 10);

  return events.map(ev => {
    const dates = datesByEvent[ev.id] || [];
    const regs = regsByEvent[ev.id] || [];
    const activeRegs = regs.filter(r => r.status === 'paid' || r.status === 'confirmed');
    const waitlistRegs = regs.filter(r => r.status === 'waitlist');
    const bookedSeats = activeRegs.reduce((s, r) => s + (Number(r.seats) || 0), 0);
    const waitlistSeats = waitlistRegs.reduce((s, r) => s + (Number(r.seats) || 0), 0);
    const revenueCents = activeRegs.reduce((s, r) => s + (Number(r.subtotal_cents) || 0), 0);

    const enrichedDates = dates.map(d => {
      const dBooked = activeRegs
        .filter(r => Number(r.event_date_id) === Number(d.id))
        .reduce((s, r) => s + (Number(r.seats) || 0), 0);
      const cap = d.session_capacity != null ? Number(d.session_capacity) : (ev.capacity != null ? Number(ev.capacity) : null);
      const seatsLeft = cap != null ? Math.max(0, cap - dBooked) : null;
      return { ...d, booked_seats: dBooked, seats_left: seatsLeft };
    });

    let seatsLeft = null;
    if (ev.schedule_mode === 'sessions') {
      const caps = enrichedDates.filter(d => d.seats_left != null);
      seatsLeft = caps.length === enrichedDates.length && caps.length > 0
        ? caps.reduce((s, d) => s + d.seats_left, 0)
        : null;
    } else if (ev.capacity != null) {
      seatsLeft = Math.max(0, Number(ev.capacity) - bookedSeats);
    }

    const lastDate = dates.length ? dates[dates.length - 1].event_date : null;
    const isPast = lastDate ? String(lastDate) < todayIso : false;
    const cutoffPassed = ev.cutoff_at ? new Date(ev.cutoff_at).getTime() < Date.now() : false;

    return {
      ...ev,
      location: locMap[ev.location_id] || null,
      dates: enrichedDates,
      booked_seats: bookedSeats,
      waitlist_seats: waitlistSeats,
      seats_left: seatsLeft,
      revenue_cents: revenueCents,
      is_past: isPast,
      cutoff_passed: cutoffPassed,
      registration_url: SITE_URL + '/event.html?id=' + ev.id
    };
  }).filter(ev => includeInactive || !ev.is_past);
}

async function computeAvailability(ctx, ev, eventDateId) {
  const regsRes = await sb(
    ctx,
    'event_registrations?event_id=eq.' + encodeURIComponent(ev.id) + '&status=in.(paid,confirmed)&select=event_date_id,seats'
  );
  const regs = Array.isArray(regsRes.data) ? regsRes.data : [];

  if (ev.schedule_mode === 'sessions') {
    const datesRes = await sb(ctx, 'location_event_dates?event_id=eq.' + encodeURIComponent(ev.id) + '&order=event_date.asc');
    const dates = Array.isArray(datesRes.data) ? datesRes.data : [];
    const chosen = dates.find(d => Number(d.id) === Number(eventDateId));
    if (!chosen) return { ok: false, error: 'Please choose a valid session date.' };
    const cap = chosen.session_capacity != null ? Number(chosen.session_capacity) : (ev.capacity != null ? Number(ev.capacity) : null);
    const booked = regs.filter(r => Number(r.event_date_id) === Number(chosen.id)).reduce((s, r) => s + (Number(r.seats) || 0), 0);
    return { ok: true, cap, booked, remaining: cap != null ? Math.max(0, cap - booked) : null, chosenDate: chosen, allDates: dates };
  }

  const datesRes = await sb(ctx, 'location_event_dates?event_id=eq.' + encodeURIComponent(ev.id) + '&order=event_date.asc');
  const dates = Array.isArray(datesRes.data) ? datesRes.data : [];
  const cap = ev.capacity != null ? Number(ev.capacity) : null;
  const booked = regs.reduce((s, r) => s + (Number(r.seats) || 0), 0);
  return { ok: true, cap, booked, remaining: cap != null ? Math.max(0, cap - booked) : null, chosenDate: dates[0] || null, allDates: dates };
}

async function sendRegistrationConfirmation(ev, loc, reg, dates) {
  const isWaitlist = reg.status === 'waitlist';
  const schedule = formatScheduleSummary(ev, dates);
  const subject = isWaitlist
    ? 'Waitlist Confirmed: ' + ev.title + ' — ' + (loc ? loc.name : 'Farm Fresh Montana')
    : 'You\'re Registered: ' + ev.title + ' — ' + (loc ? loc.name : 'Farm Fresh Montana');

  const feeHtml = reg.total_cents > 0
    ? '<p style="margin:6px 0"><strong>Tickets (' + reg.seats + '):</strong> ' + money(reg.subtotal_cents) +
      (reg.service_fee_cents > 0 ? '<br><strong>Service Fee:</strong> ' + money(reg.service_fee_cents) : '') +
      '<br><strong>Total Paid (Card):</strong> ' + money(reg.total_cents) + '</p>'
    : '<p style="margin:6px 0"><strong>Seats:</strong> ' + reg.seats + ' (Free Event)</p>';

  const html =
    '<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#1b2a1f">' +
    '<div style="background:#0b2514;color:#faf6f0;padding:18px 22px;border-radius:10px 10px 0 0">' +
    '<div style="color:#dda94c;font-size:12px;letter-spacing:1.2px;text-transform:uppercase;font-weight:700">Farm Fresh Montana · Classes &amp; Events</div>' +
    '<h2 style="margin:6px 0 0;font-size:20px">' + esc(isWaitlist ? 'Added to Waitlist' : 'Spot Confirmed!') + '</h2>' +
    '</div>' +
    '<div style="background:#fff;border:1px solid #e4dfd5;border-top:none;padding:20px 22px;border-radius:0 0 10px 10px">' +
    '<p>Hi ' + esc(reg.customer_name || 'Friend') + ',</p>' +
    '<p>' + (isWaitlist
      ? 'You are on the waitlist for <strong>' + esc(ev.title) + '</strong>. The location will reach out if a spot opens up.'
      : 'Your registration for <strong>' + esc(ev.title) + '</strong> is confirmed!') + '</p>' +
    '<div style="background:#faf6f0;border:1px solid #e7decb;border-radius:8px;padding:14px;margin:14px 0">' +
    '<p style="margin:0 0 6px"><strong>Location:</strong> ' + esc(loc ? loc.name : 'Farmstead Location') + (loc && loc.address ? ' — ' + esc(loc.address) : '') + '</p>' +
    '<p style="margin:0 0 6px"><strong>Schedule:</strong> ' + esc(schedule) + '</p>' +
    (ev.instructor ? '<p style="margin:0 0 6px"><strong>Instructor / Host:</strong> ' + esc(ev.instructor) + '</p>' : '') +
    feeHtml +
    '</div>' +
    (ev.cancellation_policy ? '<p style="font-size:13px;color:#555"><strong>Cancellation Policy:</strong> ' + esc(ev.cancellation_policy) + '</p>' : '') +
    '<p style="margin-top:16px"><a href="' + SITE_URL + '/event.html?id=' + ev.id + '" style="display:inline-block;background:#1B4D3E;color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:700">View Event Details</a></p>' +
    '</div></div>';

  const text = (isWaitlist ? 'Waitlist confirmed for ' : 'Registered for ') + ev.title +
    ' at ' + (loc ? loc.name : 'Farm Fresh Montana') +
    ' (' + schedule + '). Seats: ' + reg.seats +
    (reg.total_cents > 0 ? '. Total paid: ' + money(reg.total_cents) : ' (Free)') +
    '. Details: ' + SITE_URL + '/event.html?id=' + ev.id;

  const jobs = [];
  if (reg.customer_email) jobs.push(sendEmail(reg.customer_email, subject, html, text));
  if (reg.customer_phone) jobs.push(sendSms(reg.customer_phone, text));
  await Promise.allSettled(jobs);
}

async function recordAdminFeeLedgerSafe(ctx, ev, reg) {
  if (!reg || !reg.admin_fee_cents || reg.admin_fee_cents <= 0) return;
  try {
    await sb(ctx, 'cash_disbursements', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        location_id: ev.location_id,
        amount: Number((reg.admin_fee_cents / 100).toFixed(2)),
        notes: 'Event 0.25% admin fee (Event #' + ev.id + ', Reg #' + reg.id + ')',
        status: 'settled'
      })
    });
  } catch (_) {}
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: CORS, body: '' };
  if (event.httpMethod !== 'POST') return json(405, { ok: false, error: 'Method not allowed' });

  const ctx = getCtx();
  if (!ctx.serviceKey) return json(500, { ok: false, error: 'Server database key not configured' });

  let body;
  try { body = JSON.parse(event.body || '{}'); } catch (_) { return json(400, { ok: false, error: 'Invalid JSON' }); }
  const action = String(body.action || '').trim();

  try {
    if (action === 'list_public') {
      const locId = body.location_id ? Number(body.location_id) : null;
      let query = 'location_events?status=eq.published&order=created_at.desc&limit=50';
      if (locId && Number.isFinite(locId)) query += '&location_id=eq.' + encodeURIComponent(locId);
      const res = await sb(ctx, query);
      if (isMissingTable(res)) return json(200, { ok: true, setupRequired: true, events: [] });
      if (!res.ok) return json(500, { ok: false, error: 'Could not load events' });
      const enriched = await enrichEvents(ctx, res.data || [], false);
      enriched.sort((a, b) => {
        const da = a.dates[0] ? a.dates[0].event_date : '9999-12-31';
        const db = b.dates[0] ? b.dates[0].event_date : '9999-12-31';
        return String(da).localeCompare(String(db));
      });
      return json(200, { ok: true, events: enriched });
    }

    if (action === 'get_event') {
      const id = Number(body.id);
      if (!id || !Number.isFinite(id)) return json(400, { ok: false, error: 'Missing event id' });
      const res = await sb(ctx, 'location_events?id=eq.' + encodeURIComponent(id) + '&limit=1');
      if (isMissingTable(res)) return json(200, { ok: true, setupRequired: true, event: null });
      if (!res.ok || !Array.isArray(res.data) || !res.data.length) return json(404, { ok: false, error: 'Event not found' });
      const rawEv = res.data[0];
      if (rawEv.status !== 'published') {
        const caller = await verifyCaller(event, ctx);
        if (!caller.ok || !canManageLocation(caller, rawEv.location_id)) {
          return json(404, { ok: false, error: 'Event not found' });
        }
      }
      const [ev] = await enrichEvents(ctx, res.data, true);
      return json(200, { ok: true, event: ev });
    }

    if (action === 'list_location_events') {
      const locId = Number(body.location_id);
      if (!locId || !Number.isFinite(locId)) return json(400, { ok: false, error: 'Missing location_id' });
      const caller = await verifyCaller(event, ctx);
      if (!caller.ok) return json(caller.status, { ok: false, error: caller.error });
      if (!canManageLocation(caller, locId)) return json(403, { ok: false, error: 'Not authorized for this location' });
      const res = await sb(ctx, 'location_events?location_id=eq.' + encodeURIComponent(locId) + '&order=created_at.desc&limit=100');
      if (isMissingTable(res)) return json(200, { ok: true, setupRequired: true, events: [] });
      if (!res.ok) return json(500, { ok: false, error: 'Could not load location events' });
      const enriched = await enrichEvents(ctx, res.data || [], true);
      return json(200, { ok: true, events: enriched });
    }

    if (action === 'save_event') {
      const locId = Number(body.location_id);
      if (!locId || !Number.isFinite(locId)) return json(400, { ok: false, error: 'Missing location_id' });
      const caller = await verifyCaller(event, ctx);
      if (!caller.ok) return json(caller.status, { ok: false, error: caller.error });
      if (!canManageLocation(caller, locId)) return json(403, { ok: false, error: 'Not authorized for this location' });

      const title = String(body.title || '').trim();
      if (!title) return json(400, { ok: false, error: 'Event title is required' });
      const mode = ['single', 'series', 'sessions'].includes(body.schedule_mode) ? body.schedule_mode : 'single';
      const datesIn = Array.isArray(body.dates) ? body.dates.filter(d => d && /^\d{4}-\d{2}-\d{2}$/.test(String(d.event_date || ''))) : [];
      if (!datesIn.length) return json(400, { ok: false, error: 'Add at least one event date' });

      const priceCents = Math.max(0, Math.round(Number(body.price_cents != null ? body.price_cents : Math.round((Number(body.price) || 0) * 100)) || 0));
      const capRaw = body.capacity === '' || body.capacity === null || body.capacity === undefined ? null : Math.max(1, Math.round(Number(body.capacity) || 0));
      const maxPer = Math.max(1, Math.min(20, Math.round(Number(body.max_seats_per_customer) || 4)));
      const status = ['published', 'draft', 'cancelled'].includes(body.status) ? body.status : 'published';

      const payload = {
        location_id: locId,
        title,
        description: String(body.description || '').trim() || null,
        instructor: String(body.instructor || '').trim() || null,
        schedule_mode: mode,
        price_cents: priceCents,
        capacity: capRaw,
        allow_waitlist: Boolean(body.allow_waitlist),
        max_seats_per_customer: maxPer,
        cutoff_at: body.cutoff_at ? new Date(body.cutoff_at).toISOString() : null,
        cancellation_policy: String(body.cancellation_policy || '').trim() || null,
        flyer_url: String(body.flyer_url || '').trim() || null,
        status,
        updated_at: new Date().toISOString()
      };

      const editId = body.id ? Number(body.id) : null;
      let savedEvent = null;
      if (editId && Number.isFinite(editId)) {
        const existing = await sb(ctx, 'location_events?id=eq.' + encodeURIComponent(editId) + '&limit=1');
        if (isMissingTable(existing)) return json(503, { ok: false, setupRequired: true, error: 'Classes & Events tables are not set up yet. Run the SQL update in Supabase first.' });
        if (!existing.ok || !Array.isArray(existing.data) || !existing.data.length) return json(404, { ok: false, error: 'Event not found' });
        if (!canManageLocation(caller, existing.data[0].location_id)) return json(403, { ok: false, error: 'Not authorized to edit this event' });

        const upd = await sb(ctx, 'location_events?id=eq.' + encodeURIComponent(editId), {
          method: 'PATCH',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify(payload)
        });
        if (!upd.ok || !Array.isArray(upd.data) || !upd.data.length) return json(500, { ok: false, error: 'Failed to update event' });
        savedEvent = upd.data[0];

        await sb(ctx, 'location_event_dates?event_id=eq.' + encodeURIComponent(editId), { method: 'DELETE' });
      } else {
        const ins = await sb(ctx, 'location_events', {
          method: 'POST',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify(payload)
        });
        if (isMissingTable(ins)) return json(503, { ok: false, setupRequired: true, error: 'Classes & Events tables are not set up yet. Run the SQL update in Supabase first.' });
        if (!ins.ok || !Array.isArray(ins.data) || !ins.data.length) return json(500, { ok: false, error: 'Failed to create event' });
        savedEvent = ins.data[0];
      }

      const dateRows = datesIn.map(d => ({
        event_id: savedEvent.id,
        event_date: String(d.event_date),
        start_time: String(d.start_time || '').trim() || null,
        end_time: String(d.end_time || '').trim() || null,
        session_capacity: d.session_capacity === '' || d.session_capacity === null || d.session_capacity === undefined
          ? null
          : Math.max(1, Math.round(Number(d.session_capacity) || 0))
      }));
      await sb(ctx, 'location_event_dates', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify(dateRows)
      });

      const [enriched] = await enrichEvents(ctx, [savedEvent], true);
      return json(200, { ok: true, event: enriched });
    }

    if (action === 'update_status' || action === 'delete_event') {
      const id = Number(body.id);
      if (!id || !Number.isFinite(id)) return json(400, { ok: false, error: 'Missing event id' });
      const caller = await verifyCaller(event, ctx);
      if (!caller.ok) return json(caller.status, { ok: false, error: caller.error });
      const existing = await sb(ctx, 'location_events?id=eq.' + encodeURIComponent(id) + '&limit=1');
      if (isMissingTable(existing)) return json(503, { ok: false, setupRequired: true, error: 'Classes & Events tables are not set up yet.' });
      if (!existing.ok || !Array.isArray(existing.data) || !existing.data.length) return json(404, { ok: false, error: 'Event not found' });
      if (!canManageLocation(caller, existing.data[0].location_id)) return json(403, { ok: false, error: 'Not authorized' });

      if (action === 'delete_event') {
        const regs = await sb(ctx, 'event_registrations?event_id=eq.' + encodeURIComponent(id) + '&status=in.(paid,confirmed)&select=id&limit=1');
        if (regs.ok && Array.isArray(regs.data) && regs.data.length) {
          return json(400, { ok: false, error: 'Cannot delete an event with active registrations. Cancel registrations or set status to Cancelled instead.' });
        }
        await sb(ctx, 'location_events?id=eq.' + encodeURIComponent(id), { method: 'DELETE' });
        return json(200, { ok: true, deleted: true });
      }

      const nextStatus = ['published', 'draft', 'cancelled'].includes(body.status) ? body.status : 'published';
      await sb(ctx, 'location_events?id=eq.' + encodeURIComponent(id), {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus, updated_at: new Date().toISOString() })
      });
      return json(200, { ok: true, status: nextStatus });
    }

    if (action === 'start_registration') {
      const caller = await verifyCaller(event, ctx);
      if (!caller.ok || caller.role !== 'customer' || !caller.customerId) {
        return json(401, {
          ok: false,
          authRequired: true,
          error: 'Customer account required to register (no guest registration). Please sign in or create a customer account.'
        });
      }

      const eventId = Number(body.event_id);
      const seats = Math.max(1, Math.round(Number(body.seats) || 1));
      const eventDateId = body.event_date_id ? Number(body.event_date_id) : null;
      if (!eventId || !Number.isFinite(eventId)) return json(400, { ok: false, error: 'Missing event_id' });

      const evRes = await sb(ctx, 'location_events?id=eq.' + encodeURIComponent(eventId) + '&limit=1');
      if (isMissingTable(evRes)) return json(503, { ok: false, setupRequired: true, error: 'Classes & Events tables are not set up yet.' });
      if (!evRes.ok || !Array.isArray(evRes.data) || !evRes.data.length) return json(404, { ok: false, error: 'Event not found' });
      const ev = evRes.data[0];
      if (ev.status !== 'published') return json(400, { ok: false, error: 'This event is not open for registration.' });
      if (ev.cutoff_at && new Date(ev.cutoff_at).getTime() < Date.now()) {
        return json(400, { ok: false, error: 'Registration cutoff has passed for this event.' });
      }
      if (seats > (Number(ev.max_seats_per_customer) || 4)) {
        return json(400, { ok: false, error: 'Maximum ' + (ev.max_seats_per_customer || 4) + ' seats per customer.' });
      }

      const [custRes, locRes, avail] = await Promise.all([
        sb(ctx, 'customers?id=eq.' + encodeURIComponent(caller.customerId) + '&select=id,name,email,phone&limit=1'),
        sb(ctx, 'locations?id=eq.' + encodeURIComponent(ev.location_id) + '&select=id,name,address,phone,email,stripe_account&limit=1'),
        computeAvailability(ctx, ev, eventDateId)
      ]);
      if (!avail.ok) return json(400, { ok: false, error: avail.error });
      const todayIso = new Date(Date.now() - 7 * 3600 * 1000).toISOString().slice(0, 10);
      if (ev.schedule_mode === 'sessions' && avail.chosenDate) {
        if (avail.chosenDate.event_date && String(avail.chosenDate.event_date) < todayIso) {
          return json(400, { ok: false, error: 'This session date has already passed.' });
        }
      } else if (Array.isArray(avail.allDates) && avail.allDates.length) {
        const lastDate = avail.allDates[avail.allDates.length - 1].event_date;
        if (lastDate && String(lastDate) < todayIso) {
          return json(400, { ok: false, error: 'This event has already passed.' });
        }
      }
      const customer = Array.isArray(custRes.data) && custRes.data[0] ? custRes.data[0] : { id: caller.customerId, email: caller.email, name: '', phone: '' };
      const loc = Array.isArray(locRes.data) && locRes.data[0] ? locRes.data[0] : null;
      const notifyDates = ev.schedule_mode === 'sessions' && avail.chosenDate ? [avail.chosenDate] : avail.allDates;

      const isFull = avail.remaining !== null && seats > avail.remaining;
      if (isFull) {
        if (!ev.allow_waitlist) {
          return json(409, { ok: false, soldOut: true, error: avail.remaining === 0 ? 'This class is sold out.' : 'Only ' + avail.remaining + ' spot(s) remaining.' });
        }
        const wlIns = await sb(ctx, 'event_registrations', {
          method: 'POST',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify({
            event_id: ev.id,
            event_date_id: ev.schedule_mode === 'sessions' && avail.chosenDate ? avail.chosenDate.id : null,
            location_id: ev.location_id,
            customer_id: customer.id,
            customer_name: customer.name || null,
            customer_email: customer.email || caller.email || null,
            customer_phone: customer.phone || null,
            seats,
            subtotal_cents: 0,
            service_fee_cents: 0,
            admin_fee_cents: 0,
            total_cents: 0,
            status: 'waitlist'
          })
        });
        if (!wlIns.ok || !Array.isArray(wlIns.data) || !wlIns.data.length) return json(500, { ok: false, error: 'Could not join waitlist' });
        await sendRegistrationConfirmation(ev, loc, wlIns.data[0], notifyDates);
        return json(200, { ok: true, mode: 'waitlist', registration: wlIns.data[0] });
      }

      const fees = calcEventFees(ev.price_cents, seats);
      if (fees.subtotalCents === 0) {
        const freeIns = await sb(ctx, 'event_registrations', {
          method: 'POST',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify({
            event_id: ev.id,
            event_date_id: ev.schedule_mode === 'sessions' && avail.chosenDate ? avail.chosenDate.id : null,
            location_id: ev.location_id,
            customer_id: customer.id,
            customer_name: customer.name || null,
            customer_email: customer.email || caller.email || null,
            customer_phone: customer.phone || null,
            seats,
            subtotal_cents: 0,
            service_fee_cents: 0,
            admin_fee_cents: 0,
            total_cents: 0,
            status: 'confirmed'
          })
        });
        if (!freeIns.ok || !Array.isArray(freeIns.data) || !freeIns.data.length) return json(500, { ok: false, error: 'Could not complete registration' });
        await sendRegistrationConfirmation(ev, loc, freeIns.data[0], notifyDates);
        return json(200, { ok: true, mode: 'confirmed', registration: freeIns.data[0] });
      }

      const stripeKey = process.env.STRIPE_SECRET_KEY;
      if (!stripeKey) return json(500, { ok: false, error: 'Stripe card checkout is not configured on the server.' });

      const params = new URLSearchParams({
        mode: 'payment',
        'payment_method_types[0]': 'card',
        success_url: SITE_URL + '/event.html?id=' + ev.id + '&session_id={CHECKOUT_SESSION_ID}',
        cancel_url: SITE_URL + '/event.html?id=' + ev.id + '&canceled=1',
        'line_items[0][price_data][currency]': 'usd',
        'line_items[0][price_data][product_data][name]': ev.title + (loc && loc.name ? ' — ' + loc.name : ''),
        'line_items[0][price_data][unit_amount]': String(Math.round(ev.price_cents)),
        'line_items[0][quantity]': String(seats),
        'metadata[kind]': 'location_event',
        'metadata[event_id]': String(ev.id),
        'metadata[event_date_id]': ev.schedule_mode === 'sessions' && avail.chosenDate ? String(avail.chosenDate.id) : '',
        'metadata[location_id]': String(ev.location_id),
        'metadata[customer_id]': String(customer.id),
        'metadata[seats]': String(seats),
        'metadata[subtotal_cents]': String(fees.subtotalCents),
        'metadata[service_fee_cents]': String(fees.serviceFeeCents),
        'metadata[admin_fee_cents]': String(fees.adminFeeCents),
        'metadata[total_cents]': String(fees.totalCents)
      });

      if (fees.serviceFeeCents > 0) {
        params.append('line_items[1][price_data][currency]', 'usd');
        params.append('line_items[1][price_data][product_data][name]', 'Service Fee');
        params.append('line_items[1][price_data][unit_amount]', String(fees.serviceFeeCents));
        params.append('line_items[1][quantity]', '1');
      }

      if (customer.email || caller.email) {
        params.append('customer_email', customer.email || caller.email);
      }

      const locStripeAcct = loc && loc.stripe_account ? String(loc.stripe_account).trim() : '';
      if (locStripeAcct.startsWith('acct_')) {
        params.append('payment_intent_data[transfer_data][destination]', locStripeAcct);
        params.append('payment_intent_data[application_fee_amount]', String(fees.serviceFeeCents + fees.adminFeeCents));
      }

      const sRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + stripeKey,
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: params.toString()
      });
      const sData = await sRes.json().catch(() => ({}));
      if (!sRes.ok || !sData.url) {
        return json(400, { ok: false, error: (sData.error && sData.error.message) || 'Could not start Stripe checkout' });
      }
      return json(200, { ok: true, mode: 'checkout', checkoutUrl: sData.url, sessionId: sData.id, fees });
    }

    if (action === 'confirm_registration') {
      const sessionId = String(body.session_id || '').trim();
      if (!sessionId || !sessionId.startsWith('cs_')) return json(400, { ok: false, error: 'Invalid Stripe session_id' });

      const existing = await sb(ctx, 'event_registrations?stripe_session_id=eq.' + encodeURIComponent(sessionId) + '&limit=1');
      if (isMissingTable(existing)) return json(503, { ok: false, setupRequired: true, error: 'Classes & Events tables are not set up yet.' });
      if (existing.ok && Array.isArray(existing.data) && existing.data.length) {
        const reg = existing.data[0];
        const evRes = await sb(ctx, 'location_events?id=eq.' + encodeURIComponent(reg.event_id) + '&limit=1');
        const [ev] = evRes.ok && Array.isArray(evRes.data) && evRes.data.length ? await enrichEvents(ctx, evRes.data, true) : [null];
        return json(200, { ok: true, alreadyConfirmed: true, registration: reg, event: ev });
      }

      const stripeKey = process.env.STRIPE_SECRET_KEY;
      if (!stripeKey) return json(500, { ok: false, error: 'Stripe not configured' });

      const sRes = await fetch('https://api.stripe.com/v1/checkout/sessions/' + encodeURIComponent(sessionId), {
        headers: { Authorization: 'Bearer ' + stripeKey }
      });
      const session = await sRes.json().catch(() => ({}));
      if (!sRes.ok || session.error) return json(400, { ok: false, error: (session.error && session.error.message) || 'Unable to verify payment' });
      if (session.payment_status !== 'paid') return json(402, { ok: false, error: 'Payment not completed yet (' + (session.payment_status || 'unpaid') + ').' });

      const meta = session.metadata || {};
      const eventId = Number(meta.event_id);
      const customerId = Number(meta.customer_id);
      const eventDateId = meta.event_date_id ? Number(meta.event_date_id) : null;
      const seats = Math.max(1, Number(meta.seats) || 1);
      if (!eventId || !customerId) return json(400, { ok: false, error: 'Session metadata missing event or customer info' });

      const [evRes, custRes] = await Promise.all([
        sb(ctx, 'location_events?id=eq.' + encodeURIComponent(eventId) + '&limit=1'),
        sb(ctx, 'customers?id=eq.' + encodeURIComponent(customerId) + '&select=id,name,email,phone&limit=1')
      ]);
      if (!evRes.ok || !Array.isArray(evRes.data) || !evRes.data.length) return json(404, { ok: false, error: 'Event not found' });
      const ev = evRes.data[0];
      const customer = Array.isArray(custRes.data) && custRes.data[0] ? custRes.data[0] : {};
      const locRes = await sb(ctx, 'locations?id=eq.' + encodeURIComponent(ev.location_id) + '&select=id,name,address,phone,email&limit=1');
      const loc = Array.isArray(locRes.data) && locRes.data[0] ? locRes.data[0] : null;
      const avail = await computeAvailability(ctx, ev, eventDateId);
      const notifyDates = ev.schedule_mode === 'sessions' && avail.chosenDate ? [avail.chosenDate] : (avail.allDates || []);

      const fees = {
        subtotalCents: Number(meta.subtotal_cents) || (ev.price_cents * seats),
        serviceFeeCents: Number(meta.service_fee_cents) || 0,
        adminFeeCents: Number(meta.admin_fee_cents) || Math.round((ev.price_cents * seats) * ADMIN_FEE_RATE),
        totalCents: Number(meta.total_cents) || Number(session.amount_total) || 0
      };

      const ins = await sb(ctx, 'event_registrations', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({
          event_id: ev.id,
          event_date_id: eventDateId,
          location_id: ev.location_id,
          customer_id: customerId,
          customer_name: customer.name || (session.customer_details && session.customer_details.name) || null,
          customer_email: customer.email || session.customer_email || (session.customer_details && session.customer_details.email) || null,
          customer_phone: customer.phone || null,
          seats,
          subtotal_cents: fees.subtotalCents,
          service_fee_cents: fees.serviceFeeCents,
          admin_fee_cents: fees.adminFeeCents,
          total_cents: fees.totalCents,
          stripe_session_id: sessionId,
          status: 'paid'
        })
      });

      let reg = null;
      if (ins.ok && Array.isArray(ins.data) && ins.data.length) {
        reg = ins.data[0];
        await Promise.allSettled([
          sendRegistrationConfirmation(ev, loc, reg, notifyDates),
          recordAdminFeeLedgerSafe(ctx, ev, reg)
        ]);
      } else {
        const dup = await sb(ctx, 'event_registrations?stripe_session_id=eq.' + encodeURIComponent(sessionId) + '&limit=1');
        if (dup.ok && Array.isArray(dup.data) && dup.data.length) reg = dup.data[0];
        else return json(500, { ok: false, error: 'Payment received, but could not record registration.' });
      }

      const [enriched] = await enrichEvents(ctx, [ev], true);
      return json(200, { ok: true, registration: reg, event: enriched });
    }

    if (action === 'list_customer_registrations') {
      const caller = await verifyCaller(event, ctx);
      if (!caller.ok || caller.role !== 'customer' || !caller.customerId) {
        return json(401, { ok: false, error: 'Customer sign-in required' });
      }
      const res = await sb(ctx, 'event_registrations?customer_id=eq.' + encodeURIComponent(caller.customerId) + '&order=created_at.desc&limit=50');
      if (isMissingTable(res)) return json(200, { ok: true, setupRequired: true, registrations: [] });
      if (!res.ok) return json(500, { ok: false, error: 'Could not load registrations' });
      const regs = Array.isArray(res.data) ? res.data : [];
      if (!regs.length) return json(200, { ok: true, registrations: [] });

      const evIds = Array.from(new Set(regs.map(r => r.event_id))).join(',');
      const evRes = await sb(ctx, 'location_events?id=in.(' + evIds + ')');
      const enriched = evRes.ok && Array.isArray(evRes.data) ? await enrichEvents(ctx, evRes.data, true) : [];
      const evMap = {};
      enriched.forEach(e => { evMap[e.id] = e; });

      const out = regs.map(r => ({ ...r, event: evMap[r.event_id] || null }));
      return json(200, { ok: true, registrations: out });
    }

    if (action === 'list_roster') {
      const eventId = Number(body.event_id);
      if (!eventId || !Number.isFinite(eventId)) return json(400, { ok: false, error: 'Missing event_id' });
      const caller = await verifyCaller(event, ctx);
      if (!caller.ok) return json(caller.status, { ok: false, error: caller.error });
      const evRes = await sb(ctx, 'location_events?id=eq.' + encodeURIComponent(eventId) + '&limit=1');
      if (isMissingTable(evRes)) return json(200, { ok: true, setupRequired: true, roster: [] });
      if (!evRes.ok || !Array.isArray(evRes.data) || !evRes.data.length) return json(404, { ok: false, error: 'Event not found' });
      if (!canManageLocation(caller, evRes.data[0].location_id)) return json(403, { ok: false, error: 'Not authorized' });

      const rRes = await sb(ctx, 'event_registrations?event_id=eq.' + encodeURIComponent(eventId) + '&order=created_at.desc');
      return json(200, { ok: true, roster: Array.isArray(rRes.data) ? rRes.data : [] });
    }

    if (action === 'toggle_checkin') {
      const regId = Number(body.registration_id);
      if (!regId || !Number.isFinite(regId)) return json(400, { ok: false, error: 'Missing registration_id' });
      const caller = await verifyCaller(event, ctx);
      if (!caller.ok) return json(caller.status, { ok: false, error: caller.error });
      const rRes = await sb(ctx, 'event_registrations?id=eq.' + encodeURIComponent(regId) + '&limit=1');
      if (!rRes.ok || !Array.isArray(rRes.data) || !rRes.data.length) return json(404, { ok: false, error: 'Registration not found' });
      const reg = rRes.data[0];
      if (!canManageLocation(caller, reg.location_id)) return json(403, { ok: false, error: 'Not authorized' });

      const nextVal = reg.checked_in_at ? null : new Date().toISOString();
      await sb(ctx, 'event_registrations?id=eq.' + encodeURIComponent(regId), {
        method: 'PATCH',
        body: JSON.stringify({ checked_in_at: nextVal })
      });
      return json(200, { ok: true, checked_in_at: nextVal });
    }

    if (action === 'cancel_registration') {
      const regId = Number(body.registration_id);
      if (!regId || !Number.isFinite(regId)) return json(400, { ok: false, error: 'Missing registration_id' });
      const caller = await verifyCaller(event, ctx);
      if (!caller.ok) return json(caller.status, { ok: false, error: caller.error });
      const rRes = await sb(ctx, 'event_registrations?id=eq.' + encodeURIComponent(regId) + '&limit=1');
      if (!rRes.ok || !Array.isArray(rRes.data) || !rRes.data.length) return json(404, { ok: false, error: 'Registration not found' });
      const reg = rRes.data[0];
      if (!canManageLocation(caller, reg.location_id)) return json(403, { ok: false, error: 'Not authorized' });
      if (reg.status === 'cancelled' || reg.status === 'refunded') {
        return json(200, { ok: true, status: reg.status, alreadyCancelled: true });
      }

      let nextStatus = 'cancelled';
      let refundId = null;
      if (reg.status === 'paid' && reg.stripe_session_id && process.env.STRIPE_SECRET_KEY) {
        const stripeKey = process.env.STRIPE_SECRET_KEY;
        const sRes = await fetch('https://api.stripe.com/v1/checkout/sessions/' + encodeURIComponent(reg.stripe_session_id), {
          headers: { Authorization: 'Bearer ' + stripeKey }
        });
        const session = await sRes.json().catch(() => ({}));
        if (session.payment_intent) {
          const rfParams = new URLSearchParams({ payment_intent: String(session.payment_intent) });
          const rfRes = await fetch('https://api.stripe.com/v1/refunds', {
            method: 'POST',
            headers: { Authorization: 'Bearer ' + stripeKey, 'Content-Type': 'application/x-www-form-urlencoded' },
            body: rfParams.toString()
          });
          const rfData = await rfRes.json().catch(() => ({}));
          if (rfRes.ok && rfData.id) {
            nextStatus = 'refunded';
            refundId = rfData.id;
          }
        }
      }

      await sb(ctx, 'event_registrations?id=eq.' + encodeURIComponent(regId), {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus })
      });

      const evRes = await sb(ctx, 'location_events?id=eq.' + encodeURIComponent(reg.event_id) + '&limit=1');
      const ev = Array.isArray(evRes.data) && evRes.data[0] ? evRes.data[0] : { title: 'Class Event' };
      if (reg.customer_email) {
        await sendEmail(
          reg.customer_email,
          'Registration ' + (nextStatus === 'refunded' ? 'Refunded' : 'Cancelled') + ': ' + ev.title,
          '<p>Hi ' + esc(reg.customer_name || 'Friend') + ',</p><p>Your registration for <strong>' + esc(ev.title) + '</strong> has been ' + nextStatus + '.' +
            (nextStatus === 'refunded' ? ' Your card refund has been issued and typically appears within 5–10 business days.' : '') + '</p>',
          'Your registration for ' + ev.title + ' has been ' + nextStatus + '.'
        );
      }

      return json(200, { ok: true, status: nextStatus, refundId });
    }

    if (action === 'send_attendee_update') {
      const eventId = Number(body.event_id);
      const message = String(body.message || '').trim();
      if (!eventId || !message) return json(400, { ok: false, error: 'Event ID and message are required' });
      const caller = await verifyCaller(event, ctx);
      if (!caller.ok) return json(caller.status, { ok: false, error: caller.error });
      const evRes = await sb(ctx, 'location_events?id=eq.' + encodeURIComponent(eventId) + '&limit=1');
      if (!evRes.ok || !Array.isArray(evRes.data) || !evRes.data.length) return json(404, { ok: false, error: 'Event not found' });
      const ev = evRes.data[0];
      if (!canManageLocation(caller, ev.location_id)) return json(403, { ok: false, error: 'Not authorized' });

      const rRes = await sb(ctx, 'event_registrations?event_id=eq.' + encodeURIComponent(eventId) + '&status=in.(paid,confirmed)');
      const regs = Array.isArray(rRes.data) ? rRes.data : [];
      if (!regs.length) return json(200, { ok: true, sentEmail: 0, sentSms: 0, note: 'No active attendees to notify.' });

      let sentEmail = 0;
      let sentSms = 0;
      for (const r of regs) {
        if (r.customer_email) {
          const er = await sendEmail(
            r.customer_email,
            'Update for ' + ev.title,
            '<p>Hi ' + esc(r.customer_name || 'Friend') + ',</p><p>' + esc(message).replace(/\n/g, '<br>') + '</p><p><a href="' + SITE_URL + '/event.html?id=' + ev.id + '">View Event Details</a></p>',
            ev.title + ' update: ' + message + ' ' + SITE_URL + '/event.html?id=' + ev.id
          );
          if (er.ok) sentEmail++;
        }
        if (r.customer_phone) {
          const sr = await sendSms(r.customer_phone, ev.title + ': ' + message + ' (' + SITE_URL + '/event.html?id=' + ev.id + ')');
          if (sr.ok) sentSms++;
        }
      }
      return json(200, { ok: true, attendees: regs.length, sentEmail, sentSms });
    }

    if (action === 'notify_location_customers') {
      const eventId = Number(body.event_id);
      if (!eventId) return json(400, { ok: false, error: 'Missing event_id' });
      const caller = await verifyCaller(event, ctx);
      if (!caller.ok) return json(caller.status, { ok: false, error: caller.error });
      const evRes = await sb(ctx, 'location_events?id=eq.' + encodeURIComponent(eventId) + '&limit=1');
      if (!evRes.ok || !Array.isArray(evRes.data) || !evRes.data.length) return json(404, { ok: false, error: 'Event not found' });
      const [ev] = await enrichEvents(ctx, evRes.data, true);
      if (!canManageLocation(caller, ev.location_id)) return json(403, { ok: false, error: 'Not authorized' });

      const custRes = await sb(ctx, 'customers?select=id,name,email,phone,sms_offers&limit=250');
      const customers = Array.isArray(custRes.data) ? custRes.data : [];
      if (!customers.length) return json(200, { ok: true, sentEmail: 0, sentSms: 0, note: 'No customers found to notify.' });

      const schedule = formatScheduleSummary(ev, ev.dates);
      const priceLabel = ev.price_cents > 0 ? money(ev.price_cents) + ' per seat' : 'Free';
      const url = SITE_URL + '/event.html?id=' + ev.id;
      const customNote = String(body.note || '').trim();
      let sentEmail = 0;
      let sentSms = 0;

      for (const c of customers) {
        if (c.email && c.sms_offers !== false) {
          const er = await sendEmail(
            c.email,
            'New Class at ' + (ev.location ? ev.location.name : 'Farm Fresh Montana') + ': ' + ev.title,
            '<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto">' +
              '<h2 style="color:#1B4D3E">' + esc(ev.title) + '</h2>' +
              '<p><strong>Where:</strong> ' + esc(ev.location ? ev.location.name : 'Farmstead Location') + (ev.location && ev.location.address ? ' — ' + esc(ev.location.address) : '') + '</p>' +
              '<p><strong>When:</strong> ' + esc(schedule) + '</p>' +
              '<p><strong>Price:</strong> ' + esc(priceLabel) + (ev.seats_left != null ? ' · ' + ev.seats_left + ' spot(s) left' : '') + '</p>' +
              (customNote ? '<p>' + esc(customNote) + '</p>' : '') +
              (ev.description ? '<p>' + esc(ev.description) + '</p>' : '') +
              '<p><a href="' + url + '" style="display:inline-block;background:#1B4D3E;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:700">Reserve Your Spot</a></p>' +
              '<p style="font-size:12px;color:#666">Customer account required to register. Online registration is card-only.</p>' +
            '</div>',
            ev.title + ' at ' + (ev.location ? ev.location.name : 'Farm Fresh Montana') + ' (' + schedule + ', ' + priceLabel + '). Reserve your spot: ' + url
          );
          if (er.ok) sentEmail++;
        }
        if (c.phone && c.sms_offers === true) {
          const sr = await sendSms(
            c.phone,
            'Farm Fresh MT: ' + ev.title + ' at ' + (ev.location ? ev.location.name : 'our farmstead') + ' (' + schedule + '). Reserve your spot: ' + url
          );
          if (sr.ok) sentSms++;
        }
      }
      return json(200, { ok: true, sentEmail, sentSms });
    }

    return json(400, { ok: false, error: 'Unknown action: ' + action });
  } catch (e) {
    console.error('location-events error:', e);
    return json(500, { ok: false, error: e.message || 'Server error' });
  }
};
