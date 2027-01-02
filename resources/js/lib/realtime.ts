import { router } from '@inertiajs/react';
import type { echo as liveProps } from '@inertiajs/react/echo';
import { useEffect, useEffectEvent, useSyncExternalStore } from 'react';
import type * as Client from '@/lib/echoClient';
import { provideSocketId } from '@/lib/socket';

/** Echo routes by event name, so it is the kind with `subscribe`. */
type Transport = Extract<ReturnType<typeof liveProps>['transport'], { subscribe: unknown }>;

/** Without a key there is no server to reach, and the pages work as they are. */
const available = () => Boolean(import.meta.env.VITE_REVERB_APP_KEY);

let loading: Promise<typeof Client> | undefined;
let client: typeof Client | undefined;
let status: ((connected: boolean) => void) | undefined;
/** Until the client says otherwise, the connection is on its way, and not lost. */
let connected = true;
const watchers = new Set<VoidFunction>();

function load() {
    loading ??= import('@/lib/echoClient').then((loaded) => {
        client = loaded;
        provideSocketId(() => loaded.echo().socketId());
        if (status) {
            loaded.transport.onStatusChange?.(status);
        }
        loaded.transport.onStatusChange?.((now) => {
            connected = now;
            for (const watcher of watchers) {
                watcher();
            }
        });

        return loaded;
    });

    return loading;
}

const subscribe: Transport['subscribe'] = (channel, event, handler) => {
    let stop: VoidFunction | undefined;
    let left = false;
    void load().then((loaded) => {
        if (!left) {
            stop = loaded.transport.subscribe(channel, event, handler);
        }
    });

    return () => {
        left = true;
        stop?.();
    };
};

/**
 * What Inertia needs to keep live props fresh. The WebSocket client is fetched
 * when the first page with a live prop subscribes.
 */
export function configureRealtime() {
    if (!available()) {
        return undefined;
    }
    const transport: Transport = {
        subscribe,
        // Lets Inertia refresh every live prop after a dropped connection returns.
        onStatusChange(callback) {
            status = callback;
            const stop = client?.transport.onStatusChange?.(callback);

            return () => {
                status = undefined;
                stop?.();
            };
        },
    };

    return { transport };
}

/**
 * Reloads props once the private channel is joined. Inertia reloads them after a
 * reconnection, but an event sent before the first subscription would be lost.
 */
export function useReloadOnSubscribe(channel: string, prop: string) {
    useEffect(() => {
        if (available()) {
            void load().then(({ echo }) =>
                echo()
                    .private(channel)
                    .subscribed(() => router.reload({ only: [prop] })),
            );
        }
    }, [channel, prop]);
}

/**
 * Runs `handler` once the private channel is joined, and on each time it is joined
 * again after a dropped connection: what was sent in between is lost.
 */
export function useCatchUp(channel: string, handler: VoidFunction) {
    const onJoined = useEffectEvent(handler);

    useEffect(() => {
        if (!available()) {
            return undefined;
        }
        let left = false;
        const joined = () => {
            if (!left) {
                onJoined();
            }
        };
        void load().then(({ echo }) => {
            if (!left) {
                const subscription = echo().private(channel).subscribed(joined) as {
                    subscription?: { subscribed: boolean };
                };
                // The frame of the page may have joined it already.
                if (subscription?.subscription?.subscribed) {
                    joined();
                }
            }
        });

        return () => {
            left = true;
        };
    }, [channel]);
}

/** Whether what happens on the server still reaches the page. */
export function useConnected() {
    return useSyncExternalStore(
        (onChange) => {
            watchers.add(onChange);
            window.addEventListener('online', onChange);
            window.addEventListener('offline', onChange);

            return () => {
                watchers.delete(onChange);
                window.removeEventListener('online', onChange);
                window.removeEventListener('offline', onChange);
            };
        },
        () => connected && navigator.onLine,
    );
}

/** Runs `handler` on an event of a private channel, and leaves it on unmount. */
export function usePrivateEvent<Payload = unknown>(
    channel: string | null,
    event: string,
    handler: (payload: Payload) => void,
) {
    const onEvent = useEffectEvent(handler);

    useEffect(() => {
        if (!channel || !available()) {
            return undefined;
        }

        return subscribe({ type: 'private', name: channel }, event, (payload) => onEvent(payload as Payload));
    }, [channel, event]);
}
