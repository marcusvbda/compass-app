/**
 * Lets a screen answer a history navigation before Inertia does.
 *
 * Window listeners run in the order they were added, so this module has to be
 * imported before Inertia starts and adds its own.
 *
 * It also numbers the history entries, so that a screen knows how far the
 * browser went and can go back to where it was.
 */
type Interceptor = (event: PopStateEvent, distance: number) => boolean;

let active: Interceptor | null = null;

const key = 'position';
const positionOf = (state: unknown) => (state as { position?: number } | null)?.position ?? 0;
let position = positionOf(window.history.state);

const stamped = (state: unknown) =>
    typeof state === 'object' && state !== null ? { ...state, [key]: position } : { [key]: position };

const push = window.history.pushState.bind(window.history);
const replace = window.history.replaceState.bind(window.history);

window.history.pushState = (state, unused, url) => {
    position += 1;
    push(stamped(state), unused, url);
};
window.history.replaceState = (state, unused, url) => replace(stamped(state), unused, url);

window.addEventListener('popstate', (event) => {
    const from = position;
    position = positionOf(event.state);
    if (active?.(event, position - from)) {
        event.stopImmediatePropagation();
    }
});

/** `interceptor` returns whether it handled the event. Returns the way to stop. */
export function interceptHistory(interceptor: Interceptor) {
    active = interceptor;

    return () => {
        if (active === interceptor) {
            active = null;
        }
    };
}
