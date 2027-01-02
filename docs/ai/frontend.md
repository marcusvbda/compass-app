# Frontend

React, state, UI, and localization standards. Server and database rules are in [engineering.md](engineering.md).

Read each library's current documentation before using it. For drag-and-drop, use `@dnd-kit/react`, not the legacy `@dnd-kit/core` packages.

## React

The project uses React 19 with the React Compiler, enabled for every component through the Vite build.

### Memoization

- The compiler memoizes. Do not write `useMemo`, `useCallback`, or `React.memo` by hand.
- A manual memo is allowed only for a measured problem the compiler does not solve, with a comment that says why.
- Follow the Rules of React: components and hooks are pure, props and state are never mutated, and refs are not read or written during render. The compiler silently skips code that breaks these rules.
- Do not opt a component out with `"use no memo"` without a comment that says why and what removes it.

### Effects

`useEffect` synchronizes with a system outside React: a browser API, a subscription, a timer, or a third-party widget. Nothing else needs it, and the compiler does not remove the need to follow this rule.

| Instead of an effect that | Do this |
| --- | --- |
| Copies props or state into other state | Compute it during render |
| Reacts to a user action | Run the logic in the event handler |
| Resets state when a prop changes | Give the component a `key` |
| Loads data | Use React Query |
| Reacts to a mutation finishing | Use the mutation's `onSuccess` or `onError` |
| Reads a value from an external store | Use `useSyncExternalStore` or the library's hook |

Put a necessary effect inside a named hook, and clean up everything it starts.

Prefer React 19 APIs over older patterns: `ref` as a normal prop instead of `forwardRef`, and `use` to read context.

## Where state lives

| State | Owner |
| --- | --- |
| Data that renders the page | Inertia props |
| Data fetched, refreshed, or mutated on the client | React Query |
| Global UI state (panels, layout, in-progress selection) | Zustand |
| State one component uses | `useState` |

- Each piece of server data has one owner on a page. If React Query manages data that arrived as a prop, seed it with `initialData` and read it only from the query afterwards.
- Zustand never holds a server entity.

## Reading data

- API reads use React Query. No loose `fetch` in a component, and no `useEffect` that loads data into `useState`.
- Define each query once, in its feature, as shared options or a hook. Screens reuse it.
- Build keys with a factory. A key is structured, predictable, and tenant-aware, and includes everything that changes the result:

```ts
export const documentKeys = {
    all: (workspaceId: string) => ['workspaces', workspaceId, 'documents'] as const,
    list: (workspaceId: string, filters: DocumentFilters) =>
        [...documentKeys.all(workspaceId), 'list', filters] as const,
    detail: (workspaceId: string, documentId: string) =>
        [...documentKeys.all(workspaceId), 'detail', documentId] as const,
};
```

- Set `staleTime` and `gcTime` from how often the data changes. `staleTime` defaults to 0, so seeded `initialData` refetches immediately unless you set it.
- Update or invalidate only the affected queries. Never invalidate everything to be safe.

## Writing data

- Every POST, PUT, PATCH, and DELETE goes through `useMutation`, in a feature hook. This includes forms, file uploads, login, and logout. Do not write with Inertia's `<Form>`, `useForm`, `router.post`, or a `<Link>` that changes data.
- Mutations call session-authenticated `web` routes through `send` in `lib/http.ts`, the only caller of `fetch`. It:
  - sends `Accept: application/json`, so a validation failure returns `422` with `errors` by field instead of a redirect;
  - sends the `XSRF-TOKEN` cookie's value in the `X-XSRF-TOKEN` header, read at request time because the token changes on login and logout;
  - sends the page's workspace in `X-Workspace-ID`, so the server refuses a change from a tab whose workspace the session has left;
  - sends `X-Socket-ID` when Echo is connected, so the server can skip the tab that made the change.
