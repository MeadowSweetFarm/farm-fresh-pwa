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

  const role = String(body.role || '').trim().toLowerCase();
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');

  if (!ALLOWED_ROLES.has(role)) {
    return jsonResponse(400, { ok: false, error: 'Invalid role' });
  }
  if (!email || !password) {
    return jsonResponse(400, { ok: false, error: 'Email and password are required' });
  }

  const supabaseUrl = (process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  const anonKey = process.env.SUPABASE_ANON_KEY || DEFAULT_SUPABASE_ANON_KEY;

  try {
    // 1. Verify credentials against verify_ffm_login RPC
    const rpcKey = anonKey;
    const rpcRes = await fetch(`${supabaseUrl}/rest/v1/rpc/verify_ffm_login`, {
      method: 'POST',
      headers: {
        apikey: rpcKey,
        Authorization: `Bearer ${rpcKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        p_role: role,
        p_email: email,
        p_password: password
      })
    });

    let rpcData = null;
    try {
      rpcData = await rpcRes.json();
    } catch (_) {}

    if (!rpcRes.ok || !rpcData || !rpcData.ok || !rpcData.user) {
      return jsonResponse(401, {
        ok: false,
        error: (rpcData && (rpcData.error || rpcData.message)) || 'Invalid credentials'
      });
    }

    const verifiedUser = rpcData.user;

    // 2. If SUPABASE_SERVICE_KEY is not configured yet, return graceful rpc-only fallback
    if (!serviceKey) {
      const linkedNoKey = await buildLinkedRoles(supabaseUrl, '', role, verifiedUser, email);
      return jsonResponse(200, {
        ok: true,
        mode: 'rpc-only',
        user: verifiedUser,
        session: null,
        linked_roles: linkedNoKey,
        warning: 'SUPABASE_SERVICE_KEY not configured on Netlify'
      });
    }

    // 3. Issue a real Supabase-signed JWT via GoTrue Admin + Password Grant
    const canonicalEmail = deriveCanonicalEmail(role, verifiedUser.id);
    const derivedPassword = deriveServerPassword(serviceKey, role, verifiedUser.id);
    const appMetadata = buildAppMetadata(role, verifiedUser, email);
    const userMetadata = {
      name: verifiedUser.name || '',
      real_email: verifiedUser.email || email,
      role
    };

    try {
      // Fast path: sign in directly if auth.users record already exists
      let tokenRes = await signInWithPassword(supabaseUrl, anonKey, canonicalEmail, derivedPassword);

      if (tokenRes.ok && tokenRes.data && tokenRes.data.user) {
        if (!metadataMatches(tokenRes.data.user.app_metadata, appMetadata)) {
          await fetch(`${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(tokenRes.data.user.id)}`, {
            method: 'PUT',
            headers: {
              apikey: serviceKey,
              Authorization: `Bearer ${serviceKey}`,
              'Content-Type': 'application/json'
            },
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
        throw new Error(`GoTrue token grant failed (${tokenRes.status})`);
      }

      const nowSec = Math.floor(Date.now() / 1000);
      const expiresAt = tokenRes.data.expires_at
        ? Number(tokenRes.data.expires_at)
        : nowSec + Number(tokenRes.data.expires_in || 3600);

      const linkedRoles = await buildLinkedRoles(supabaseUrl, serviceKey, role, verifiedUser, email);

      return jsonResponse(200, {
        ok: true,
        mode: 'jwt',
        user: verifiedUser,
        linked_roles: linkedRoles,
        session: {
          access_token: tokenRes.data.access_token,
          refresh_token: tokenRes.data.refresh_token || null,
          expires_at: expiresAt,
          token_type: tokenRes.data.token_type || 'bearer'
        }
      });
    } catch (jwtErr) {
      // Zero-downtime fallback if GoTrue is misconfigured before RLS enforcement
      return jsonResponse(200, {
        ok: true,
        mode: 'rpc-only',
        user: verifiedUser,
        session: null,
        linked_roles: await buildLinkedRoles(supabaseUrl, serviceKey, role, verifiedUser, email),
        warning: `JWT issuance unavailable: ${jwtErr.message}`
      });
    }
  } catch (err) {
    return jsonResponse(500, { ok: false, error: 'Authentication service error' });
  }
};
