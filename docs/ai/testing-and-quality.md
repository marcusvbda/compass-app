# Testing and Quality

## Testing strategy

Test in proportion to risk. Do not chase 100% coverage.

| Scope | Initial target |
| --- | --- |
| Backend domain and service packages | 80% |
| Critical frontend components and hooks | 70% |

- A critical rule without a test does not ship, even when the average is high.
- Generated code, bootstrap, and configuration may be excluded, but only explicitly in the coverage configuration.

### What to test

- Domain services: rules, limits, and failures.
- Authorization: guest, forbidden user, and allowed user.
- Tenant isolation: a second tenant can neither read, change, nor reference the first tenant's data.
- HTTP and Inertia features: response, validation errors, and persisted state.
- PostgreSQL behavior that matters: constraints, transactions, locks, and complex queries. Use a real PostgreSQL database, not SQLite or a mocked query builder.
- Jobs and workflows: success, failure, retry, and running twice.
- WebSocket: channel authorization, and the broadcast's channel and payload.
- Critical components: loading, error, and pending states, and blocked double submission.
- A few end-to-end golden paths.

Do not test the framework itself.

### Determinism

- Fake external services. A test never reaches the network.
- Control time through the framework's test clock when it matters.
- Build data with clear factories. Never assert a hardcoded auto-increment ID.
- Never sleep or poll to wait for the system. Call the job or listener directly, or wait on an explicit signal.
- A flaky test is a bug. Fix its cause instead of adding a retry.
- A bug fix includes a test that fails without it.

## Verification commands

**This repository has no application code yet**: there is no `go.mod`, `package.json`, CI, or script, so none of the commands below can run here today.

The official Laravel for Go skeleton (checked at framework v0.7.0) provides these. When the application is added, confirm each one against the real `package.json` and `go.mod`, then delete this notice.

| Check | Skeleton command |
| --- | --- |
| Go tests | `go test ./...` |
| Go tests with the race detector | `go test -race ./...` |
| Go formatting | `gofmt -l .` to check, `gofmt -w .` to fix |
| Go vet | `go vet ./...` |
| TypeScript types | `npm run types:check` |
| Frontend lint and formatting | `npm run check` to check, `npm run check:fix` to fix |
| Frontend build | `npm run build` |

The skeleton includes no frontend test runner, end-to-end tool, coverage gate, or CI workflow. Document each command here when it is added.

Run every check relevant to your change before handing off. If one cannot run, say so and why.

## Performance budgets

Measure performance; do not presume it. These are **initial targets to validate**, not measured results. Replace them with real baselines when the application can be measured.

| Metric | Initial target |
| --- | --- |
| Largest Contentful Paint, p75 | 2.5 s or less |
| Interaction to Next Paint, p75 | 200 ms or less |
| Cumulative Layout Shift, p75 | 0.1 or less |
| Ordinary read request on the server, p95 | 300 ms or less |
| Ordinary write request on the server, p95 | 500 ms or less |
| Initial JavaScript, compressed | 250 KB or less |
| Interface animation | 60 fps on a mid-range phone |

A performance claim, or an optimization that adds complexity, needs a before and after measurement.

## Reviewing your diff

Read the whole diff as a reviewer would, and check for:

- changes outside the scope, leftover debug code, or commented-out code;
- a missing tenant filter, authorization check, or validation;
- an unhandled error, or an external effect inside a transaction;
- duplicated components, queries, or rules;
- hardcoded text, or Portuguese in an identifier;
- secrets or personal data.

## Definition of done

Work is done only when it:

- [ ] solves the agreed problem;
- [ ] respects tenant isolation, authorization, and security;
- [ ] has tests in proportion to its risk;
- [ ] uses WebSocket, without polling, for anything realtime;
- [ ] uses React Query correctly, with mutations for writes and blocked, loading controls while pending;
- [ ] is responsive, accessible, and fluid;
- [ ] uses the pt-BR dictionary, with no hardcoded visible text;
- [ ] handles loading, empty, error, success, and permission denied;
- [ ] introduces no obvious performance problem;
- [ ] has enough logging and auditing to operate and investigate it;
- [ ] passes formatting, lint or vet, type checks, and tests;
- [ ] meets a premium standard: finished, consistent, and polished.
