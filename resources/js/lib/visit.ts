import { router } from '@inertiajs/react';

/**
 * Opens a page in place of the current one. Return it from `onSuccess` so that
 * the mutation stays pending, and its button blocked, until the page arrives.
 */
export function visit(url: string) {
    return new Promise<void>((resolve) => {
        router.visit(url, {
            replace: true,
            // A replacing visit fires no `navigate` event, so Inertia leaves the
            // previous page's title in place. A client visit applies it.
            onSuccess: () => router.replace({ preserveState: true, preserveScroll: true }),
            onFinish: () => resolve(),
        });
    });
}
