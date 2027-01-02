# trakt-app

A Go monolith built on [Laravel for Go](https://laravel.com/go/docs), with Inertia, React, and PostgreSQL.

## Requirements

- Go 1.27 or later
- Node 24.15 or later (`nvm use` reads `.nvmrc`)
- PostgreSQL 17
- The `laravel` CLI, or use `go run . <command>` instead

## Setup

```sh
cp .env.example .env
laravel key:generate
npm ci
laravel migrate
laravel db:seed
npm run dev
```

Fill the `SEED_*` values in `.env` before `laravel db:seed`. It creates confirmed accounts that belong to no workspace, so signing in opens the onboarding, changes nothing when run again, and refuses to run unless `APP_ENV` is `local` or `testing`.

Without a local PostgreSQL, `docker compose up -d --wait` starts one on port 5433.

The application answers at http://localhost:8000. `laravel migrate` offers to create the database named in `DATABASE_URL`.

With `MAIL_MAILER=log`, emails are written to the application log and none is sent. Email is delivered by the queue: `npm run dev` runs a worker, and one started by hand needs `queue:work --queue=broadcasts,mail,default`. The maestro has a worker of its own, `queue:work --queue=ai`.

Live updates travel over WebSocket. Set the `REVERB_APP_*` values in `.env` (any values will do locally), and `npm run dev` also starts the server, `laravel reverb:start`, on port 8080. With `BROADCAST_CONNECTION=log` the application works without it, only without live updates.

Public sign-up is closed by default. Set `REGISTRATION_ENABLED=true` to open it: without it, `/register` answers 404 and the sign-in screen offers no account creation. Accounts that already exist are not affected.

## Database

| Task | Command |
| --- | --- |
| Apply migrations | `laravel migrate` |
| Seed | `laravel db:seed` |
| Rebuild a local database, **deleting all its data** | `laravel migrate:fresh --seed` |

Back up with `pg_dump -Fc -f trakt.dump "$DATABASE_URL"`. Restore into an empty database with `pg_restore --exit-on-error --no-owner -d <url> trakt.dump`. A backup counts only once it has been restored. The production schedule depends on where the application is deployed, which is not decided yet.

`/up` answers while the process runs. `/ready` also checks the database.

## Checks

```sh
gofmt -l .
go vet ./...
go test ./...
./scripts/check-go-coverage.sh
npm run check
npm run types:check
npm run test
npm run build
npm run test:e2e
```

`go test` uses numbered copies of the database named in `.env.testing` and never changes the development data. `npm run test:e2e` **empties** its own database, `trakt_e2e`; see [testing](docs/ai/testing-and-quality.md#verification-commands).

## Running it elsewhere

See the [runbook](docs/runbook.md). `compose.production.yaml` runs the web server, the workers, and the WebSocket server.

## Standards

[AGENTS.md](AGENTS.md) holds the rules every change follows. Decisions are recorded in [docs/adr](docs/adr).
