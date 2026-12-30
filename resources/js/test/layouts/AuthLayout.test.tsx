import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { AuthLayout } from '@/layouts/auth/AuthLayout';

const page = { component: 'Auth/Login', props: { appName: 'Sample' } as Record<string, unknown> };

vi.mock('@inertiajs/react', () => ({ usePage: () => page }));

afterEach(() => Object.assign(page, { component: 'Auth/Login', props: { appName: 'Sample' } }));

describe('AuthLayout', () => {
    it('puts the form first and hides the artwork from assistive technology', () => {
        const { container } = render(
            <AuthLayout character={<span>character</span>}>
                <h1>Form</h1>
            </AuthLayout>,
        );

        const main = screen.getByRole('main');
        const headline = screen.getByText(/Sua operação/);

        expect(main.compareDocumentPosition(headline)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
        expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
        expect(screen.getByRole('img', { name: 'Sample' })).toBeInTheDocument();
        expect(container.querySelector('.auth-scene')).toHaveAttribute('aria-hidden', 'true');
        expect(container.querySelectorAll('.auth-backdrop[aria-hidden="true"]')).toHaveLength(1);
    });

    it('keeps the last word of the headline with its dot', () => {
        const { container } = render(
            <AuthLayout character={null}>
                <h1>Form</h1>
            </AuthLayout>,
        );

        expect(container.querySelector('.auth-headline-end')).toHaveTextContent(/^certo$/);
    });

    it.each([
        ['Auth/Register', {}, /Comece no/],
        ['Auth/ForgotPassword', {}, /Acontece/],
        ['Auth/ForgotPasswordSent', {}, /caixa de entrada/],
        ['Auth/ResetPassword', { valid: true }, /não estou olhando/],
        ['Auth/ResetPassword', { valid: false }, /passou do tempo/],
        ['Auth/PasswordUpdated', {}, /de volta ao ritmo/],
        ['Auth/VerifyNotice', {}, /Falta só/],
        ['Auth/VerifyEmail', { state: 'valid' }, /Um clique/],
        ['Auth/VerifyEmail', { state: 'confirmed' }, /Agora sim/],
        ['Auth/VerifyEmail', { state: 'expired' }, /passou do tempo/],
    ])('says something of its own beside %s %j', (component, props, headline) => {
        Object.assign(page, { component, props: { appName: 'Sample', ...props } });

        const { container } = render(
            <AuthLayout character={null}>
                <h1>Form</h1>
            </AuthLayout>,
        );

        expect(container.querySelector('.auth-headline')).toHaveTextContent(headline);
    });

    it('follows a page whose scene changes without a visit', () => {
        const { container } = render(
            <AuthLayout scene="confirmed" character={null}>
                <h1>Form</h1>
            </AuthLayout>,
        );

        expect(container.querySelector('.auth-headline')).toHaveTextContent(/Agora sim/);
    });
});
