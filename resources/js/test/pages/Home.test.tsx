import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import Home from '@/pages/Home';

vi.mock('@inertiajs/react', async () => (await import('../support/inertia')).inertia);

describe('Home', () => {
    it('leads to the settings', () => {
        render(<Home />);

        expect(screen.getByText('Configurações')).toHaveAttribute('href', '/settings');
    });
});
