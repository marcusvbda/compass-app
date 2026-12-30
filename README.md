# compass-app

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
npm run dev
```

The application answers at http://localhost:8000. `laravel migrate` offers to create the database named in `DATABASE_URL`.

With `MAIL_MAILER=log`, emails are written to the application log and none is sent.

## Checks

```sh
gofmt -l .
go vet ./...
go test ./...
npm run check
npm run types:check
npm run test
npm run build
```

`go test` uses numbered copies of the database named in `.env.testing` and never changes the development data.

## Standards

[AGENTS.md](AGENTS.md) holds the rules every change follows. Decisions are recorded in [docs/adr](docs/adr).
