import { act, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ForgotPasswordSent from '@/pages/Auth/ForgotPasswordSent';
import PasswordUpdated from '@/pages/Auth/PasswordUpdated';
import VerifyEmail from '@/pages/Auth/VerifyEmail';
import VerifyNotice from '@/pages/Auth/VerifyNotice';
import { dismissToasts, findToast, renderPage, sentBody, stubFetch, stubPointer } from '../../support/app';
import { setLayoutProps, shared, signedIn } from '../../support/inertia';

vi.mock('@inertiajs/react', async () => (await import('../../support/inertia')).inertia);

beforeEach(() => stubPointer(false));
afterEach(async () => {
    vi.useRealTimers();
    await dismissToasts();
    vi.unstubAllGlobals();
    shared.auth.user = null;
});

describe('VerifyNotice', () => {
    it('counts down on the device without contacting the server', () => {
        vi.useFakeTimers();
        const fetch = stubFetch();
        renderPage(<VerifyNotice email="an••@example.com" retryAfter={2} />);

        expect(screen.getByRole('button', { name: 'Reenviar em 2 segundos' })).toBeDisabled();
        act(() => {
            vi.advanceTimersByTime(1000);
        });
        expect(screen.getByRole('button', { name: 'Reenviar em 1 segundo' })).toBeDisabled();
        act(() => {
            vi.advanceTimersByTime(1000);
        });
        expect(screen.getByRole('button', { name: 'Reenviar e-mail' })).toBeEnabled();
        expect(fetch).not.toHaveBeenCalled();
    });

    it('asks for a new link and starts the wait the server gave', async () => {
        const fetch = stubFetch({ status: 202, body: { retry_after: 60 } });
        renderPage(<VerifyNotice email="an••@example.com" retryAfter={0} />);

        fireEvent.click(screen.getByRole('button', { name: 'Reenviar e-mail' }));

        await findToast(/Pedido recebido\./);
        expect(screen.getByRole('button', { name: 'Reenviar em 60 segundos' })).toBeDisabled();
        expect(sentBody(fetch)).toEqual({});
    });

    it('asks for the address when the session no longer knows it', async () => {
        const fetch = stubFetch({ status: 202, body: { retry_after: 60 } });
        const user = userEvent.setup();
        renderPage(<VerifyNotice email="" retryAfter={0} />);

        await user.type(screen.getByLabelText('E-mail'), 'ana@example.com');
        await user.click(screen.getByRole('button', { name: 'Reenviar e-mail' }));

        await findToast(/Pedido recebido\./);
        expect(sentBody(fetch)).toEqual({ email: 'ana@example.com' });
    });

    it('offers to sign out instead of signing in to whoever is signed in', () => {
        shared.auth.user = { ...signedIn, name: 'Ana' };
        renderPage(<VerifyNotice email="an••@example.com" retryAfter={0} />);

        expect(screen.getByRole('button', { name: 'Sair' })).toBeInTheDocument();
        expect(screen.queryByRole('link', { name: 'Voltar para o login' })).not.toBeInTheDocument();
    });
});

describe('VerifyEmail', () => {
    it('confirms only when the button is pressed', async () => {
        const fetch = stubFetch({ status: 200, body: { state: 'confirmed' } });
        const user = userEvent.setup();
        renderPage(<VerifyEmail state="valid" token="t0ken" />);
        expect(fetch).not.toHaveBeenCalled();

        await user.click(screen.getByRole('button', { name: 'Confirmar e-mail' }));

        expect(await screen.findByRole('heading', { name: 'E-mail confirmado' })).toBeInTheDocument();
        expect(screen.getAllByRole('status').some((status) => status.textContent.includes('E-mail confirmado'))).toBe(
            true,
        );
        expect(screen.getByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/login');
        expect(sentBody(fetch)).toEqual({ token: 't0ken' });
        // The scene beside the card follows, without a visit.
        expect(setLayoutProps).toHaveBeenCalledWith({ scene: 'confirmed' });
    });

    it.each([
        ['expired', 'Este link expirou'],
        ['invalid', 'Este link não vale mais'],
    ] as const)('offers a new link when the link is %s', (state, title) => {
        renderPage(<VerifyEmail state={state} />);

        expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Enviar um novo link' })).toHaveAttribute('href', '/email/verify');
    });
});

describe('screens that only point the way', () => {
    it('lead back to sign-in', () => {
        renderPage(<ForgotPasswordSent />);
        expect(screen.getByRole('link', { name: 'Voltar para o login' })).toHaveAttribute('href', '/login');

        renderPage(<PasswordUpdated />);
        expect(screen.getByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/login');
    });
});
