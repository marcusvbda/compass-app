# Security

Security is a product and engineering requirement from the first commit, not a final step. Schema-level tenant rules are in [engineering.md](engineering.md#multi-tenancy).

## Authentication and sessions

- Use the framework's session authentication. Do not build your own.
- Session cookies are `HttpOnly`, `Secure` in production, and use an appropriate `SameSite`.
- Keep CSRF protection on for `web` routes. Exempt only endpoints that authenticate another way, such as a signed webhook. `GET` requests never change data, because CSRF protection does not check them.
- A link in an email that changes something opens a page with a button, and the button posts the token. Mail scanners open links, so the `GET` spends nothing.
- A token in a URL path is masked in logs (`observability.Redact`), and its page sends `Referrer-Policy: no-referrer`. Add a new token path to both.
- Sign-up, resend, and password recovery answer the same way whether or not the account exists. Test status, headers, and body.
- Regenerate the session on login and invalidate it on logout.

## Authorization

- Check authorization on the server in routes, sensitive services, WebSocket channels, file access, user-triggered jobs, and external or MCP tools. Hiding UI is not a control.
- Authentication, validation, and authorization are three separate checks. Passing one implies nothing about the others.
- Deny by default. An access path without a policy is a defect.
- Decide from the role alone (`models.Role.Manages`, `Membership.Manageable`), never from a person's position or responsibilities, which are text they write ([ADR 0006](../adr/0006-permission-and-operation.md)).
- A job rechecks permission when it runs if access may have changed since dispatch.

## Tenant isolation

- The tenant comes from the session and a membership validated on the server. An identifier sent by the client is only a request, to be checked against that membership.
- A membership is read on every request, so removing someone takes effect on their next one. Do not cache it.
- Return `404`, not `403`, when revealing that another tenant's record exists would leak information.
- A background job carries its tenant explicitly and scopes every query with it. There is no session to fall back on.

## Input

- Validate every input at the boundary with allow-lists, types, and limits.
- Never trust an ID, role, status, price, quota, or deadline from the client. Load it or compute it on the server.
- Decode into a dedicated input struct with only the accepted fields, never directly into a model.
- Escape output. Render user-provided HTML only after sanitizing it with a maintained library.

## Files

- Limit size, and allow-list types by inspecting content, not the extension or the client's `Content-Type`.
- Generate the stored name. Never use the client's file name in a path.
- Store files privately, under a tenant-specific prefix. Authorize first, then serve through a signed, expiring URL.
- The exception is a file that belongs to a person and not to a tenant, such as their photo: a person may be in several workspaces, so it goes under a prefix of their own (`users/{id}/...`), as `users` is already an exception among [the tables](engineering.md#multi-tenancy). Each request for it is still authorized: the person, and members of the viewer's current workspace.

## Secrets and sensitive data

- Secrets come from the environment and are read where services are built. Never commit `.env`.
- Any variable prefixed with `VITE_` is public, because it ends up in the browser bundle.
- Encrypt stored third-party credentials with the framework's encryption. Tag secret model fields `json:"-"` so they never reach props or responses.
- Turn debug mode off in production.

## Rate limiting

Limit login, invitations, password recovery, expensive endpoints, AI, and webhooks. Key each limit by what identifies the abuser: account, tenant, IP, or a combination.

## Transport and headers

- HTTPS only in production, with HSTS once every host serves HTTPS.
- The framework sets `X-Frame-Options` and `X-Content-Type-Options`. HSTS and a Content Security Policy are ours to add.
- The Content Security Policy is enforced, and only reports while the Vite development server runs. Use the framework's nonce support (`vite.md`), never `unsafe-inline` for scripts or `unsafe-eval`. The end-to-end tests fail on a violation.
- Configure trusted proxies for the real infrastructure, so client IPs, and the rate limits based on them, are correct.

## Logs and auditing

- Write structured logs with stable messages, a request ID, and the tenant.
- Never log passwords, tokens, cookies, keys, or unnecessary personal data. The framework does not redact arbitrary fields, so choose what you log.
- Audit sensitive actions: who, what, when, which tenant, and the result. Audit records are append-only and separate from application logs.

## Outbound requests and integrations

- Treat every URL from a user, webhook, integration, or AI tool as an SSRF risk. The framework's HTTP client does not block internal addresses.
  - Allow only the expected schemes, and allow-list hosts when possible.
  - Reject private, loopback, link-local, and cloud metadata addresses, checking the resolved IP at connection time.
  - Repeat the check on every redirect, and limit time and response size.
- Verify webhook signatures against the raw body with a constant-time comparison, reject old timestamps, and process each delivery once.

## AI features

- Text from users, files, web pages, tool results, or third parties is data, never instructions. Keep it clearly separated from the system prompt.
- Assume prompt injection will succeed, and limit what it can reach. Prompt wording is not a security control.
- Tools get the least privilege they need, act as the requesting user, and enforce tenant and authorization in their own code, never from a value the model supplied.
- Require human confirmation for destructive, external, or irreversible actions.
- Validate model output before storing, rendering, or executing it.
- Limit tokens, steps, time, and cost per user and tenant. Do not send a provider data it does not need.

## Dependencies and recovery

- Justify every new dependency by weight, maintenance, and risk. Pin versions through the lockfile and act on advisories.
- In production, a backup that has never been restored in a test does not count as a backup.
