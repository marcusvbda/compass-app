import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vite-plus/test';
import ErrorPage from '@/pages/Error';

vi.mock('@inertiajs/react', () => ({ Head: ({ title }: { title: string }) => <title>{title}</title> }));

describe('Error page', () => {
    it('explains a known status in Portuguese', () => {
        render(<ErrorPage error={{ status: 404 }} />);

        expect(screen.getByRole('heading', { name: 'Página não encontrada' })).toBeInTheDocument();
    });

    it('falls back to a general message for other statuses', () => {
        render(<ErrorPage error={{ status: 500 }} />);

        expect(screen.getByRole('heading', { name: 'Algo deu errado' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Voltar ao início' })).toHaveAttribute('href', '/');
    });
});
