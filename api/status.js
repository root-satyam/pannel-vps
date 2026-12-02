import { probe, resolveTarget } from './_lib/check.js';

// GET /api/status?url=https://you.ngrok-free.app
// Returns whether the panel is reachable, without ever exposing the agent key.
export default async function handler(req, res) {
  res.setHeader('cache-control', 'no-store');

  const target = resolveTarget(req.query?.url);
  const configuredUrl = String(process.env.PANEL_URL || '').replace(/\/$/, '');

  if (target.error) {
    return res.status(200).json({
      ok: false,
      configuredUrl,
      error: target.error,
      checkedAt: new Date().toISOString(),
    });
  }

  const result = await probe(target.origin);
  return res.status(200).json({
    ok: result.online,
    configuredUrl,
    origin: target.origin,
    ...result,
    checkedAt: new Date().toISOString(),
  });
}
