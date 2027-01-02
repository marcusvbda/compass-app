import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { configureRealtime, useCatchUp, useConnected, usePrivateEvent, useReloadOnSubscribe } from '@/lib/realtime';
import { socketId } from '@/lib/socket';
import { reload } from '../support/inertia';

const library = vi.hoisted(() => ({
    subscribed: vi.fn((listener: () => void): unknown => listener()),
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

    it('runs a handler on a private event, and leaves the channel with the screen', async () => {
        vi.stubEnv('VITE_REVERB_APP_KEY', 'key');
        const stop = vi.fn();
        library.subscribe.mockReturnValueOnce(stop);
        const handler = vi.fn();

        const { unmount } = renderHook(() => usePrivateEvent('workspaces.1.members.2', 'MembershipEnded', handler));

        await waitFor(() =>
            expect(library.subscribe).toHaveBeenCalledWith(
                { type: 'private', name: 'workspaces.1.members.2' },
                'MembershipEnded',
                expect.any(Function),
            ),
        );
        (library.subscribe.mock.calls as unknown as [unknown, unknown, (payload: unknown) => void][])[0]?.[2]({
            id: 2,
        });
        expect(handler).toHaveBeenCalledExactlyOnceWith({ id: 2 });
        unmount();
        expect(stop).toHaveBeenCalled();
    });

    it('catches up on each time a channel is joined, until the screen is left', async () => {
        vi.stubEnv('VITE_REVERB_APP_KEY', 'key');
        let join: VoidFunction = () => undefined;
        library.subscribed.mockImplementationOnce((listener) => {
            join = listener;

            return { subscription: { subscribed: false } };
        });
        const handler = vi.fn();
        const { unmount } = renderHook(() => useCatchUp(channel.name, handler));
        await waitFor(() => expect(library.subscribed).toHaveBeenCalled());
        expect(handler).not.toHaveBeenCalled();

        join();
        join();
        expect(handler).toHaveBeenCalledTimes(2);

        unmount();
        join();
        expect(handler).toHaveBeenCalledTimes(2);
    });

    it('catches up at once on a channel that was joined before', async () => {
        vi.stubEnv('VITE_REVERB_APP_KEY', 'key');
        library.subscribed.mockImplementationOnce(() => ({ subscription: { subscribed: true } }));
        const handler = vi.fn();

        renderHook(() => useCatchUp(channel.name, handler));

        await waitFor(() => expect(handler).toHaveBeenCalledOnce());
    });

    it('listens to nothing without a channel', () => {
        vi.stubEnv('VITE_REVERB_APP_KEY', 'key');

        renderHook(() => usePrivateEvent(null, 'MembershipEnded', vi.fn()));

        expect(library.subscribe).not.toHaveBeenCalled();
    });

    it('follows the connection of the browser', () => {
        const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
        const { result } = renderHook(() => useConnected());
        expect(result.current).toBe(true);

        online.mockReturnValue(false);
        act(() => void window.dispatchEvent(new Event('offline')));
        expect(result.current).toBe(false);

        online.mockReturnValue(true);
        act(() => void window.dispatchEvent(new Event('online')));
        expect(result.current).toBe(true);
        online.mockRestore();
    });
});
