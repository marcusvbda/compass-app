import { echo as liveProps } from '@inertiajs/react/echo';
import { configureEcho, echo } from '@laravel/echo-react';
import { xsrfToken } from '@/lib/xsrf';

// The WebSocket client, in a file of its own: only the screens that listen pay for it.
const secure = import.meta.env.VITE_REVERB_SCHEME === 'https';

configureEcho({
    broadcaster: 'reverb',
    namespace: false,
    key: import.meta.env.VITE_REVERB_APP_KEY,
    wsHost: import.meta.env.VITE_REVERB_HOST,
    wsPort: Number(import.meta.env.VITE_REVERB_PORT),
    wssPort: Number(import.meta.env.VITE_REVERB_PORT),
    forceTLS: secure,
    enabledTransports: ['ws', 'wss'],
    channelAuthorization: {
        endpoint: '/broadcasting/auth',
        transport: 'ajax',
        headersProvider: () => ({ 'X-XSRF-TOKEN': xsrfToken() }),
    },
});

/** How Inertia subscribes its live props. */
export const transport = liveProps().transport as Extract<
    ReturnType<typeof liveProps>['transport'],
    { subscribe: unknown }
>;

export { echo };
