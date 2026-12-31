import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SavedMaestro } from '@/features/onboarding/savedMaestro';
import OnboardingReady, { type Setup } from '@/pages/OnboardingReady';
import { renderPage } from '../support/app';
import { stubBrowser } from '../support/dom';
import { shared } from '../support/inertia';

vi.mock('@inertiajs/react', async () => (await import('../support/inertia')).inertia);

const maestro: SavedMaestro = {
    name: 'Nina',
    shape: 'ball',
    eyeColor: '#17b765',
    tone: 'light',
    autonomy: 'high',
    eyes: null,
    skin: null,
    hasDrawing: false,
};

const setup = (change: Partial<Setup> = {}): Setup => ({
    drawing: 'none',
    invitations: { total: 2, sent: 2, failed: [] },
    ...change,
});

beforeEach(() => {
    stubBrowser();
    vi.useFakeTimers();
    shared.auth = { user: { id: 1, name: 'Ana' } };
    shared.workspace = { id: 7, name: 'Acme', role: 'owner', accentColor: '#112233' };
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    shared.workspace = null;
});

const wait = (milliseconds: number) => act(() => vi.advanceTimersByTime(milliseconds));
const heading = () => screen.getByRole('heading', { level: 1 });

describe('OnboardingReady', () => {
    it('shows the work for a moment, then the success with what was made', () => {
        renderPage(<OnboardingReady maestro={maestro} setup={setup()} />);
        expect(heading()).not.toHaveTextContent('Tudo pronto');

        void wait(1200);

        expect(heading()).toHaveTextContent('Tudo pronto, maestro a postos.');
        expect(heading()).toHaveFocus();
        expect(screen.getByText('Acme')).toBeInTheDocument();
        expect(screen.getByText('2 convidados')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Começar' })).toHaveAttribute('href', '/');
    });

    it('waits for the queued work, but not for ever', () => {
        const pending = setup({ drawing: 'pending', invitations: { total: 2, sent: 1, failed: [] } });
        renderPage(<OnboardingReady maestro={maestro} setup={pending} />);
        void wait(1200);
        expect(screen.getByText(/1 de 2/)).toBeInTheDocument();

        void wait(8800);

        expect(heading()).toHaveTextContent('Tudo pronto');
        expect(screen.getByText(/continuam saindo/)).toBeInTheDocument();
    });

    it('says which invitations did not leave, and what became of the drawing', () => {
        const failed = setup({ drawing: 'failed', invitations: { total: 1, sent: 0, failed: ['bia@example.com'] } });
        renderPage(<OnboardingReady maestro={{ ...maestro, shape: 'own' }} setup={failed} />);

        void wait(1200);

        const alerts = screen.getAllByRole('alert').map((alert) => alert.textContent);
        expect(alerts.join(' ')).toContain('bia@example.com');
        expect(alerts).toHaveLength(2);
    });

    it('says the owner is alone when nobody was invited', () => {
        renderPage(
            <OnboardingReady maestro={maestro} setup={setup({ invitations: { total: 0, sent: 0, failed: [] } })} />,
        );

        void wait(1200);

        expect(screen.getByText('Só você por enquanto')).toBeInTheDocument();
    });
});
