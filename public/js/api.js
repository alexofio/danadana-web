// Calls to the Danadana player API (/danadana/api/*), served by the Bluetrain Portal behind this site's Worker.
// The sign-in token is kept on this device only.
const BASE = '/danadana/api';
const KEY = 'dd_token';

export function token() {
  try { return localStorage.getItem(KEY) || ''; } catch { return ''; }
}
export function setToken(v) {
  try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch {}
}

// Resolves with the answer, or throws an Error carrying .code (see i18n err_*) and .status.
export async function api(path, { method = 'GET', body, auth = true } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const t = token();
  if (auth && t) headers.Authorization = `Bearer ${t}`;
  let res;
  try {
    res = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw Object.assign(new Error('offline'), { code: 'offline', status: 0 });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) setToken('');
    throw Object.assign(new Error(data.error || 'error'), { code: data.code || 'server', status: res.status });
  }
  return data;
}
