// Farm Fresh Montana — switch between linked Producer and Location accounts (same login email).
// Verifies the caller's Supabase JWT, finds the active account with the same email in the
// target table, and mints a fresh role-scoped Supabase JWT. No SQL changes required.
const crypto = require('crypto');

const DEFAULT_SUPABASE_URL = 'https://hypkxnzjljqlryxsixyp.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh5cGt4bnpqbGpxbHJ5eHNpeHlwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU5NzQzODQsImV4cCI6MjExMTU1MDM4NH0.UOkq8cd-jbS5KqwSDgy4HLzcgeOSzYhFGrUGMgoyru0';
const ALLOWED_ROLES = new Set(['admin', 'producer', 'location', 'customer']);

const CORS_HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store'
};

function jsonResponse(statusCode, payload) {
  return {
    statusCode,
    headers: CORS_HEADERS,
    body: JSON.stringify(payload)
  };
}

function deriveCanonicalEmail(role, userId) {
  return `${role}-${String(userId)}@auth.farmfreshmt.internal`;
}

function deriveServerPassword(serviceKey, role, userId) {
  return crypto
    .createHmac('sha256', serviceKey)
    .update(`ffm-auth-v1:${role}:${String(userId)}`)
    .digest('base64url');
}

function buildAppMetadata(role, user, fallbackEmail) {
  const numId = Number(user.id);
  const idVal = Number.isFinite(numId) ? numId : user.id;
  return {
    ffm_role: role,
    ffm_email: (user.email || fallbackEmail || '').toLowerCase(),
    ffm_vendor_id: role === 'producer' ? idVal : null,
    ffm_location_id: role === 'location' ? idVal : null,
    ffm_customer_id: role === 'customer' ? idVal : null
  };
}

function metadataMatches(existing, expected) {
  if (!existing || typeof existing !== 'object') return false;
  return (
    existing.ffm_role === expected.ffm_role &&
    existing.ffm_vendor_id === expected.ffm_vendor_id &&
    existing.ffm_location_id === expected.ffm_location_id &&
    existing.ffm_customer_id === expected.ffm_customer_id &&
    existing.ffm_email === expected.ffm_email
  );
}

async function signInWithPassword(supabaseUrl, anonKey, email, password) {
  const res = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {
      apikey: anonKey,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ email, password })
  });
  let data = null;
  try {
    data = await res.json();
  } catch (_) {}
  return { ok: res.ok && Boolean(data && data.access_token), status: res.status, data };
}

async function upsertAuthUser(supabaseUrl, serviceKey, canonicalEmail, derivedPassword, appMetadata, userMetadata) {
  const adminHeaders = {
    apikey: serviceKey,
    'Content-Type': 'application/json'
  };
  if (!String(serviceKey).startsWith('sb_secret_')) {
    adminHeaders.Authorization = `Bearer ${serviceKey}`;
  }

  const createRes = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({
      email: canonicalEmail,
      password: derivedPassword,
      email_confirm: true,
      app_metadata: appMetadata,
      user_metadata: userMetadata
    })
  });

  if (createRes.ok) {
    return await createRes.json();
  }

  // If user already exists (typically 422), locate and update password + app_metadata
  let page = 1;
  let existing = null;
  while (page <= 10 && !existing) {
    const listRes = await fetch(
      `${supabaseUrl}/auth/v1/admin/users?page=${page}&per_page=1000`,
      { method: 'GET', headers: adminHeaders }
    );
    if (!listRes.ok) {
      throw new Error(`GoTrue admin list failed (${listRes.status})`);
    }
    const listData = await listRes.json();
    const users = Array.isArray(listData) ? listData : (listData && Array.isArray(listData.users) ? listData.users : []);
    existing = users.find(u => u && String(u.email || '').toLowerCase() === canonicalEmail) || null;
    if (existing || users.length < 1000) break;
    page += 1;
  }

  if (!existing || !existing.id) {
    let errText = '';
    try { errText = await createRes.text(); } catch (_) {}
    throw new Error(`GoTrue admin create failed (${createRes.status}): ${errText.slice(0, 160)}`);
  }

  const updateRes = await fetch(`${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(existing.id)}`, {
    method: 'PUT',
    headers: adminHeaders,
    body: JSON.stringify({
      password: derivedPassword,
      email_confirm: true,
      app_metadata: appMetadata,
      user_metadata: userMetadata
    })
  });

  if (!updateRes.ok) {
    throw new Error(`GoTrue admin update failed (${updateRes.status})`);
  }
  return await updateRes.json();
}

function serviceHeaders(serviceKey) {
  const h = { apikey: serviceKey, 'Content-Type': 'application/json' };
  if (!String(serviceKey).startsWith('sb_secret_')) h.Authorization = 'Bearer ' + serviceKey;
  return h;
}

