import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Login from '@/pages/Auth/Login';
import { pendingFetch, renderPage, sentBody, stubFetch, stubPointer } from '../../support/app';
import { visit } from '../../support/inertia';

vi.mock('@inertiajs/react', async () => (await import('../../support/inertia')).inertia);

beforeEach(() => stubPointer(true));
afterEach(() => {
    vi.unstubAllGlobals();
    visit.mockClear();
});

const email = () => screen.getByLabelText('E-mail');
const password = () => screen.getByLabelText('Senha');
const submit = () => screen.getByRole('button', { name: 'Entrar' });

async function fill(user: ReturnType<typeof userEvent.setup>) {
    await user.type(email(), '  ana@example.com ');
    await user.type(password(), 'correct horse battery');
}

describe('Login', () => {
    it('offers to create an account only when sign-up is open', () => {
        const closed = renderPage(<Login />);
        expect(screen.queryByRole('link', { name: 'Criar conta' })).not.toBeInTheDocument();
        closed.unmount();

        renderPage(<Login canRegister />);
        expect(screen.getByRole('link', { name: 'Criar conta' })).toHaveAttribute('href', '/register');
    });

    it('focuses the address where there is a mouse, and not on a touch screen', () => {
        const first = renderPage(<Login />);
        expect(email()).toHaveFocus();
        first.unmount();

        stubPointer(false);
        renderPage(<Login />);
        expect(email()).not.toHaveFocus();
    });

    it('explains what is missing before sending anything, and focuses the first field', async () => {
        const fetch = stubFetch();
        const user = userEvent.setup();
        renderPage(<Login />);

        await user.click(submit());

        expect(email()).toHaveAccessibleDescription('Informe seu e-mail.');
        expect(email()).toHaveFocus();
        expect(password()).toHaveAccessibleDescription('Informe sua senha.');
        expect(fetch).not.toHaveBeenCalled();

        await user.type(email(), 'ana');
        expect(email()).not.toHaveAttribute('aria-invalid');
        await user.click(submit());
        expect(email()).toHaveAccessibleDescription('Confira o e-mail. Exemplo: voce@empresa.com.br');
    });

    it('blocks a second submit while the first is in flight, then opens the next page', async () => {
        const request = pendingFetch();
        const user = userEvent.setup();
        renderPage(<Login />);

        await fill(user);
        await user.click(screen.getByRole('checkbox', { name: 'Manter conectado' }));
        await user.click(submit());

        expect(submit()).toBeDisabled();
        expect(submit()).toHaveAttribute('aria-busy', 'true');
        expect(email()).toHaveAttribute('readonly');
        await user.type(password(), '{Enter}');
        expect(request.fetch).toHaveBeenCalledTimes(1);
        expect(sentBody(request.fetch)).toEqual({
            email: 'ana@example.com',
            password: 'correct horse battery',
            remember: true,
        });

        request.finish();
        await waitFor(() => expect(visit).toHaveBeenCalledWith('/continue', expect.anything()));
    });

    it('puts the refusal of the server on its field and keeps what was typed', async () => {
        stubFetch({ status: 422, body: { errors: { email: ['Credenciais não conferem.'] } } });
        const user = userEvent.setup();
        renderPage(<Login />);

        await fill(user);
        await user.click(submit());

        await waitFor(() => expect(email()).toHaveAccessibleDescription('Credenciais não conferem.'));
        expect(email()).toHaveFocus();
        expect(password()).toHaveValue('correct horse battery');
        expect(screen.getAllByRole('alert')).toHaveLength(1);
    });

    it('offers a new confirmation to an unconfirmed account', async () => {
        stubFetch({ status: 403, body: { code: 'email_unverified' } });
        const user = userEvent.setup();
        renderPage(<Login />);

        await fill(user);
        await user.click(submit());

        expect(await screen.findByRole('link', { name: 'Reenviar confirmação' })).toHaveAttribute(
            'href',
            '/email/verify',
        );
        expect(screen.getByRole('alert')).toHaveTextContent('Confirme seu e-mail para entrar.');
        expect(visit).not.toHaveBeenCalled();
    });

    it.each([
        [{ status: 429, headers: { 'Retry-After': '30' } }, 'Tente novamente em 30 segundos.'],
        [{ status: 429, headers: { 'Retry-After': '1' } }, 'Tente novamente em 1 segundo.'],
        [{ status: 500 }, 'Não foi possível concluir.'],
        [{ status: 403, headers: { 'X-CSRF-Error': 'token-mismatch' } }, 'Sua sessão expirou.'],
    ])('explains a failure that belongs to no field: %o', async (answer, message) => {
        stubFetch(answer);
        const user = userEvent.setup();
        renderPage(<Login />);

        await fill(user);
        await user.click(submit());

        expect(await screen.findByRole('alert')).toHaveTextContent(message);
    });

    it('reloads the page when asked after an expired session', async () => {
        stubFetch({ status: 401 });
        const reload = vi.fn();
        vi.stubGlobal('location', { reload });
        const user = userEvent.setup();
        renderPage(<Login />);

        await fill(user);
        await user.click(submit());
        await user.click(await screen.findByRole('button', { name: 'Recarregar página' }));

        expect(reload).toHaveBeenCalled();
    });
});
