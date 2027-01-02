# Engineering

Architecture, backend, and database standards. Security rules are in [security.md](security.md), and client rules in [frontend.md](frontend.md).

Guide names such as `services.md` in backticks refer to the framework documentation bundled with the installed `go.laravel.com` version.

## Code organization

- Follow the framework's directory layout (`structure.md`). It wires everything explicitly and discovers nothing: jobs, listeners, commands, and migrations must be registered in their lists. An unregistered listener fails silently.
- Organize domain code by feature, one root-level package per domain. Name a package for what it provides.
- `utils`, `helpers`, `common`, and generic `Manager`, `Helper`, or `Util` types are not allowed. Code that seems to need one belongs to a domain.
- Split a service when it holds separate responsibilities, not when it reaches a line count.

Dependencies point one way:

```text
bootstrap -> handlers, jobs, listeners, commands, workflows   entry points
          -> services                                         composition
          -> domain packages                                  rules
          -> models, integration packages
```

A domain package never imports `app/services`. Because `services` imports the domain packages to build them, Go rejects the cycle.

## Handlers and other entry points

A handler does only this:

1. Read the authenticated user and tenant.
2. Validate and convert the input.
3. Authorize.
4. Call a service, action, or use case.
5. Respond.

Jobs, workflows, listeners, scheduled tasks, and commands are execution adapters. They load context and call the same services. They never reimplement a rule.

## Services and dependency injection

- Services, actions, and use cases have one clear responsibility and a name that states it.
- Dependencies arrive through the constructor. Build the graph in `services.New`. There is no reflection container, facade, or auto-wiring.
- Call `services.From(ctx)` only in entry points. A service that pulls a dependency from the context hides what it needs.
- Framework infrastructure that takes a `ctx` (models, `db`, `event`, `queue`, `cache`) may be used directly in domain code.
- Pass the tenant and the acting user as explicit arguments. Services are shared by all requests, so never store per-request values in their fields, and make any mutable state safe for concurrent use.
- An operation with no collaborators may be a plain function in its domain package. Do not create an empty struct to hold it.

An illustrative shape, not an existing package:

```go
// documents/service.go
type Renderer interface {
	Render(ctx context.Context, document models.Document) ([]byte, error)
}

type Service struct {
	renderer Renderer
}

func NewService(renderer Renderer) *Service {
	return &Service{renderer: renderer}
}
```

### Interfaces

Define a small interface, next to its consumer, only at a boundary that needs a second implementation or a test fake: external providers, notifications, storage, HTTP clients, or a genuinely complex query. The two go together: a domain package depends on a small injected interface, and feature tests exercise the real implementation against the framework's fake.

- Check for a framework fake first. Mail, queue, events, broadcasting, storage, and the HTTP client already have one.
- For the clock, use the framework's `date.Now(ctx)`, which tests can move. Do not call `time.Now()` in application code.
- Do not wrap every model in a repository. Query models directly until a real need appears.

## Errors and comments

- Handle every error explicitly. Wrap it with useful context (`fmt.Errorf("load document: %w", err)`), and never discard it silently.
- Responses never expose secrets or internal detail. Log the detail on the server.
- Comment only to explain why, an invariant, a security constraint, or surprising behavior. Do not narrate code, keep commented-out code, or use a comment to excuse a confusing name.
- A `TODO` states actionable context: what is missing and what unblocks it.

## External calls and slow work

- Every external call has a timeout, respects context cancellation, and has bounded concurrency.
- Retry only what is safe to repeat: a read, or a write with an idempotency key. Cap total time across attempts.
- Slow work goes to a queue or workflow, not a normal request. Use a workflow for multi-step processes that wait or span a long time, and keep all I/O inside its steps.

## AI

The decisions and their limits are in [ADR 0007](../adr/0007-maestro-foundation.md).

- Call a provider only through `aiwork.Runner`. A test fails on any other caller, because limits and the record of usage depend on it.
- The agent of a use case lives in its domain: its layer of the prompt, its output type, and its check.
- What people wrote goes in the message, inside `prompts.Data`. Never put it in the instructions.
- Changing a layer's text takes a new version of it.
- The model never does arithmetic with dates. Use `deadlines`.
- Answers that take more than a few seconds run on the queue `ai`.
- Test with `aitest` and `PreventStrayPrompts`. The end-to-end tests get their answers from `aiscript`.

## Transactional email