function isInactiveRow(row) {
  if (!row) return true;
  if (row.active === false) return true;
  if (row.suspended === true) return true;
  return false;
}

// Find the row in vendors/locations whose email matches (case-insensitive, trimmed).
// Returns { row, active } or null. Never selects password_hash.
async function findAccountByEmail(supabaseUrl, serviceKey, table, email) {
  const want = String(email || '').trim().toLowerCase();
  if (!want || (table !== 'vendors' && table !== 'locations')) return null;
  const headers = serviceHeaders(serviceKey);
  const selects = ['id,name,email,active,suspended', 'id,name,email,active', 'id,name,email,suspended', 'id,name,email'];
  // ilike without wildcards is a case-insensitive exact match; escape LIKE wildcards in the email.
  const pattern = want.replace(/[\\%_]/g, m => '\\' + m);
  let rows = null;
  for (const sel of selects) {
    const url = supabaseUrl + '/rest/v1/' + table + '?select=' + sel +
      '&email=ilike.' + encodeURIComponent(pattern) + '&limit=20';
    const res = await fetch(url, { method: 'GET', headers });
    if (res.ok) {
      try { rows = await res.json(); } catch (_) { rows = null; }
      break;
    }
    if (res.status !== 400) return null;
  }
  if (!Array.isArray(rows)) {
    // Fallback: exact match on the lowercased email
    const res = await fetch(supabaseUrl + '/rest/v1/' + table + '?select=id,name,email&email=eq.' + encodeURIComponent(want) + '&limit=20', { method: 'GET', headers });
    if (!res.ok) return null;
    try { rows = await res.json(); } catch (_) { return null; }
  }
  if (!Array.isArray(rows)) return null;
  const matches = rows.filter(r => r && String(r.email || '').trim().toLowerCase() === want);
  if (!matches.length) return null;
  const active = matches.find(r => !isInactiveRow(r)) || null;
  return { row: active || matches[0], active: Boolean(active) };
}

async function buildLinkedRoles(supabaseUrl, serviceKey, role, user, email) {
  const linked = {
    has_producer: false,
    has_location: false,
    producer_id: null,
    producer_name: null,
    location_id: null,
    location_name: null
  };
  if (role !== 'producer' && role !== 'location') return linked;
  const lookupEmail = String((user && user.email) || email || '').trim().toLowerCase();
  if (role === 'producer') {
    linked.has_producer = true;
    linked.producer_id = user && user.id != null ? user.id : null;
    linked.producer_name = (user && user.name) || null;
  } else {
    linked.has_location = true;
    linked.location_id = user && user.id != null ? user.id : null;
    linked.location_name = (user && user.name) || null;
  }
  if (!serviceKey || !lookupEmail) return linked;
  try {
    const otherTable = role === 'producer' ? 'locations' : 'vendors';
    const found = await findAccountByEmail(supabaseUrl, serviceKey, otherTable, lookupEmail);
    if (found && found.active && found.row) {
      if (role === 'producer') {
        linked.has_location = true;
        linked.location_id = found.row.id;
        linked.location_name = found.row.name || null;
      } else {
        linked.has_producer = true;
        linked.producer_id = found.row.id;
        linked.producer_name = found.row.name || null;
      }
    }
  } catch (_) {}
  return linked;
}

function headerValue(headers, name) {
  if (!headers) return '';
  const lower = name.toLowerCase();
  for (const k of Object.keys(headers)) {
    if (k.toLowerCase() === lower) return String(headers[k] || '');
  }
  return '';
}

function safeUser(row, role, fallbackEmail) {
  const out = {
    id: row.id,
    name: row.name || '',
    email: row.email || fallbackEmail || '',
    role
  };
  if (row.phone != null) out.phone = row.phone;
  return out;
}

async function verifyCaller(supabaseUrl, anonKey, token) {
  const res = await fetch(supabaseUrl + '/auth/v1/user', {
    method: 'GET',
    headers: {
      apikey: anonKey,
      Authorization: 'Bearer ' + token
    }
  });
  if (!res.ok) return null;
  try {
    const data = await res.json();
    return data && data.id ? data : null;
  } catch (_) {
    return null;
  }
}

