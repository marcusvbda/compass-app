import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { AuthLayout } from '@/layouts/auth/AuthLayout';

vi.mock('@inertiajs/react', () => ({ usePage: () => ({ props: { appName: 'Sample' } }) }));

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
});