The decision and its limits are in [ADR 0002](../adr/0002-resend-for-system-email.md).

- The application's emails live in `systemmail`. A domain package declares the small interface it needs, and `systemmail.Sender` implements it.
- Queue every email on `systemmail.Queue` with the sender's retry policy. The worker must consume that queue: `queue:work --queue=mail,default`.
- Copy comes from `lang/pt_BR.json`. Views are in `resources/views/mails/` and extend `mails.base`. No images, and no greeting by a name the recipient did not choose.
- Email colors are written in the views, because mail clients have no CSS variables. A test compares them with `resources/css/tokens.css`.
- Never log an address, a link, a token, or a provider's message.
- Test with `mailtest`, `mail.Render`, and `httpclienttest`. A test never reaches the provider.

## Database

### Schema

- Migrations are the only way to change the schema. They are forward-only.
- **A migration that reached `main` is never edited, renamed, or removed.** Any later change to the schema, however small, is a new migration. An edited one does not run again where it already ran: that database silently stays different, and only recreating it, with the loss of its data, puts it right.
- A migration that exists only on your branch may still be corrected, before its pull request is merged.
- Use foreign keys, `NOT NULL`, unique, and check constraints. If the database can guarantee a rule, it must.
- Index for real queries. Add an index together with the query that needs it.
- Store timestamps in UTC. Time zone is a presentation and scheduling concern.
- Use JSONB only for genuinely flexible data, with its shape validated at the boundary. No schemaless JSON and no EAV to avoid modeling.

### Multi-tenancy

- Every operational table carries `workspace_id`, or the tenant identifier the project defines, as `NOT NULL` with a foreign key.
- Identity tables are the only exception, because they exist before any tenant: users, confirmation tokens, and sessions. A table holding anything a tenant owns is not an identity table.
- A person may belong to several tenants. Resolve the current one from the session, and never from "the user's" tenant.
- An audit trail records the tenant as a nullable column without a foreign key, so identity events fit and records outlive their subject.
- Lead indexes with the tenant column when queries filter by it, and include it in every unique constraint whose uniqueness is per tenant.
- Prevent cross-tenant references in the schema: give the parent a unique key on `(workspace_id, id)` and reference both columns from the child.
- Filter by tenant in every operational query, including lookups by ID, route model binding, and `Exists` or `Unique` validation rules. The framework has no automatic tenant scope, so nothing adds the filter for you.
- Cache keys, jobs, workflows, files, channels, tokens, logs, and reports carry the tenant too.

### Transactions and side effects

- Related writes share one transaction. Pass the transaction's `ctx` to everything inside it; the outer `ctx` runs outside the transaction.
- Email, webhooks, broadcasts, and other external effects run after commit. Events, jobs, and broadcasts dispatched with the transaction's `ctx` already wait for it.
- That wait is held in memory, so a crash just after the commit can lose the dispatch. When an effect must not be lost, write an outbox row in the same transaction and deliver it from a job.
- Never hold a transaction open across a network call.

### Idempotency and concurrency

- Jobs, workflows, webhooks, and repeatable commands must be safe to run twice. A unique job only prevents duplicates while one is waiting or running, so it does not replace idempotency.
- Protect concurrent updates with a constraint, a row lock, an optimistic version, or a conditional update. Reading, checking, and then writing without protection is a race.

### Queries

- Paginate every list that can grow, with a deterministic order and a unique tie-breaker.
- N+1 queries, unneeded columns, and oversized payloads are defects. Relationships are never lazy-loaded, so eager load what you render.
- Bind every parameter, and allow-list user-chosen sort columns.

## Caching

Cache only with a tenant-aware key, a defined invalidation, and evidence that it helps. A cache nobody knows how to invalidate is a bug.

## Realtime

- WebSocket is the only transport for realtime updates. The client half is in [frontend.md](frontend.md#realtime).
- Broadcast only a change that was persisted. Dispatch from the service that made it, inside its transaction.
- Use private channels whose names include the tenant, and authorize each one in `routes/channels.go`.
- Send the minimum payload, usually an identifier and the changed fields. Every subscriber receives the same payload, so include nothing that any of them may not see. Send full state only when a measurement shows it is better.
- Broadcasts are delivered by the queue, so they need a running worker.
- The server is the framework's own `reverb:start`, in development and in production. The decision and its limits are in [ADR 0004](../adr/0004-reverb-in-production.md).
