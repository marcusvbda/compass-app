import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SavedMaestro } from '@/features/maestro/savedMaestro';
import type { Usage as MonthUsage } from '@/features/usage/usage';
import Usage from '@/pages/Settings/Usage';
import { stubBrowser } from '../../support/dom';
import { renderSettings } from '../../support/frame';
import { shared, signedIn } from '../../support/inertia';

vi.mock('@inertiajs/react', async () => (await import('../../support/inertia')).inertia);

const maestro: SavedMaestro = {
    name: 'Nina',
    shape: 'ball',
    eyeColor: '#17b765',
    tone: 'light',
    autonomy: 'medium',
    eyes: null,
    skin: null,
    hasDrawing: false,
};

const calm: MonthUsage = {
    state: 'within',
    start: '2027-01-01',
    renews: '2027-02-01',
    percent: 31,
};

const show = (changes: Partial<MonthUsage> = {}) =>
    renderSettings(<Usage maestro={maestro} usage={{ ...calm, ...changes }} />);
const panel = () => screen.getByRole('heading', { level: 1, name: 'Consumo de IA' }).closest('main') as HTMLElement;

beforeEach(() => {
    stubBrowser();
    shared.auth = { user: signedIn };
    shared.summary = { maestroName: 'Nina', autonomy: 'medium', columns: 3, people: 2, usagePercent: 31 };
    shared.workspace = { id: 7, name: 'Acme', role: 'owner' };
    window.history.replaceState(null, '', '/settings/usage');
});

afterEach(() => {
    vi.unstubAllGlobals();
    shared.workspace = null;
    shared.summary = undefined;
});

describe('the usage of the month', () => {
    it('says how much of the limit was used and when it renews, with no amount of money', () => {
        show();

        expect(screen.getByText('do limite do mês').parentElement).toHaveTextContent('31%do limite do mês');
        expect(panel()).not.toHaveTextContent(/\$|dólar|custo|preço/i);
        expect(screen.getByText('Resta').parentElement).toHaveTextContent('Resta69%');
        expect(screen.getByText('Renova em').parentElement).toHaveTextContent(/fevereiro$/);
        expect(within(panel()).getByText('Dentro do limite')).toBeVisible();
        expect(screen.getByRole('meter', { name: 'Consumo do mês' })).toHaveAttribute('aria-valuenow', '31');
        expect(screen.getByRole('link', { name: /^Consumo/ })).toHaveTextContent('31%');
    });

    it('warns near the cap, and says what happens there', () => {
        show({ state: 'near', percent: 80 });

        expect(within(panel()).getByText('Perto do limite')).toBeVisible();
        expect(within(panel()).getByText('80% do limite já foi usado')).toBeVisible();
        expect(panel()).toHaveTextContent(/o Nina e o ditado param até .*fevereiro/);
    });

    it('says that the cap was reached, and who stopped', () => {
        show({ state: 'reached', percent: 100 });

        expect(within(panel()).getByText('Limite atingido')).toBeVisible();
        expect(within(panel()).getByText('O Nina e o ditado pararam')).toBeVisible();
        expect(screen.getByText('Resta').parentElement).toHaveTextContent('Resta0%');
        expect(within(panel()).queryByText(/do limite já foi usado/)).toBeNull();
    });

    it('says that there is no limit, and shows no share of it', () => {
        shared.summary = { maestroName: 'Nina', autonomy: 'medium', columns: 3, people: 2, usagePercent: null };
        show({ state: 'uncapped', percent: 0 });

        expect(within(panel()).getAllByText('Sem limite')[0]).toBeVisible();
        expect(screen.queryByRole('meter')).toBeNull();
        expect(screen.queryByText('Resta')).toBeNull();
        expect(panel()).not.toHaveTextContent('%');
        expect(screen.getByRole('link', { name: /^Consumo/ })).not.toHaveTextContent('%');
    });
});
