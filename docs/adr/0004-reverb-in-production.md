# ADR 0004: The framework's own Reverb in production

| | |
| --- | --- |
| Status | Accepted |
| Date | 2026-12-31 |

## Context

Live updates need a WebSocket server. The framework ships one, `reverb:start`, inside the application's binary. Its guide (`websockets.md`) presents it as a development server and recommends the managed service of Laravel Cloud for production.

## Decision

Run `reverb:start` in production, as a process of its own beside the web server and the worker. No third-party package and no WebSocket server of ours.

- It is the same binary, so there is nothing else to build, version, or patch.
- It speaks the Pusher protocol, as Laravel Echo and the application already do.
- One team's worth of connections is far below what a single process holds.

## Limits

The guide's warning is about these, and they are accepted for now:

- **One process.** Connections and channels live in its memory. A second replica would split the people between two servers that do not know of each other, so it is never scaled.
- **A restart drops every connection.** Browsers reconnect by themselves, and each screen reads its data again when they do.
- **An event sent while it is down is retried by the queue for a few seconds**, and then lost. Nothing depends on an event alone: the database has the change, and the server refuses a removed person whether or not their screen heard about it.

## Consequences

If one process stops being enough, move to a service compatible with the Pusher protocol by changing `REVERB_*` and `VITE_REVERB_*`, and building again. The application's code stays the same.
