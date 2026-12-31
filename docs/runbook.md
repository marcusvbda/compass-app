# Runbook

How to run the application outside a developer's machine. The deploy target is not decided yet, so this describes what any host must provide.

## Processes

| Process | Command | Notes |
| --- | --- | --- |
| Web | `./app serve` | `/up` for liveness, `/ready` also checks the database |
| Worker | `./app queue:work --queue=broadcasts,mail,default --sleep=1` | Restart it on every release. Without it no email leaves and no live update is sent |
| WebSocket | Managed, not on this host | See [Live updates](#live-updates) |

Build with `npm run build`, then `go build -o app .`. Ship the binary with the `public/` directory.

## Release

1. Back up the database.
2. Build.
3. Run `./app migrate --force`. Migrations are forward-only and only add, so the previous build keeps working.
4. Replace the web process, then the worker.
5. Check `/ready`, sign in, and request a password link to an address you own.

To roll back, redeploy the previous build. Do not undo migrations.

## Environment

Start from `.env.example`. In production these differ:

| Variable | Value |
| --- | --- |
| `APP_ENV` | `production` |
| `APP_DEBUG` | `false` |
| `APP_KEY` | From `key:generate`, kept in the host's secrets. Changing it signs everyone out |
| `APP_URL` | The public `https` address. Email links are built from it |
| `SESSION_SECURE_COOKIE` | `true` |
| `REGISTRATION_ENABLED` | Leave unset or `false` to keep public sign-up closed. `true` opens it, and takes effect on restart |
| `SESSION_COOKIE` | A fixed name, so renaming the application does not sign everyone out |
| `MAIL_MAILER` | `resend` |
| `MAIL_FROM_ADDRESS`, `MAIL_REPLY_TO` | Addresses on the verified domain |
| `RESEND_API_KEY` | A sending-only key of this environment |
| `BROADCAST_CONNECTION` | `reverb`, or `log` to run without live updates |
| `REVERB_APP_ID`, `REVERB_APP_KEY`, `REVERB_APP_SECRET`, `REVERB_HOST`, `REVERB_PORT` | From the WebSocket service |
| `REVERB_SCHEME` | `https` |

`SEED_*` values do not belong in production.

Once the host is chosen, list its proxy in `m.TrustedProxies` in `bootstrap/app.go`. Without it, the rate limits count the proxy as every visitor and links may be built with `http`.

## Proxy

A proxy in front of the application must do what the framework does not:

- **HTTPS**, redirecting HTTP. Add HSTS for every host once all of them serve HTTPS.
- **Compression** of HTML, JavaScript, CSS, JSON, and SVG. It is required: without it the first page is three times larger and misses its budget.
- **Masked access logs.** `/email/verify/{token}`, `/reset-password/{token}`, and `/invitations/{token}` carry a secret, and the reset link also carries the address in its query. Never log them as typed.

With Caddy, for example:

```caddyfile
app.example.com {
	encode zstd gzip
	log {
		format filter {
			request>uri regexp `(/email/verify/|/reset-password/|/invitations/)[^?]+(\?.*)?` `${1}[token]`
			request>headers delete
		}
	}
	reverse_proxy 127.0.0.1:8000
}
```

Request a reset link and open it, then read the proxy's log and confirm that neither the token nor the address is there.

## Live updates

The `reverb:start` server that ships with the framework is for development only. In production, use managed Reverb on Laravel Cloud, or another service that speaks the Pusher protocol.

The browser reads `VITE_REVERB_APP_KEY`, `VITE_REVERB_HOST`, `VITE_REVERB_PORT`, and `VITE_REVERB_SCHEME` **at build time**, so set them before `npm run build`. The application secret never gets a `VITE_` name.

Without the service the application still works: the screen that follows a new workspace moves on by itself after ten seconds, and reloading a page shows the current state.

## Email

Before the first real message:

1. Add a dedicated subdomain in Resend, such as `mail.<domain>`.
2. Create the DKIM and SPF records exactly as Resend shows them, without a proxy.
3. Wait for "verified". It usually takes minutes and may take 72 hours.
4. Add DMARC with `p=none` and a report address. Tighten to `quarantine` and later `reject` after clean reports.
5. Turn off open and click tracking, which would rewrite links that carry tokens.
6. Create one sending-only key per environment.
7. Send to Gmail and Outlook and confirm that SPF, DKIM, and DMARC pass.

A message that fails every retry stays in `failed_jobs`. Fix the cause, then run `./app queue:retry`.

## Backup and restore

```sh
pg_dump -Fc -f trakt.dump "$DATABASE_URL"
pg_restore --exit-on-error --no-owner -d <empty database url> trakt.dump
```

After a restore, compare row counts and confirm that `audit_events` still refuses an update.

| Drill | Result |
| --- | --- |
| 2026-12-30, local PostgreSQL 17, end-to-end test data | Row counts matched and the audit trail stayed append-only |

The production schedule, retention, and off-site copy are decided with the host. A production backup counts only once it has been restored.
