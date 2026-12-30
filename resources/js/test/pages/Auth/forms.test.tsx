import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ForgotPassword from '@/pages/Auth/ForgotPassword';
import Register from '@/pages/Auth/Register';
import ResetPassword from '@/pages/Auth/ResetPassword';
import { renderPage, sentBody, stubFetch, stubPointer } from '../../support/app';
import { visit } from '../../support/inertia';

vi.mock('@inertiajs/react', async () => (await import('../../support/inertia')).inertia);

beforeEach(() => stubPointer(false));
afterEach(() => {
    vi.unstubAllGlobals();
    visit.mockClear();
});

const secret = 'correct horse battery';
const field = (label: string) => screen.getByLabelText(label);
const press = (user: ReturnType<typeof userEvent.setup>, name: string) =>
    user.click(screen.getByRole('button', { name }));

describe('Register', () => {
    it('checks every limit before sending', async () => {
        const fetch = stubFetch();
        const user = userEvent.setup();
        renderPage(<Register />);

        await press(user, 'Criar conta');
        expect(field('Nome')).toHaveFocus();
        expect(field('Nome')).toHaveAccessibleDescription('Informe seu nome.');
        expect(field('Confirme a senha')).toHaveAccessibleDescription('Repita a senha.');

        await user.click(field('Nome'));
        await user.paste('é'.repeat(121));
        await user.type(field('E-mail'), `${'a'.repeat(250)}@b.co`);
        await user.type(field('Senha'), 'short');
        await user.type(field('Confirme a senha'), 'short');
        await press(user, 'Criar conta');

        expect(field('Nome')).toHaveAccessibleDescription('Use no máximo 120 caracteres.');
        expect(field('E-mail')).toHaveAccessibleDescription('Use no máximo 254 caracteres.');
        expect(field('Senha')).toHaveAccessibleDescription('Pelo menos 10 caracteres. Use pelo menos 10 caracteres.');

        await user.clear(field('Senha'));
        await user.click(field('Senha'));
        await user.paste('é'.repeat(37));
        await press(user, 'Criar conta');
        expect(field('Senha')).toHaveAccessibleDescription(/Senha longa demais/);
        expect(fetch).not.toHaveBeenCalled();
    });

    it('asks for two equal passwords, then signs up', async () => {
        const fetch = stubFetch({ status: 202 });
        const user = userEvent.setup();
        renderPage(<Register />);

        await user.type(field('Nome'), ' Ana Souza ');
        await user.type(field('E-mail'), 'ana@example.com');
        await user.type(field('Senha'), secret);
        await user.type(field('Confirme a senha'), 'another password');
        await press(user, 'Criar conta');
        expect(field('Confirme a senha')).toHaveAccessibleDescription('As senhas não são iguais.');

        await user.clear(field('Confirme a senha'));
        await user.type(field('Confirme a senha'), secret);
        await press(user, 'Criar conta');

        await waitFor(() => expect(visit).toHaveBeenCalledWith('/email/verify', expect.anything()));
        expect(sentBody(fetch)).toEqual({
            name: 'Ana Souza',
            email: 'ana@example.com',
            password: secret,
            password_confirmation: secret,
        });
    });
});

describe('ForgotPassword', () => {
    it('shows the same next screen for any address', async () => {
        const fetch = stubFetch({ status: 202 });
        const user = userEvent.setup();
        renderPage(<ForgotPassword />);

        await user.type(field('E-mail'), 'ana@example.com');
        await press(user, 'Enviar link');

        await waitFor(() => expect(visit).toHaveBeenCalledWith('/forgot-password/sent', expect.anything()));
        expect(sentBody(fetch)).toEqual({ email: 'ana@example.com' });
    });
});

describe('ResetPassword', () => {
    async function choose(user: ReturnType<typeof userEvent.setup>) {
        await user.type(field('Senha'), secret);
        await user.type(field('Confirme a senha'), secret);
        await press(user, 'Salvar nova senha');
    }

    it('saves the password with the token and address of the link', async () => {
        const fetch = stubFetch({});
        const user = userEvent.setup();
        renderPage(<ResetPassword valid token="t0ken" email="ana@example.com" />);

        await choose(user);

        await waitFor(() => expect(visit).toHaveBeenCalledWith('/password-updated', expect.anything()));
        expect(sentBody(fetch)).toEqual({
            token: 't0ken',
            email: 'ana@example.com',
            password: secret,
            password_confirmation: secret,
        });
    });

    it('offers a new link when this one expired while the form was open', async () => {
        stubFetch({ status: 422, body: { errors: { email: ['Este token é inválido.'] } } });
        const user = userEvent.setup();
        renderPage(<ResetPassword valid token="t0ken" email="ana@example.com" />);

        await choose(user);

        expect(await screen.findByRole('alert')).toHaveTextContent('Este token é inválido.');
        expect(screen.getByRole('link', { name: 'Pedir um novo link' })).toHaveAttribute('href', '/forgot-password');
    });

    it('asks for a new link instead of a password when the link cannot be used', () => {
        renderPage(<ResetPassword valid={false} />);

        expect(screen.getByRole('heading', { name: 'Este link não vale mais' })).toBeInTheDocument();
        expect(screen.queryByLabelText('Senha')).not.toBeInTheDocument();
    });
});
