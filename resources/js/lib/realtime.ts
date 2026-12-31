import { router } from '@inertiajs/react';
import type { echo as liveProps } from '@inertiajs/react/echo';
import { useEffect } from 'react';
import type * as Client from '@/lib/echoClient';
import { provideSocketId } from '@/lib/socket';

/** Echo routes by event name, so it is the kind with `subscribe`. */
type Transport = Extract<ReturnType<typeof liveProps>['transport'], { subscribe: unknown }>;

/** Without a key there is no server to reach, and the pages work as they are. */
const available = () => Boolean(import.meta.env.VITE_REVERB_APP_KEY);

let loading: Promise<typeof Client> | undefined;
let client: typeof Client | undefined;
let status: ((connected: boolean) => void) | undefined;

function load() {
    loading ??= import('@/lib/echoClient').then((loaded) => {
        client = loaded;
        provideSocketId(() => loaded.echo().socketId());
        if (status) {
            loaded.transport.onStatusChange?.(status);
        }

        return loaded;
    });

    return loading;
}

/**
 * What Inertia needs to keep live props fresh. The WebSocket client is fetched
 * when the first page with a live prop subscribes.
 */
export function configureRealtime() {
    if (!available()) {
        return undefined;
    }
    const transport: Transport = {
        subscribe(channel, event, handler) {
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
        },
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
