# phonevps-dashboard

A static dashboard for a **PhoneVPS panel that runs on your PC behind ngrok**.
Deploy it to Vercel with a single `git push`.

What it does:

- shows whether the panel is online (status, HTTP code, latency),
- shows the tunnel URL the panel reports about itself,
- builds the `curl …/agent/connect.sh …` command for a phone, with your agent key,
- exposes `/api/keepalive` for an external pinger so the tunnel stays warm,
- lets you paste a **new** ngrok URL in the page — no redeploy when the URL changes.

What it does **not** do: host the panel. Vercel functions cannot run a WebSocket
server, spawn PTYs, or keep `data/devices.json` on disk. The panel keeps running on
your PC (`npm start`), this dashboard just watches and links to it.

## Deploy (that is all you have to do)

```bash
cd panel-dashboard
git init
git add .
git commit -m "PhoneVPS dashboard"
git branch -M main
git remote add origin https://github.com/<you>/phonevps-dashboard.git
git push -u origin main
```

Then in Vercel: **Add New → Project → Import** the repo → **Deploy**. No build
step, no framework preset, no dependencies.

Optional environment variable (Project → Settings → Environment Variables):

| Variable | Purpose |
|----------|---------|
| `PANEL_URL` | prefills the panel address, e.g. `https://your-name.ngrok-free.app` |
| `PANEL_ALLOWED_HOSTS` | comma-separated extra hostnames the API may probe (non-ngrok setups) |

Without `PANEL_URL` the page simply asks you to paste the address once; it is
saved in `localStorage`, so changing the ngrok URL never needs a redeploy.

## Keeping the service awake

`vercel.json` schedules `/api/keepalive` once a day (the Hobby plan limit). For a
useful 3–5 minute interval, point a free pinger at `https://<your-app>.vercel.app/api/keepalive`:

- **cron-job.org** — free, 1-minute granularity,
- **UptimeRobot** — free 5-minute checks,
- any other uptime monitor.

Each ping probes the panel, which keeps the ngrok tunnel and the panel warm. This
does **not** stop your PC from sleeping — set Windows power settings to never sleep
if you need the panel reachable around the clock.

## Local test

```bash
node dev-server.mjs          # http://127.0.0.1:3000
```

To probe a panel running on the same machine, start it with an allow-listed host:

```bash
PANEL_URL=http://127.0.0.1:8090 PANEL_ALLOWED_HOSTS=127.0.0.1 node dev-server.mjs
```

## Files

```
panel-dashboard/
├── api/
│   ├── _lib/check.js     shared: URL validation + probe of /api/host
│   ├── keepalive.js      GET /api/keepalive  (pinger / cron target)
│   └── status.js         GET /api/status?url=… (dashboard data)
├── public/
│   ├── index.html
│   ├── app.js
│   └── styles.css
├── dev-server.mjs        local Vercel emulation
├── vercel.json
├── .env.example
└── package.json
```

## Security notes

- The agent key never leaves the browser: it is stored in `localStorage`, never
  sent to `/api/status`, and `/api/host` responses are stripped of it.
- The probe only contacts ngrok hosts (or hostnames you allow-list), so the
  function cannot be abused as an open proxy or to reach internal addresses.
