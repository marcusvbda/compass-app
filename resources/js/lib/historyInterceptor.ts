/**
 * Lets a screen answer a history navigation before Inertia does.
 *
 * Window listeners run in the order they were added, so this module has to be
 * imported before Inertia starts and adds its own.
 */
type Interceptor = (event: PopStateEvent) => boolean;

let active: Interceptor | null = null;

window.addEventListener('popstate', (event) => {
    if (active?.(event)) {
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