- Handlers for mutations return JSON or no content, not a redirect.
- To open another page from `onSuccess`, return `visit` from `lib/visit.ts`, so the control stays blocked until the page arrives.
- On success, update or invalidate the affected queries. If Inertia props own the data, do a partial reload of only those props.
- While `mutation.isPending`, disable the affected control and show loading. Do not keep a parallel `isLoading` state.
- Block in proportion: the button, form, card, or row. Do not freeze the screen.
- Update optimistically only when it is safe and reversible: cancel related queries, snapshot, apply, roll back on error, and tell the user why it failed.

## Forms

Every form is validated with a Zod schema before its mutation runs.

- Define one schema per form, in its feature, and derive the form's type from it with `z.infer`. Do not declare the same shape twice.
- Import Zod as `import * as z from 'zod/mini'`. The `zod` entry point adds about 17 KB to the first load.
- `useValidatedForm` in `lib/` holds the values and errors and focuses the first invalid field. `RequestError` explains a failure that belongs to no field.
- Do not write field checks by hand in a component or a hook.
- Error messages are translation keys from the dictionary, never literal text.
- Show client errors and server `422` errors in the same place, on the field they belong to.
- Client validation is for the user's benefit and is never a control. The server validates every input again ([security.md](security.md#input)).
- Keep limits such as lengths equal to the server's, and cover each one with a test on both sides.
- Do not add a form library without justifying it. A schema and component state cover ordinary forms.

## Realtime

- Polling is forbidden: no `refetchInterval`, `usePoll`, or refetching timers.
- For data owned by Inertia props, use live props. For data owned by React Query, listen with Echo and update or invalidate the exact query.
- After a reconnection, resync the affected data once, because events sent while disconnected are lost.
- Subscribe in a feature hook and clean up on unmount.

## Changing tenant or logging out

Before showing the next context, cancel in-flight queries, clear the React Query cache, reset tenant-related Zustand stores, and leave the previous tenant's channels. Also protect pages kept in browser history (`inertia.md`, history encryption): on the server, change workspace only with `workspaces.Enter`, which clears it.

A frame of the signed-in application calls `useWorkspaceAccess`, which names the page's workspace and leaves the page when the person is removed from it.

## The frame

Every screen of the signed-in application stands in the frame: the bar above, and a sidebar where the page has places of its own. Onboarding, authentication, the meeting, and the error page frame themselves.

On a screen wider than `--container-app` (`tokens.css`), what is read or clicked stays within it, and bars, backgrounds, and artwork fill the screen. A frame or a page leaves `--gutter` free at each side.

A page declares its layouts, outermost first. They stay mounted between pages that share them:

| Page | Declaration |
| --- | --- |
| Signed in, without a sidebar | `Page.layout = [AppLayout]` |
| Settings | `Page.layout = settingsFrame` |
| Authentication | `Page.layout = [AuthLayout]` |

