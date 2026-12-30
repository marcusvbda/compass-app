# ADR 0002: Resend for system email

| | |
| --- | --- |
| Status | Accepted. Sending domain, sender, and reply-to addresses are still open |
| Date | 2026-12-30 |

## Context

Sign-up and password recovery depend on email. The messages carry single-use tokens, must survive a provider outage, and must never leave a developer's machine by accident.

## Decision

Send through Resend, using the framework's built-in transport, from the framework's queue.

| Concern | Decision |
| --- | --- |
| Out of the request | Queued on the `mail` queue |
| Retry | 6 attempts, waiting 10 s, 1 min, 10 min, 30 min, and 1 h. A permanent `4xx` stops at once |
| Idempotency | The framework sends the email's ID as `Idempotency-Key`, unchanged across retries. Resend remembers it for 24 hours, longer than the retry window |
| Timeout | 30 s, built into the transport |
| Token safety | The queue stores the email encrypted. A wrapper around the transport drops the provider's message from rejections, so it reaches neither logs nor `failed_jobs` |
| Accidents | The application refuses to start with real delivery in local or testing without `MAIL_ALLOW_REAL_DELIVERY=true`, with the log mailer anywhere else, or in staging without `MAIL_RECIPIENT_ALLOWLIST` |

No second HTTP client and no provider SDK. Changing provider means changing the transport.

## Consequences

- **A crash between a commit and the queue insert loses one email.** The user can request it again, so there is no outbox. The first email that cannot be requested again needs one.
- **A failure is logged without the email's type or the user.** The framework's failure event carries only the job's ID, attempt, and error. The type and user are logged when the email is queued, and `failed_jobs` keeps the job.
- **Emails do not greet by name.** A sign-up form's name is chosen by whoever fills it, and the message may reach someone else's address.
- **No webhooks.** Bounces and complaints are visible only in Resend. Extension point: `POST /webhooks/resend`, with a signature check and one processing per delivery.
