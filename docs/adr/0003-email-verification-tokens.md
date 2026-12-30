# ADR 0003: Email verification tokens

| | |
| --- | --- |
| Status | Accepted |
| Date | 2026-12-30 |

## Context

The framework verifies addresses with a signed link that `GET` consumes, for a signed-in user. Here an unconfirmed account gets no session, a link must work once, and requesting a new one must end the old one. Mail scanners also open links before people do.

## Decision

Keep our own tokens in `email_verification_tokens`.

| Concern | Decision |
| --- | --- |
| Token | 256 random bits. The database holds only its SHA-256 |
| Lifetime | 24 hours |
| One link at a time | One row per user, replaced when a new link is issued |
| Scanners | Opening the link changes nothing. A button posts the token |
| Single use | A conditional update spends it, so only one of two requests wins |
| Resend | At most one email a minute per account, enforced from the row, plus limits per network and per address |

Password reset is left to the framework, which already stores a signature of the token, expires it in 60 minutes, spends it once, and ends every session.

## Consequences

- The token travels in the path. The framework writes raw paths in its request and error lines, so `observability.Redact` masks both token paths in every log. A proxy's access log must do the same.
- Sign-up, resend, and password reset answer alike for known and unknown addresses. A known address still costs extra writes: a password link request took 3.8 ms for an account and 2.0 ms without one (medians of 40, local). The rate limits make so small a difference impractical to measure from outside.
- An audit row has no email, so an identity event is traced by user ID.