- Do not set a default layout in `app.tsx`: every layout named there is downloaded before any page, the sign-in included.
- A new section with a sidebar gets a layout like `SettingsLayout`, which passes its places to `components/ui/Sidebar`, and a list like `settingsFrame`.
- The bar lists only pages that exist, or that the [registry of unfinished items](#what-is-not-implemented-yet) has.

## Components

- One reusable component per concept, with variants through props. Never copy a modal, card, table, collapsible, button, or form into a screen.
- Check for an existing component before creating one. Extend it with a variant when the concept is the same.
- Build dialogs and form controls on Radix Primitives with our own styling. Use Lucide for icons.
- A menu that opens from a button is `components/ui/Menu`. When it is the options of a card or a page, its button is `components/ui/MoreButton`, which loads the menu on the first press.
- A confirmation that a button asked for is `components/ui/ConfirmPopover`, which comes out of that button, always in quick mode. A button at the bottom of the screen passes `upwards`. Its two labels are one verb each, because the title already says what is at stake. `Dialog` is for forms and for warnings that no click asked for, such as leaving with unsaved changes.
- Menus, confirmations, and toasts wear Liquid Glass ([ADR 0005](../adr/0005-liquid-glass.md)). Screens never import `components/liquid-glass`: they use `components/ui/` and `lib/notify.ts`.
- The shared button supports `loading` and `disabled`, shows an indicator, sets `aria-busy` while loading, and keeps its width stable.
- Type page props explicitly to match the handler. Avoid `any`.

## Screen states

Every important screen handles all of these:

| State | Expectation |
| --- | --- |
| Loading | Skeleton that matches the final layout |
| Refetching | Discreet indicator; valid content stays visible |
| Empty | Says what is missing and offers the next action |
| Error | Understandable message, with retry when it makes sense |
| Success | Visible confirmation of what happened |
| Permission denied | Clear explanation, not a blank or broken screen |

Say that something worked with `notify.success` from `lib/notify.ts`, once the screen shows the change. Do not add an inline success message. Errors stay on the screen, next to what failed. A screen that calls it may call `prepareToasts` first, because the toast's code loads on demand.

`components/liquid-glass/` is third-party code. Read its `README.md` before touching it, and use it only through our own components and hooks.

## What is not implemented yet

Until the release, a control may be on the screen before it works, only through the registry in `resources/js/lib/unfinished.ts`. The registry is the list of what is left to do before the release.

- Add an item with what it will have to do, in English, and call `useUnfinished()` with it when the control is used. It shows a neutral toast, never a success.
- Data written by hand in place of the server's is an item too: wrap it in `standIn`, in a file apart from the components, in the shape the server will send.
- Never lose what the person typed.
- Remove the item together with the last place that uses it. A test fails on an item that nothing uses.
- `npm run check:release` lists what is left. It is not part of CI, because it fails during the whole development: it is a step of the [release](../runbook.md#release).

## Responsiveness and accessibility

- Design for phone, tablet, and desktop. The page never scrolls horizontally; wide content scrolls inside its own container.
- Everything works with a keyboard, including drag-and-drop. Focus is visible, and it returns to the trigger when an overlay closes.
- Every input has a label, and errors are associated with their field. Icon-only buttons have an accessible name.
- Meet WCAG AA contrast, never convey meaning by color alone, and keep touch targets comfortable (about 44 by 44 px).

## Animation

- Animate only to communicate a real action, a state change, or a useful microinteraction.
- Use Motion. Animate `transform` and `opacity`, and aim for 60 fps.
- Respect `prefers-reduced-motion`: set `reducedMotion="user"` on `MotionConfig`, because it does not respect the setting by default. Handle CSS animations separately.

## Performance

- Split code by page, and lazy-load heavy, rarely used features.
- Send only the props a page needs. Paginate long lists, and virtualize when measurement shows a need.
- Size, compress, and lazy-load images, and reserve their space to avoid layout shift.
- Check the bundle impact of every new dependency. Targets are in [testing-and-quality.md](testing-and-quality.md#performance-budgets).

## Localization

- The interface is multilingual from day one and starts with only a pt-BR dictionary.
- No user-visible string is hardcoded in a component, email, notification, validation rule, or system message.
- Keys follow the [code language](../../AGENTS.md#code-language) rule. Group them by feature and meaning, not by screen position.
- Never build a sentence by joining translated fragments. Use placeholders and plural forms.
- Backend text uses the framework's `lang` package (`localization.md`):
  - Its locale and file name are `pt_BR` and `lang/pt_BR.json`; HTML and `Intl` use `pt-BR`.
  - Its guide uses English sentences as keys. Use semantic keys for our own text, and keep the published sentence keys for the framework's built-in messages, because the framework looks them up that way.
  - A missing semantic key is shown to the user as the raw key, so test that every key in use exists.
- The frontend uses i18next, with its dictionary in `resources/js/i18n/pt-BR.json`. Keys are typed, so an unknown one fails the type check.
- Format dates, numbers, currency, and plurals by locale. Time zone is a separate setting, never derived from the locale.
