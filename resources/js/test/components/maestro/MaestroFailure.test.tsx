import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MaestroFailure } from '@/components/maestro/MaestroFailure';
import { shared } from '../../support/inertia';

vi.mock('@inertiajs/react', async () => (await import('../../support/inertia')).inertia);

const link = () => screen.queryByRole('link', { name: 'Ver o consumo do workspace' });

afterEach(() => {
    shared.workspace = null;
});

describe('a maestro without an answer', () => {
    it.each(['owner', 'admin'])('says to the %s that it was the cap, and leads to the usage', (role) => {
        shared.workspace = { id: 7, name: 'Acme', role };
        render(<MaestroFailure reason="over_budget">Está salvo.</MaestroFailure>);

        expect(
            screen.getByText(/O workspace atingiu o limite de consumo de IA deste mês\..* Está salvo\.$/),
        ).toBeVisible();
        expect(link()).toHaveAttribute('href', '/settings/usage');
    });

    it('says it to an operator, who cannot see the usage', () => {
        shared.workspace = { id: 7, name: 'Acme', role: 'operator' };
        render(<MaestroFailure reason="over_budget" />);

        expect(screen.getByText(/limite de consumo de IA/)).toBeVisible();
        expect(link()).toBeNull();
    });

    it('does not blame the cap for anything else', () => {
        shared.workspace = { id: 7, name: 'Acme', role: 'owner' };
        render(<MaestroFailure reason="unavailable" />);

        expect(screen.queryByText(/limite/)).toBeNull();
        expect(link()).toBeNull();
    });
});