// Same canonical GoTrue upsert + password sign-in pattern as auth-login.js.
async function mintRoleSession(supabaseUrl, anonKey, serviceKey, role, row, email) {
  const canonicalEmail = deriveCanonicalEmail(role, row.id);
  const derivedPassword = deriveServerPassword(serviceKey, role, row.id);
  const appMetadata = buildAppMetadata(role, row, email);
  const userMetadata = {
    name: row.name || '',
    real_email: row.email || email,
    role
  };

  let tokenRes = await signInWithPassword(supabaseUrl, anonKey, canonicalEmail, derivedPassword);

  if (tokenRes.ok && tokenRes.data && tokenRes.data.user) {
    if (!metadataMatches(tokenRes.data.user.app_metadata, appMetadata)) {
      const h = serviceHeaders(serviceKey);
      await fetch(supabaseUrl + '/auth/v1/admin/users/' + encodeURIComponent(tokenRes.data.user.id), {
        method: 'PUT',
        headers: h,
        body: JSON.stringify({
          app_metadata: appMetadata,
          user_metadata: userMetadata
        })
      });
      tokenRes = await signInWithPassword(supabaseUrl, anonKey, canonicalEmail, derivedPassword);
    }
  } else {
    await upsertAuthUser(supabaseUrl, serviceKey, canonicalEmail, derivedPassword, appMetadata, userMetadata);
    tokenRes = await signInWithPassword(supabaseUrl, anonKey, canonicalEmail, derivedPassword);
  }

  if (!tokenRes.ok || !tokenRes.data || !tokenRes.data.access_token) {
    throw new Error('GoTrue token grant failed (' + tokenRes.status + ')');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const expiresAt = tokenRes.data.expires_at
    ? Number(tokenRes.data.expires_at)
    : nowSec + Number(tokenRes.data.expires_in || 3600);

  return {
    access_token: tokenRes.data.access_token,
    refresh_token: tokenRes.data.refresh_token || null,
    expires_at: expiresAt,
    token_type: tokenRes.data.token_type || 'bearer'
  };
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: CORS_HEADERS, body: '' };
  }
  if (event.httpMethod !== 'POST') {
    return jsonResponse(405, { ok: false, error: 'Method not allowed' });
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch (_) {
    return jsonResponse(400, { ok: false, error: 'Invalid JSON body' });
  }

  const authHeader = headerValue(event.headers, 'authorization');
  const m = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  const callerToken = m ? m[1].trim() : '';
  if (!callerToken) {
    return jsonResponse(401, { ok: false, error: 'Sign-in required' });
  }

  const action = String(body.action || '').trim().toLowerCase();
  const targetRole = String(body.target_role || '').trim().toLowerCase();
  if (action !== 'check' && targetRole !== 'producer' && targetRole !== 'location') {
    return jsonResponse(400, { ok: false, error: 'Invalid target role' });
  }

  const supabaseUrl = (process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  const anonKey = process.env.SUPABASE_ANON_KEY || DEFAULT_SUPABASE_ANON_KEY;

  try {
    const caller = await verifyCaller(supabaseUrl, anonKey, callerToken);
    if (!caller) {
      return jsonResponse(401, { ok: false, error: 'Session expired or invalid' });
    }
    const meta = caller.app_metadata || {};
    const currentRole = String(meta.ffm_role || '').trim().toLowerCase();
    if (currentRole !== 'producer' && currentRole !== 'location') {
      return jsonResponse(403, { ok: false, error: 'This account cannot switch roles' });
    }
    const email = String(meta.ffm_email || (caller.user_metadata && caller.user_metadata.real_email) || '').trim().toLowerCase();
    if (!email) {
      return jsonResponse(403, { ok: false, error: 'No linked account found for this role' });
    }
    if (!serviceKey) {
      return jsonResponse(503, { ok: false, error: 'Role switching is not available right now' });
    }

    if (action === 'check') {
      const currentTable = currentRole === 'producer' ? 'vendors' : 'locations';
      const current = await findAccountByEmail(supabaseUrl, serviceKey, currentTable, email);
      const linked = await buildLinkedRoles(
        supabaseUrl,
        serviceKey,
        currentRole,
        current && current.row ? current.row : { id: currentRole === 'producer' ? meta.ffm_vendor_id : meta.ffm_location_id, email },
        email
      );
      return jsonResponse(200, { ok: true, role: currentRole, linked_roles: linked });
    }

    const targetTable = targetRole === 'producer' ? 'vendors' : 'locations';
    const found = await findAccountByEmail(supabaseUrl, serviceKey, targetTable, email);
    if (!found || !found.active || !found.row) {
      return jsonResponse(403, { ok: false, error: 'No linked account found for this role' });
    }

    const row = found.row;
    const session = await mintRoleSession(supabaseUrl, anonKey, serviceKey, targetRole, row, email);
    const user = safeUser(row, targetRole, email);
    const linked = await buildLinkedRoles(supabaseUrl, serviceKey, targetRole, user, email);

    return jsonResponse(200, {
      ok: true,
      mode: 'jwt',
      role: targetRole,
      user,
      session,
      linked_roles: linked
    });
  } catch (err) {
    return jsonResponse(500, { ok: false, error: 'Role switch service error' });
  }
};
