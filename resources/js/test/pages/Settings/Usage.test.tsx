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

const within20: MonthUsage = {
    state: 'within',
    start: '2027-01-01',
    renews: '2027-02-01',
    spent: 6_204_900,
    cap: 20_000_000,
    left: 13_795_100,
    percent: 31,
    unpriced: 0,
};

const show = (changes: Partial<MonthUsage> = {}) =>
    renderSettings(<Usage maestro={maestro} usage={{ ...within20, ...changes }} />);
/** The text with plain spaces: a currency has one that does not break. */
const text = (element: Element | null) => element?.textContent?.replaceAll('\u00a0', ' ');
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
    it('says what was used, the cap, and what is left, which add up', () => {
        show();

        expect(text(panel())).toContain('US$ 6,20de US$ 20,00');
        expect(text(screen.getByText('Resta').parentElement)).toBe('RestaUS$ 13,80');
        expect(text(screen.getByText('Teto do mês').parentElement)).toBe('Teto do mêsUS$ 20,00');
        expect(screen.getByText('Renova em').parentElement).toHaveTextContent(/fevereiro$/);
        expect(within(panel()).getByText('Dentro do limite')).toBeVisible();
        expect(screen.getByRole('meter', { name: 'Consumo do mês' })).toHaveAttribute('aria-valuenow', '31');
        expect(panel()).not.toHaveTextContent('preço conhecido');
        expect(screen.getByRole('link', { name: /^Consumo/ })).toHaveTextContent('31%');
    });

    it('warns near the cap, and says what happens there', () => {
        show({ state: 'near', spent: 16_000_000, left: 4_000_000, percent: 80 });

        expect(within(panel()).getByText('Perto do limite')).toBeVisible();
        expect(within(panel()).getByText('80% do teto já foi usado')).toBeVisible();
        expect(panel()).toHaveTextContent(/o Nina e o ditado param até .*fevereiro/);
    });

    it('says that the cap was reached, and who stopped', () => {
        show({ state: 'reached', spent: 20_310_000, left: 0, percent: 100 });

        expect(within(panel()).getByText('Limite atingido')).toBeVisible();
        expect(within(panel()).getByText('O Nina e o ditado pararam')).toBeVisible();
        expect(text(screen.getByText('Resta').parentElement)).toBe('RestaUS$ 0,00');
        expect(within(panel()).queryByText(/do teto já foi usado/)).toBeNull();
    });

    it('shows what was used without a cap, and no share of it', () => {
        shared.summary = { maestroName: 'Nina', autonomy: 'medium', columns: 3, people: 2, usagePercent: null };
        show({ state: 'uncapped', cap: 0, left: 0, percent: 0 });

        expect(text(panel())).toContain('US$ 6,20');
        expect(screen.queryByRole('meter')).toBeNull();
        expect(screen.queryByText('Resta')).toBeNull();
        expect(screen.getByRole('link', { name: /^Consumo/ })).not.toHaveTextContent('%');
    });

    it.each([
        [1, '1 chamada sem preço conhecido não entra nesta conta.'],
        [4, '4 chamadas sem preço conhecido não entram nesta conta.'],
    ])('says when %i calls are not counted', (unpriced, words) => {
        show({ unpriced });

        expect(panel()).toHaveTextContent(words);
    });
});
