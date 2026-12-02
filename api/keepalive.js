import { probe, resolveTarget } from './_lib/check.js';

// GET /api/keepalive
// Point an external pinger (cron-job.org, UptimeRobot, uptime-kuma, another
// Vercel cron) at this URL every few minutes: each hit refreshes the same probe
// the dashboard uses, which keeps the tunnel and the panel warm.
export default async function handler(req, res) {
  res.setHeader('cache-control', 'no-store');

  const target = resolveTarget();

  if (target.error) {
    return res.status(200).json({ ok: false, error: target.error, at: new Date().toISOString() });
  }

  const result = await probe(target.origin);
  return res.status(200).json({
    ok: result.online,
    status: result.status,
    ms: result.ms,
    error: result.error || null,
    at: new Date().toISOString(),
  });
}
