import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { configureRealtime, useReloadOnSubscribe } from '@/lib/realtime';
import { socketId } from '@/lib/socket';
import { reload } from '../support/inertia';

const library = vi.hoisted(() => ({
    subscribed: vi.fn((listener: () => void) => listener()),
    configure: vi.fn(),
    subscribe: vi.fn(() => vi.fn()),
    onStatusChange: vi.fn(() => vi.fn()),
}));

vi.mock('@inertiajs/react', async () => (await import('../support/inertia')).inertia);
vi.mock('@inertiajs/react/echo', () => ({
    echo: () => ({ transport: { subscribe: library.subscribe, onStatusChange: library.onStatusChange } }),
}));
vi.mock('@laravel/echo-react', () => ({
    configureEcho: library.configure,
    echo: () => ({ socketId: () => '1.2', private: () => ({ subscribed: library.subscribed }) }),
}));

afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
});

const channel = { type: 'private', name: 'workspaces.1.setup' } as const;

describe('realtime', () => {
    // First, while nothing has loaded the client yet.
    it('stays out of the way without a server to reach', () => {
        vi.stubEnv('VITE_REVERB_APP_KEY', '');

        expect(configureRealtime()).toBeUndefined();
        renderHook(() => useReloadOnSubscribe(channel.name, 'setup'));

        expect(library.configure).not.toHaveBeenCalled();
        expect(reload).not.toHaveBeenCalled();
    });

    it('fetches the client on the first subscription, and names the tab in its requests', async () => {
        vi.stubEnv('VITE_REVERB_APP_KEY', 'key');
        vi.stubEnv('VITE_REVERB_SCHEME', 'https');
        const live = configureRealtime()!;
        const status = vi.fn();
        const stopStatus = live.transport.onStatusChange!(status);
        expect(library.configure).not.toHaveBeenCalled();

        const stop = live.transport.subscribe(channel, 'SetupChanged', vi.fn());

        await waitFor(() => expect(library.subscribe).toHaveBeenCalled());
        expect(library.configure).toHaveBeenCalledWith(expect.objectContaining({ key: 'key', forceTLS: true }));
        expect(library.onStatusChange).toHaveBeenCalledWith(status);
        expect(socketId()).toBe('1.2');
        stop();
        stopStatus();
        expect(library.subscribe.mock.results[0]?.value).toHaveBeenCalled();
    });

    it('does not subscribe a page already left', async () => {
        vi.stubEnv('VITE_REVERB_APP_KEY', 'key');
        const live = configureRealtime()!;

        live.transport.subscribe(channel, 'SetupChanged', vi.fn())();
        renderHook(() => useReloadOnSubscribe(channel.name, 'setup'));

        await waitFor(() => expect(reload).toHaveBeenCalledWith({ only: ['setup'] }));
        expect(library.subscribe).not.toHaveBeenCalled();
    });
});
