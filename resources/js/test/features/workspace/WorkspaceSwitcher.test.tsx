import { act, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useWorkspaceAccess } from '@/features/workspace/useWorkspaceAccess';
import { pageWorkspace } from '@/lib/pageWorkspace';
import Account from '@/pages/Settings/Account';
import Workspace from '@/pages/Settings/Workspace';
import { pendingFetch, renderPage, sentBody, stubFetch } from '../../support/app';
import { stubBrowser } from '../../support/dom';
import { listeners, reload, shared, visit } from '../../support/inertia';

const live = vi.hoisted(() => ({ channel: '' as string | null, event: '', receive: () => {} }));

vi.mock('@inertiajs/react', async () => (await import('../../support/inertia')).inertia);
vi.mock('@/lib/realtime', () => ({
    usePrivateEvent: (channel: string | null, event: string, receive: () => void) =>
        Object.assign(live, { channel, event, receive }),
    useReloadOnSubscribe: () => undefined,
}));

const own = { id: 7, name: 'Acme', role: 'owner' };
const guest = { id: 8, name: 'Agência Exemplo', role: 'operator', accentColor: '#17b765' };

beforeEach(() => {
    stubBrowser();
    shared.auth = { user: { id: 1, name: 'Ana Prado' } };
    shared.workspace = own;
    shared.workspaces = [own, guest];
    window.history.replaceState(null, '', '/settings/account');
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    listeners.clear();
    shared.workspace = null;
    shared.workspaces = [];
    shared.canCreateWorkspace = false;
});

const trigger = () => screen.getByRole('button', { name: /Trocar de workspace/ });

/** The menu comes in a file of its own. */
async function openMenu(user: ReturnType<typeof userEvent.setup>) {
    await waitFor(() => expect(trigger()).toBeEnabled());
    await user.click(trigger());
}

const show = () =>
    renderPage(<Account account={{ name: 'Ana', email: 'ana@example.com', avatarColor: null, avatarUrl: null }} />);

describe('WorkspaceSwitcher', () => {
    it('stays hidden while there is nowhere to go', () => {
        shared.workspaces = [own];
        show();

        expect(screen.queryByRole('button', { name: /Trocar de workspace/ })).not.toBeInTheDocument();
    });

    it('enters another workspace with nothing left of the previous one', async () => {
        const request = pendingFetch();
        const user = userEvent.setup();
        const { client } = show();
        client.setQueryData(['workspaces', '7'], 'secret');

        await openMenu(user);
        const choices = screen.getAllByRole('menuitemradio');
        expect(choices.map((choice) => choice.getAttribute('aria-checked'))).toEqual(['true', 'false']);
        expect(choices[1]).toHaveTextContent('Você participa como convidado');
        expect(screen.queryByRole('menuitem', { name: 'Criar meu workspace' })).not.toBeInTheDocument();
        await user.click(choices[1]!);

        expect(trigger()).toBeDisabled();
        expect(request.fetch.mock.calls[0]?.[0]).toBe('/current-workspace');
        expect(sentBody(request.fetch)).toEqual({ workspace_id: 8 });
        request.finish();

        await waitFor(() => expect(visit).toHaveBeenCalledWith('/settings', expect.anything()));
        expect(client.getQueryData(['workspaces', '7'])).toBeUndefined();
    });

    it('does nothing when the workspace in use is chosen', async () => {
        const fetch = stubFetch();
        const user = userEvent.setup();
        show();

        await openMenu(user);
        await user.click(screen.getByRole('menuitemradio', { name: /Acme/ }));

        expect(fetch).not.toHaveBeenCalled();
    });

    it('says when it could not, and reads again where the person can go', async () => {
        stubFetch({ status: 404 });
        const user = userEvent.setup();
        show();

        await openMenu(user);
        await user.click(screen.getByRole('menuitemradio', { name: /Agência Exemplo/ }));

        expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível concluir');
        expect(reload).toHaveBeenCalledWith({ only: ['workspaces', 'canCreateWorkspace'] });
        expect(visit).not.toHaveBeenCalled();
    });

    it('asks before losing what was not saved', async () => {
        const fetch = stubFetch({ status: 204 });
        const user = userEvent.setup();
        renderPage(
            <Workspace
                settings={{ name: 'Acme', color: '#ff7a1a', about: '' }}
                maestro={{
                    name: 'Tom',
                    shape: 'ball',
                    eyeColor: '#17b765',
                    tone: 'light',
                    autonomy: 'medium',
                    eyes: null,
                    skin: null,
                    hasDrawing: false,
                }}
            />,
        );
        await user.type(screen.getByRole('textbox', { name: 'Nome do workspace' }), '!');

        await openMenu(user);
        await user.click(screen.getByRole('menuitemradio', { name: /Agência Exemplo/ }));
        const dialog = await screen.findByRole('dialog', { name: 'Descartar alterações?' });
        expect(fetch).not.toHaveBeenCalled();
        await user.click(within(dialog).getByRole('button', { name: 'Descartar' }));

        await waitFor(() => expect(visit).toHaveBeenCalledWith('/settings', expect.anything()));
    });

    it('offers a guest a workspace of their own', async () => {
        shared.workspace = guest;
        shared.workspaces = [guest];
        shared.canCreateWorkspace = true;
        const user = userEvent.setup();
        show();

        await openMenu(user);

        expect(screen.getByRole('menuitem', { name: 'Criar meu workspace' })).toHaveAttribute('href', '/onboarding');
    });
});

describe('useWorkspaceAccess', () => {
    const mount = (client = new QueryClient()) =>
        renderHook(() => useWorkspaceAccess(), {
            wrapper: ({ children }: { children: ReactNode }) => (
                <QueryClientProvider client={client}>{children}</QueryClientProvider>
            ),
        });

    it("names the page's workspace while it is on screen", () => {
        const { unmount } = mount();
        expect(pageWorkspace()).toBe(7);

        unmount();
        expect(pageWorkspace()).toBeUndefined();
    });

    it('leaves as soon as the person is removed, with nothing of the workspace left', async () => {
        const client = new QueryClient();
        client.setQueryData(['workspaces', '7'], 'secret');
        mount(client);
        expect(live.channel).toBe('workspaces.7.members.1');
        expect(live.event).toBe('MembershipEnded');

        act(() => live.receive());

        await waitFor(() => expect(visit).toHaveBeenCalledWith('/', expect.anything()));
        expect(client.getQueryData(['workspaces', '7'])).toBeUndefined();
    });

    it('listens to nothing without a workspace', () => {
        shared.workspace = null;
        mount();

        expect(live.channel).toBeNull();
    });
});
