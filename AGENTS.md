# Agent Instructions

Canonical instructions for every coding agent in this repository. This file holds the rules no agent may break; the linked guides hold the detail.

These files contain engineering standards only. Product behavior and business rules belong in product documentation, never here.

## Read before you work

| When you touch | Read |
| --- | --- |
| Go code, services, database, jobs, realtime events | [docs/ai/engineering.md](docs/ai/engineering.md) |
| Anything under `resources/`, UI, client state, copy | [docs/ai/frontend.md](docs/ai/frontend.md) |
| Auth, tenant data, input, uploads, logs, integrations, AI features | [docs/ai/security.md](docs/ai/security.md) |
| Any change, before you hand it off | [docs/ai/testing-and-quality.md](docs/ai/testing-and-quality.md) |

## Stack

- One Go monolith built on **Laravel for Go** (`go.laravel.com`). It is not Laravel PHP, not Laravel for Rust, and not a PHP application with a separate Go service.
- Inertia, React 19 with the React Compiler, TypeScript, Tailwind CSS, and Vite, on the latest stable versions compatible with the installed framework.
- PostgreSQL in production.
- React Query for server state, Zustand for client UI state only.
- Zod for every form's validation, in addition to server validation.
- Motion (`motion/react`), dnd-kit, Lucide, and Radix Primitives under our own visual components. Menus and popovers are UI SDK under Liquid Glass ([ADR 0005](docs/adr/0005-liquid-glass.md)).
- WebSocket for realtime.

The framework is in beta and its API changes between releases. Read the guides bundled with the installed version before using an API: `go list -m -f '{{.Dir}}/docs' go.laravel.com` prints their location once `go.mod` exists. Never infer an API from Laravel PHP or from memory.

## Project layout

- `bootstrap/app.go`: options, routes, middleware, drivers, migrations, seeders, commands, listeners, jobs, and services.
- `routes/`: `web.go` and `channels.go`.
- `handlers/`: one package per resource. `models/`: database models. `services/`: the service graph.
- `commands/`, `jobs/`, `listeners/`: entry points, each with a list that registers them.
- `database/`: migrations, seeders, and factories. `lang/`: backend dictionaries.
- `resources/js/`: `pages/`, `i18n/`, `types/`, and `test/`. Tests never live under `pages/`, which is bundled.
- `tests/feature/`: HTTP and feature tests built with `tests.New(t)`.

Commands are listed in [docs/ai/testing-and-quality.md](docs/ai/testing-and-quality.md#verification-commands). Run application commands with `laravel <command>`, or `go run . <command>` without the CLI.

Name handler functions after resource actions (`Index`, `Show`, `Create`, `Store`, `Edit`, `Update`, `Destroy`). An operation that fits none of them gets its own handler package.

Framework skills are in `.agents/skills/`. Read the one for the area you touch, and where it disagrees with this file, this file wins.

## Code language

- Everything in the codebase is in English: files, folders, packages, types, functions, variables, props, hooks, components, tables, columns, API fields, events, query keys, environment variables, test names, comments, and these instruction files.
- pt-BR is the primary dictionary and exists only for text the user sees. Portuguese never appears in a code identifier.
- Translation keys are semantic and in English: `auth.login.submit`, not `entrar` and not a full sentence.
- Exceptions: values inside the pt-BR dictionary, content typed by users, and approved proper names or placeholders.

## Rules you may not break

1. **Tenant isolation.** Every operational query, cache key, job, file, channel, and log is scoped to a tenant validated on the server. An unscoped operational query is a defect.
2. **Server-side authorization.** Check it on every protected path. Hiding a button is not security.
3. **Secrets stay out** of code, frontend bundles, logs, documentation, and error messages.
4. **Thin handlers.** Business rules live in domain services with constructor-injected dependencies, never in handlers, jobs, listeners, or commands.
5. **The database enforces what it can.** Related writes share a transaction; external effects happen after commit; repeatable work is idempotent.
6. **No polling for realtime.** No `refetchInterval`, no Inertia `usePoll`, no timers that refetch.
7. **React Query owns API access.** Reads use queries. Every POST, PUT, PATCH, and DELETE uses a mutation and blocks the affected control while pending.
8. **No hardcoded user-visible text**, in the frontend or the backend.
9. **No false completion.** No dead buttons, placeholder features, or fake success states. Until the release, the one exception is what the [registry of unfinished items](docs/ai/frontend.md#what-is-not-implemented-yet) lists, and `npm run check:release` fails while it lists anything.
10. **Critical rules ship with tests**, whatever the average coverage is.

## Project overrides of framework defaults

Laravel for Go's guides, and the skills its application skeleton ships in `.agents/skills/`, recommend some patterns this project does not use. **This project's rules win.**

| Framework default | This project |
| --- | --- |
| Domain code may call `services.From(ctx)` | Entry points only; domain services receive dependencies through constructors |
| Shared operations in one flat `actions/` package | Operations live in their domain package |
| Inertia `<Form>`, `useForm`, or `router.post` for writes | React Query mutations |
| `usePoll` to keep a page fresh | WebSocket through live props or Echo |
| A migration may be edited until it runs in a shared environment | One that reached `main` is never edited: [add another](docs/ai/engineering.md#schema) |
| English sentences as translation keys | Semantic English keys, except for messages the framework itself owns |

## How to work

1. Inspect the relevant code, siblings, and configuration before changing anything.
2. Understand the scope and stay inside it.
3. Make the smallest correct change. No unrelated refactors.
4. Add no dependency without justifying its weight, maintenance, and risk.
5. Never weaken security, tenant isolation, tests, or a standard to finish sooner.
6. Review your full diff before handing off.
7. Report what changed, what you verified and how, and what is pending. Never claim a check you did not run.
8. If a rule blocks the solution, stop and explain the conflict. Do not work around it silently.

Work is finished only when it meets the [definition of done](docs/ai/testing-and-quality.md#definition-of-done).

## Maintaining these files

- Each rule has one home. Link to it instead of repeating it.
- `.agents/skills/` comes from the framework skeleton. Do not edit it to change a project rule.
- Never document a command, path, or API that does not exist as if it did.
