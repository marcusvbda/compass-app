# Liquid Glass

Third-party code, copied from the registry of [Liquid Glass UI](https://liquidglass.onemorethink.dev)
(`/r/toast.json` and `/r/sweep.json`, 2026-12-31; `glass-popup.tsx`, `glass-popover.tsx` and `glass-dropdown-menu.tsx`
from commit `64e8148` of its repository). MIT, see `LICENSE`. Its look depends on its exact
constants, so do not reformat, refactor, or tune these files. Screens never import them: use `components/ui/Menu`,
`components/ui/ConfirmPopover`, `lib/notify.ts` and `features/onboarding/useSweptIn.ts`.

The linter, the formatter, the coverage report, and the standards test leave this folder out.

## Changes to carry over when updating

- `glass-layer.tsx`, `glass-popup.tsx` and `glass-sweep.ts` give their `<style>` elements the page's nonce, which the
  Content Security Policy requires.
- `glass-toast.tsx` takes the name of each toast's close button from `labels.close`, so that it can be
  translated.
- The four WebGL contexts (`engine.ts`, `glass-gather.ts`, `glass-sweep.ts`, `glass-wave-renderer.ts`)
  ask for `failIfMajorPerformanceCaveat`. Without a GPU, compiling the shaders in software froze the
  page for 20 seconds; now the toast has its CSS look there, and the sweep does not play.
