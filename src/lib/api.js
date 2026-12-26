// Browser-side API client. No secret ever lives here.
async function request(path, options = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), options.timeout || 25000);
  try {
    const res = await fetch(path, {
      method: options.method || 'GET',
      headers: options.body ? { 'content-type': 'application/json' } : undefined,
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: ctrl.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) {
      const err = new Error(data.error || `HTTP_${res.status}`);
      err.code = data.error || `HTTP_${res.status}`;
      err.status = res.status;
      throw err;
    }
    return data.data ?? data;
  } finally {
    clearTimeout(timer);
  }
}
export const apiGet = (path) => request(path);
export const apiPost = (path, body, opts = {}) => request(path, { method: 'POST', body, timeout: opts.timeout });
