import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Invitation, { type Offer } from '@/pages/Auth/Invitation';
import { pendingFetch, renderPage, sentBody, stubFetch } from '../../support/app';
import { reload, visit } from '../../support/inertia';

vi.mock('@inertiajs/react', async () => (await import('../../support/inertia')).inertia);

afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
});

const offer = (state: Offer['state']): Offer => ({
    state,
    workspace: 'Acme',
    inviter: 'Ana',
    email: 'bia@example.com',
    name: 'Bia',
});

const show = (state: Offer['state']) => renderPage(<Invitation offer={offer(state)} token="secret" />);
const heading = () => screen.getByRole('heading', { level: 1 });

async function fillPasswords(user: ReturnType<typeof userEvent.setup>, password: string, again = password) {
    await user.type(screen.getByLabelText('Senha'), password);
    await user.type(screen.getByLabelText('Confirme a senha'), again);
}

describe('Invitation', () => {
    it('creates the account once the form is valid, and opens the workspace', async () => {
        const fetch = stubFetch({ status: 204 });
        const user = userEvent.setup();
        show('register');
        expect(screen.getByRole('textbox', { name: 'Seu nome' })).toHaveValue('Bia');

        await fillPasswords(user, 'long-enough-password', 'different-password');
        await user.click(screen.getByRole('button', { name: 'Entrar no workspace' }));
        expect(fetch).not.toHaveBeenCalled();
        await user.clear(screen.getByLabelText('Confirme a senha'));
        await user.type(screen.getByLabelText('Confirme a senha'), 'long-enough-password');
        await user.click(screen.getByRole('button', { name: 'Entrar no workspace' }));

        await waitFor(() => expect(visit).toHaveBeenCalledWith('/', expect.anything()));
        expect(fetch.mock.calls[0]?.[0]).toBe('/invitation-acceptances');
        expect(sentBody(fetch)).toMatchObject({ token: 'secret', name: 'Bia', password: 'long-enough-password' });
    });

    it('accepts with one click when signed in, blocking a second one', async () => {
        const request = pendingFetch();
        const user = userEvent.setup();
        show('accept');

        await user.click(screen.getByRole('button', { name: 'Aceitar convite' }));
        await user.click(screen.getByRole('button', { name: 'Aceitar convite' }));

        expect(request.fetch).toHaveBeenCalledTimes(1);
        request.finish({ status: 422, body: { errors: { token: ['Mudou.'] } } });
        // Shows what the link can do now.
        await waitFor(() => expect(reload).toHaveBeenCalled());
    });

    it('leaves nothing of the previous workspace when someone signed in joins', async () => {
        stubFetch({ status: 204 });
        const user = userEvent.setup();
        const { client } = show('accept');
        client.setQueryData(['workspaces', '1'], 'secret');

        await user.click(screen.getByRole('button', { name: 'Aceitar convite' }));

        await waitFor(() => expect(visit).toHaveBeenCalledWith('/', expect.anything()));
        expect(client.getQueryData(['workspaces', '1'])).toBeUndefined();
    });

    it('signs out to continue with the invited address', async () => {
        const fetch = stubFetch({ status: 204 });
        const user = userEvent.setup();
        show('other_account');

        await user.click(screen.getByRole('button', { name: 'Sair e continuar' }));

        await waitFor(() => expect(visit).toHaveBeenCalledWith('/invitations/secret', expect.anything()));
        expect(fetch.mock.calls[0]?.[0]).toBe('/logout');
    });

    it.each([
        ['login', 'Você já tem uma conta', 'Entrar para aceitar', '/login'],
        ['used', 'Este convite já foi usado', 'Entrar', '/login'],
        ['member', 'Você já está em Acme', 'Continuar', '/'],
    ] as const)('points elsewhere when the state is %s', (state, title, link, href) => {
        show(state);

        expect(heading()).toHaveTextContent(title);
        expect(screen.getByRole('link', { name: link })).toHaveAttribute('href', href);
    });

    it.each([
        ['expired', 'Este convite expirou'],
        ['invalid', 'Este convite não vale mais'],
    ] as const)('offers nothing to do when the link is %s', (state, title) => {
        show(state);

        expect(heading()).toHaveTextContent(title);
        expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });
});
