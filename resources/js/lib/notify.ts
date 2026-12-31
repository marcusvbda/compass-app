/**
 * The toasts of the whole application. Their code is heavy, so it is fetched by
 * the first screen that will need it and not with the first load.
 */
type Toasts = typeof import('@/components/liquid-glass/glass-toast');

let loading: Promise<Toasts> | undefined;
const listeners = new Set<() => void>();

export function loadToasts() {
    loading ??= import('@/components/liquid-glass/glass-toast').catch((error: unknown) => {
        // The next one tries again.
        loading = undefined;
        throw error;
    });

    return loading;
}

/** Whether some screen asked for toasts, for `<Toaster />`. */
export const toastsWanted = {
    current: () => loading !== undefined,
    subscribe: (listener: () => void) => {
        listeners.add(listener);

        return () => void listeners.delete(listener);
    },
};

/** Fetches what a toast needs, so that the first one is not late. */
export async function prepareToasts() {
    const loaded = loadToasts();
    listeners.forEach((listener) => listener());

    try {
        return await loaded;
    } catch {
        // Offline, or a deploy replaced the file. A toast only repeats what the screen shows.
        return undefined;
    }
}

export const notify = {
    /** Takes away what was said about a context the person left. */
    clear: () => void loading?.then((toasts) => toasts.toast.dismiss()).catch(() => undefined),
    /** `message` is already translated. */
    success: async (message: string) => {
        const toasts = await prepareToasts();
        toasts?.toast.success(message);
    },
    /** Neither good news nor bad. `message` is already translated. */
    info: async (message: string) => {
        const toasts = await prepareToasts();
        toasts?.toast.info(message);
    },
};
