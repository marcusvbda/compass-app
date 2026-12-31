# ADR 0005: Liquid Glass for what opens over the page

| | |
| --- | --- |
| Status | Accepted |
| Date | 2026-12-31 |

## Context

Menus, confirmations, and toasts open over the page. The product's visual language for them is [Liquid Glass UI](https://liquidglass.onemorethink.dev): the control and what comes out of it are one body of glass. The toast already used it.

## Decision

Keep its code in `resources/js/components/liquid-glass/`, copied from its registry and not edited beyond what its README lists, on top of `@ui-sdk/react` for behaviour (keyboard, focus, roles).

- Screens use it only through `components/ui/Menu`, `components/ui/ConfirmPopover`, and `lib/notify.ts`, so that it can be replaced in those places.
- `@ui-sdk/core` and `@ui-sdk/react` are pinned to exactly `0.1.0-beta.13`: a beta may change its API in any release.
- The glass is downloaded on demand, after the first paint. The button is there from the start, at its final size, and keeps a press made before the glass arrives.
- The buttons that open it keep the system's look: our styles hide the glass they would wear at rest.
- A toast arrives with the kit's own effect: the page leans in towards it and a ripple runs out, for about a second. It does not play under reduced motion or without WebGL2.

## Content Security Policy

Its `<style>` elements carry the response's nonce. The policy is not loosened for it. An update must keep that change, or the end-to-end tests fail on a violation.

## Weight

Measured on 2026-12-31, compressed. None of it is in the initial JavaScript, which stays under the [budget](../ai/testing-and-quality.md#performance-budgets).

| Loaded on demand | Size |
| --- | --- |
| Toast alone, which was the case before menus used the glass | 105 KB |
| Person menu, on every signed-in screen after the first paint | 115 KB |
| Menus, confirmation, and toast together | 146 KB |

## Limits

- **It is made to be dark.** The page declares `data-theme="dark"`. Without it, the fallback without a GPU is a white panel under light text.
- **It takes the colour of what it is drawn in.** A button painted in its own colour gives that colour to the whole popup, so a coloured control draws the glass in a bare layer of its own, as `RemoveBadge` does.
- **Without WebGL2, or with a slow GPU,** menus and popovers are plain frosted panels. Behaviour is the same.
- **It cannot be seen in a headless browser without a GPU.** A change to what opens must be looked at with the GPU on.

## Consequences

To leave it, rewrite `Menu`, `ConfirmPopover`, and `Toaster` over another library, then delete the folder and the two `@ui-sdk` packages. The screens stay the same. The page transition of the onboarding (`glass-sweep.ts`) is separate and has its own hook.
