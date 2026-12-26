/**
 * Farm Fresh Montana — Shared Supabase Auth (JWT) Session & Fetch Bridge
 *
 * - Exchanges role credentials via /.netlify/functions/auth-login for a signed Supabase JWT
 * - Automatically upgrades Supabase /rest/v1/* and /storage/v1/* requests from the public
 *   anon key to Authorization: Bearer <access_token> while keeping apikey: <anon_key>
 * - Automatically refreshes tokens within 120 seconds of expiry and retries once on HTTP 401
 */
(function (global) {
  'use strict';

  var SUPABASE_URL = 'https://hypkxnzjljqlryxsixyp.supabase.co';
  var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh5cGt4bnpqbGpxbHJ5eHNpeHlwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU5NzQzODQsImV4cCI6MjExMTU1MDM4NH0.UOkq8cd-jbS5KqwSDgy4HLzcgeOSzYhFGrUGMgoyru0';
  var STORAGE_KEY = 'ffm_auth_session';
  var AUTH_ENDPOINT = '/.netlify/functions/auth-login';
  var SWITCH_ENDPOINT = '/.netlify/functions/auth-switch';
  var REFRESH_BUFFER_SEC = 120;

  var nativeFetch = global.fetch.bind(global);
  var refreshInFlight = null;

  function nowSec() {
    return Math.floor(Date.now() / 1000);
  }

  function decodeJwtExp(token) {
    try {
      var parts = String(token || '').split('.');
      if (parts.length < 2) return 0;
      var b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      var payload = JSON.parse(atob(b64));
      return Number(payload.exp || 0);
    } catch (_) {
      return 0;
    }
  }

  function getSession() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || !parsed.access_token) return null;
      return parsed;
    } catch (_) {
      return null;
    }
  }

  function setSession(session, role, user, linkedRoles) {
    if (!session || !session.access_token) {
      clearSession();
      return null;
    }
    var previous = getSession();
    var exp = Number(session.expires_at || 0) || decodeJwtExp(session.access_token) || (nowSec() + 3600);
    var record = {
      access_token: session.access_token,
      refresh_token: session.refresh_token || null,
      expires_at: exp,
      token_type: session.token_type || 'bearer',
      role: role || (user && user.role) || null,
      user: user || null
    };
    // linkedRoles: undefined = keep the stored linked_roles (silent refresh),
    // null = clear, object = replace.
    var lr = linkedRoles;
    if (lr === undefined && previous && previous.linked_roles &&
        (!record.role || !previous.role || previous.role === record.role)) {
      lr = previous.linked_roles;
    }
    if (lr && typeof lr === 'object') record.linked_roles = lr;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
    } catch (_) {}
    return record;
  }

  function clearSession() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (_) {}
  }

  function logout() {
    clearSession();
    var legacyKeys = [
      'ffm_user',
      'ffm_admin',
      'ffm_vendor_id',
      'ffm_vendor_email',
      'producer',
      'ffm_location_id',
      'location_id',
      'ffm_location_name',
      'ffm_customer_id',
      'ffm_customer',
      'customer'
    ];
    for (var i = 0; i < legacyKeys.length; i++) {
      try { localStorage.removeItem(legacyKeys[i]); } catch (_) {}
    }
  }

  function getAccessToken() {
    var s = getSession();
    if (!s || !s.access_token) return null;
    if (s.expires_at && s.expires_at <= nowSec()) return null;
    return s.access_token;
  }

  function isJwtActive() {
    var s = getSession();
    if (!s || !s.access_token) return false;
    if (s.expires_at && s.expires_at <= nowSec() && !s.refresh_token) return false;
    return true;
  }

  async function refreshSession() {
    var current = getSession();
    if (!current || !current.refresh_token) {
      return null;
    }
    if (refreshInFlight) {
      return refreshInFlight;
    }

    refreshInFlight = (async function () {
      try {
        var res = await nativeFetch(SUPABASE_URL + '/auth/v1/token?grant_type=refresh_token', {
          method: 'POST',
          headers: {
            apikey: SUPABASE_ANON_KEY,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ refresh_token: current.refresh_token })
        });
        if (!res.ok) {
          if (res.status === 400 || res.status === 401) {
            clearSession();
          }
          return null;
        }
        var data = await res.json();
        if (!data || !data.access_token) {
          clearSession();
          return null;
        }
        var updated = setSession(
          {
            access_token: data.access_token,
            refresh_token: data.refresh_token || current.refresh_token,
            expires_at: data.expires_at || (nowSec() + Number(data.expires_in || 3600)),
            token_type: data.token_type || 'bearer'
          },
          current.role,
          current.user
        );
        return updated ? updated.access_token : null;
      } catch (_) {
        return null;
      } finally {
        refreshInFlight = null;
      }
    })();

    return refreshInFlight;
  }

  async function ensureFreshToken() {
    var s = getSession();
    if (!s || !s.access_token) return null;
    if (s.expires_at && s.expires_at - nowSec() <= REFRESH_BUFFER_SEC) {
      var refreshed = await refreshSession();
      if (refreshed) return refreshed;
      if (s.expires_at > nowSec()) return s.access_token;
      return null;
    }
    return s.access_token;
  }

  async function loginViaRpcFallback(role, email, password) {
    var res = await nativeFetch(SUPABASE_URL + '/rest/v1/rpc/verify_ffm_login', {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: 'Bearer ' + SUPABASE_ANON_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        p_role: role,
        p_email: email,
        p_password: password
      })
    });
    var data = null;
    try { data = await res.json(); } catch (_) {}
    if (!res.ok || !data || !data.ok || !data.user) {
      return { ok: false, error: (data && (data.error || data.message)) || 'Invalid credentials' };
    }
    clearSession();
    return { ok: true, mode: 'rpc-fallback', user: data.user, session: null };
  }

  async function login(role, email, password) {
    var normRole = String(role || '').trim().toLowerCase();
    var normEmail = String(email || '').trim().toLowerCase();
    var pw = String(password || '');

    if (!normRole || !normEmail || !pw) {
      return { ok: false, error: 'Role, email, and password are required' };
    }

    try {
      var res = await nativeFetch(AUTH_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: normRole, email: normEmail, password: pw })
      });

      // Fallback only when the Netlify function endpoint is unreachable (e.g. local static preview)
      if (res.status === 404 || res.status === 502 || res.status === 503 || res.status === 504) {
        return await loginViaRpcFallback(normRole, normEmail, pw);
      }

      var data = null;
      try { data = await res.json(); } catch (_) {}

      if (!res.ok || !data || !data.ok || !data.user) {
        return {
          ok: false,
          error: (data && (data.error || data.message)) || 'Invalid credentials'
        };
      }

      if (data.session && data.session.access_token) {
        setSession(data.session, normRole, data.user, data.linked_roles && typeof data.linked_roles === 'object' ? data.linked_roles : null);
      } else {
        clearSession();
      }

      return data;
    } catch (_) {
      // Network error (e.g. file:// or offline dev server without Netlify Functions)
      return await loginViaRpcFallback(normRole, normEmail, pw);
    }
  }

  function isSupabaseDataRequest(urlStr) {
    if (!urlStr || typeof urlStr !== 'string') return false;
    if (urlStr.indexOf(SUPABASE_URL + '/rest/v1/') === 0) {
      if (urlStr.indexOf('/rest/v1/rpc/verify_ffm_login') !== -1) return false;
      return true;
    }
    if (urlStr.indexOf(SUPABASE_URL + '/storage/v1/') === 0) {
      return true;
    }
    return false;
  }

  function cloneHeaders(input, init) {
    var headers = new Headers();
    if (typeof Request !== 'undefined' && input instanceof Request) {
      input.headers.forEach(function (v, k) { headers.set(k, v); });
    }
    if (init && init.headers) {
      var extra = new Headers(init.headers);
      extra.forEach(function (v, k) { headers.set(k, v); });
    }
    return headers;
  }

  function shouldUpgradeAuth(headers) {
    var auth = headers.get('Authorization') || '';
    if (!auth) return headers.has('apikey');
    return auth === 'Bearer ' + SUPABASE_ANON_KEY;
  }

  if (!global.__ffmAuthFetchWrapped) {
    global.__ffmAuthFetchWrapped = true;
    global.fetch = async function (input, init) {
      var urlStr = typeof input === 'string'
        ? input
        : (input && typeof input.url === 'string' ? input.url : '');

      var isNetlifyFn = urlStr.indexOf('/.netlify/functions/') === 0 || urlStr.indexOf(global.location.origin + '/.netlify/functions/') === 0;
      if (!isSupabaseDataRequest(urlStr) && !isNetlifyFn) {
        return nativeFetch(input, init);
      }

      if (isNetlifyFn) {
        var fnHeaders = cloneHeaders(input, init);
        if (!fnHeaders.has('Authorization')) {
          var fnToken = await ensureFreshToken();
          if (fnToken) {
            fnHeaders.set('Authorization', 'Bearer ' + fnToken);
            return nativeFetch(input, Object.assign({}, init || {}, { headers: fnHeaders }));
          }
        }
        return nativeFetch(input, init);
      }

      var headers = cloneHeaders(input, init);
      if (!shouldUpgradeAuth(headers)) {
        return nativeFetch(input, init);
      }

      var token = await ensureFreshToken();
      if (!token) {
        return nativeFetch(input, init);
      }

      if (!headers.has('apikey')) {
        headers.set('apikey', SUPABASE_ANON_KEY);
      }
      headers.set('Authorization', 'Bearer ' + token);

      var nextInit = Object.assign({}, init || {}, { headers: headers });
      var response = await nativeFetch(input, nextInit);

      if (response.status === 401) {
        var refreshed = await refreshSession();
        if (refreshed && refreshed !== token) {
          var retryHeaders = new Headers(headers);
          retryHeaders.set('Authorization', 'Bearer ' + refreshed);
          var retryInit = Object.assign({}, init || {}, { headers: retryHeaders });
          return nativeFetch(input, retryInit);
        }
      }

      return response;
    };
  }


  function sessionRole(s) {
    if (!s) return '';
    var r = s.role || (s.user && s.user.role) || '';
    return String(r).trim().toLowerCase();
  }

  function rehydrateLocationKeys(s) {
    if (!s || sessionRole(s) !== 'location') return;
    var u = s.user || {};
    var id = u.id != null ? u.id : (u.location_id != null ? u.location_id : null);
    try {
      if (id != null && String(id) !== '') {
        localStorage.setItem('ffm_location_id', String(id));
        localStorage.setItem('location_id', String(id));
      }
      if (u.name && !localStorage.getItem('ffm_location_name')) {
        localStorage.setItem('ffm_location_name', String(u.name));
      }
    } catch (_) {}
  }

  // Restore a saved role session, silently refreshing an expired access token
  // with the stored Supabase refresh token. Returns the session only when a
  // usable access token is available; otherwise null (never throws).
  async function tryRestoreRoleSession(expectedRole) {
    var want = String(expectedRole || '').trim().toLowerCase();
    var s = getSession();
    if (!s || !want || sessionRole(s) !== want) return null;
    if (!isJwtActive()) {
      // Expired and no refresh token: stale, clear so nothing can loop on it.
      clearSession();
      return null;
    }
    var token = null;
    try {
      token = await ensureFreshToken();
    } catch (_) {
      token = null;
    }
    if (!token) {
      // ensureFreshToken already clears the session when Supabase rejects the
      // refresh token (400/401). A network failure leaves it in place for later,
      // but we still return null so the caller does not redirect.
      return null;
    }
    var fresh = getSession();
    if (!fresh || sessionRole(fresh) !== want) return null;
    if (want === 'location') rehydrateLocationKeys(fresh);
    return fresh;
  }

  function rehydrateProducerKeys(s) {
    if (!s || sessionRole(s) !== 'producer') return;
    var u = s.user || {};
    try {
      if (u.id != null && String(u.id) !== '') localStorage.setItem('ffm_vendor_id', String(u.id));
      if (u.email) localStorage.setItem('ffm_vendor_email', String(u.email));
      localStorage.setItem('producer', JSON.stringify(u));
      localStorage.setItem('ffm_user', JSON.stringify({ id: u.id, name: u.name, email: u.email, role: 'producer' }));
    } catch (_) {}
  }

  function removeKeys(keys) {
    for (var i = 0; i < keys.length; i++) {
      try { localStorage.removeItem(keys[i]); } catch (_) {}
    }
  }

  function storeLinkedRoles(linked) {
    var s = getSession();
    if (!s || !linked || typeof linked !== 'object') return;
    s.linked_roles = linked;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(s)); } catch (_) {}
  }

  function isDual(linked) {
    return Boolean(linked && linked.has_producer === true && linked.has_location === true);
  }

  async function postSwitch(payload) {
    var token = await ensureFreshToken();
    if (!token) return { ok: false, status: 401, error: 'Your session has expired. Please sign in again.' };
    var res;
    try {
      res = await nativeFetch(SWITCH_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify(payload)
      });
    } catch (_) {
      return { ok: false, status: 0, error: 'Could not reach the server. Check your connection and try again.' };
    }
    var data = null;
    try { data = await res.json(); } catch (_) {}
    if (!res.ok || !data || !data.ok) {
      return { ok: false, status: res.status, error: (data && data.error) || 'Could not switch right now. Please try again.' };
    }
    return { ok: true, status: res.status, data: data };
  }

  // Read-only: returns linked_roles for the signed-in producer/location session.
  // Uses the stored value when present; otherwise asks auth-switch (action=check)
  // so sessions created before linked_roles existed still learn about a linked account.
  async function checkLinkedRoles(force) {
    var s = getSession();
    if (!s) return null;
    var role = sessionRole(s);
    if (role !== 'producer' && role !== 'location') return null;
    if (s.linked_roles && !force) return s.linked_roles;
    var r = await postSwitch({ action: 'check' });
    if (!r.ok || !r.data.linked_roles) return s.linked_roles || null;
    storeLinkedRoles(r.data.linked_roles);
    return r.data.linked_roles;
  }

  // One-tap switch to the linked Producer or Location account. Never logs out on failure.
  async function switchRole(targetRole) {
    var target = String(targetRole || '').trim().toLowerCase();
    if (target !== 'producer' && target !== 'location') return { ok: false, error: 'Invalid role' };
    var before = getSession();
    if (!before) return { ok: false, error: 'Please sign in again.' };
    if (sessionRole(before) === target) {
      return { ok: true, role: target, unchanged: true, redirect: target === 'producer' ? 'producer.html' : 'location-admin.html' };
    }
    var r = await postSwitch({ target_role: target });
    if (!r.ok) return { ok: false, error: r.error };
    var data = r.data;
    if (!data.session || !data.session.access_token || !data.user) {
      return { ok: false, error: 'Could not switch right now. Please try again.' };
    }
    var u = data.user;
    setSession(data.session, target, u, data.linked_roles && typeof data.linked_roles === 'object' ? data.linked_roles : null);
    try {
      if (target === 'location') {
        removeKeys(['ffm_vendor_id', 'ffm_vendor_email', 'producer']);
        localStorage.setItem('ffm_location_id', String(u.id));
        localStorage.setItem('location_id', String(u.id));
        localStorage.setItem('ffm_location_name', u.name || '');
      } else {
        removeKeys(['ffm_location_id', 'location_id', 'ffm_location_name']);
        localStorage.setItem('ffm_vendor_id', String(u.id));
        localStorage.setItem('ffm_vendor_email', u.email || '');
        localStorage.setItem('producer', JSON.stringify(u));
      }
      localStorage.setItem('ffm_user', JSON.stringify({ id: u.id, name: u.name, email: u.email, role: target }));
    } catch (_) {}
    return { ok: true, role: target, user: u, linked_roles: data.linked_roles || null, redirect: target === 'producer' ? 'producer.html' : 'location-admin.html' };
  }

  // Home Screen launch: Location sessions go to Location Admin (GB-61 behavior);
  // a Producer session that is a dual Producer + Location account (last used Producer)
  // goes to the Producer dashboard. Single-role producers are left unchanged.
  async function tryRestoreLastWorkspace() {
    var s = getSession();
    if (!s) return null;
    var role = sessionRole(s);
    if (role === 'location') {
      var loc = await tryRestoreRoleSession('location');
      return loc ? { role: 'location', session: loc, url: 'location-admin.html' } : null;
    }
    if (role === 'producer') {
      var linked = s.linked_roles || null;
      if (!linked) {
        // Only worth a network check when the token can be refreshed/used.
        if (!isJwtActive()) return null;
        try { linked = await checkLinkedRoles(); } catch (_) { linked = null; }
      }
      if (!linked || linked.has_location !== true) return null;
      var prod = await tryRestoreRoleSession('producer');
      if (!prod) return null;
      if (!localStorage.getItem('ffm_vendor_id')) rehydrateProducerKeys(prod);
      return { role: 'producer', session: prod, url: 'producer.html' };
    }
    return null;
  }

  // Synchronous hint for the pre-paint "hide page" step on launch pages.
  function launchTargetHint() {
    var s = getSession();
    if (!s || !isJwtActive()) return null;
    var role = sessionRole(s);
    if (role === 'location') return 'location-admin.html';
    if (role === 'producer' && s.linked_roles && s.linked_roles.has_location === true) return 'producer.html';
    return null;
  }

  global.FFMAuth = {
    login: login,
    logout: logout,
    getSession: getSession,
    getAccessToken: getAccessToken,
    ensureFreshToken: ensureFreshToken,
    refreshSession: refreshSession,
    isJwtActive: isJwtActive,
    clearSession: clearSession,
    tryRestoreRoleSession: tryRestoreRoleSession,
    tryRestoreLastWorkspace: tryRestoreLastWorkspace,
    launchTargetHint: launchTargetHint,
    switchRole: switchRole,
    checkLinkedRoles: checkLinkedRoles,
    isDualAccount: function () { var s = getSession(); return Boolean(s && isDual(s.linked_roles)); }
  };
})(window);
