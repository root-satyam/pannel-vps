// Shared probe logic for the dashboard API. Files inside /api/_lib are not
// routed by Vercel, so this module is only ever imported by the functions.

const NGROK_SUFFIXES = [
  '.ngrok-free.app',
  '.ngrok-free.dev',
  '.ngrok.app',
  '.ngrok.dev',
  '.ngrok.io',
];

const PRIVATE = /^(10\.|127\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[01])\.)/;

function allowList() {
  return (process.env.PANEL_ALLOWED_HOSTS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

// Turn a user-supplied panel address into a safe origin we are willing to call.
// Only ngrok hosts (plus explicitly allow-listed ones) are probed, so the
// serverless function cannot be used to reach arbitrary or internal addresses.
export function resolveTarget(raw) {
  const input = String(raw || '').trim() || String(process.env.PANEL_URL || '').trim();
  if (!input) {
    return { error: 'No panel URL yet — paste your ngrok URL above (or set PANEL_URL in Vercel).' };
  }

  let url;
  try {
    url = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
  } catch {
    return { error: 'That does not look like a URL.' };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { error: 'Only http:// and https:// panel addresses are supported.' };
  }

  const host = url.hostname.toLowerCase();
  const allowed = allowList();
  const isNgrok = NGROK_SUFFIXES.some((suffix) => host.endsWith(suffix));
  if (!isNgrok && !allowed.includes(host)) {
    return {
      error: `${host} is not an ngrok address. Add it to PANEL_ALLOWED_HOSTS if you trust it.`,
    };
  }
  // Allow-listing is the explicit opt-in for loopback/private hosts (local dev).
  if (!allowed.includes(host) && PRIVATE.test(host)) {
    return { error: `${host} is a private address; Vercel cannot reach it.` };
  }

  return { origin: url.origin };
}

// Ask the panel for /api/host. 401/302 means "up, but wants the password",
// which is still a healthy panel.
export async function probe(origin, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const started = Date.now();

  try {
    const res = await fetch(`${origin}/api/host`, {
      redirect: 'manual',
      signal: controller.signal,
      headers: {
        // Avoid ngrok's browser interstitial, which would report a fake 200 page.
        'user-agent': 'PhoneVPS-Dashboard/1.0',
        accept: 'application/json',
      },
    });

    const ms = Date.now() - started;
    let tunnel = null;
    let hostname = null;
    let bind = null;
    let isPublic = null;
    const type = res.headers.get('content-type') || '';
    if (type.includes('application/json')) {
      try {
        const body = await res.json();
        // Never echo the agent key (or the LAN list) back to the browser.
        tunnel = typeof body?.url === 'string' ? body.url : null;
        hostname = typeof body?.hostname === 'string' ? body.hostname : null;
        bind = typeof body?.bind === 'string' ? body.bind : null;
        isPublic = typeof body?.public === 'boolean' ? body.public : null;
      } catch {
        /* not JSON — fine */
      }
    }

    // A dead ngrok URL answers 404 "tunnel not found"; a stopped panel answers
    // 502/503 through the tunnel. Neither is "online".
    const status = res.status;
    const authRequired = status === 401 || status === 403 || (status >= 300 && status < 400);
    let online = status < 400 || status === 401 || status === 403;
    let error = null;
    if (status === 404) {
      online = false;
      error = 'ngrok has no tunnel at this address — the URL probably expired';
    } else if (status >= 500) {
      online = false;
      error = `The panel answered HTTP ${status} — it may be stopped`;
    }

    return { online, status, authRequired, tunnel, hostname, bind, isPublic, ms, error };
  } catch (err) {
    const ms = Date.now() - started;
    const timedOut = err?.name === 'AbortError';
    return {
      online: false,
      status: 0,
      ms,
      error: timedOut ? `No answer within ${timeoutMs / 1000}s` : 'Could not reach the panel',
    };
  } finally {
    clearTimeout(timer);
  }
}
