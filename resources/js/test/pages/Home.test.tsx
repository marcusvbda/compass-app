import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MaestroAppearance } from '@/features/maestro/savedMaestro';
import Home from '@/pages/Home';
import { renderPage, stubFetch } from '../support/app';
import { stubBrowser } from '../support/dom';
import { reload, shared, signedIn, visit } from '../support/inertia';

vi.mock('@inertiajs/react', async () => (await import('../support/inertia')).inertia);

const maestro: MaestroAppearance = {
    name: 'Nina',
    shape: 'ball',
    eyeColor: '#17b765',
    eyes: null,
    skin: null,
    hasDrawing: false,
};

beforeEach(() => {
    stubBrowser();
    shared.auth = { user: signedIn };
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    shared.auth = { user: null };
    shared.workspace = null;
});

describe('Home', () => {
    it.each([
        ['owner', 'Três coisas dependem de você.'],
        ['operator', 'Você tem três tarefas hoje.'],
    ])('takes the role of an %s from the server', (role, summary) => {
        shared.workspace = { id: 7, name: 'Acme', role };
        renderPage(<Home maestro={maestro} dictation={false} />);

        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(summary);
        expect(screen.getByRole('textbox')).toHaveAccessibleName(/^Conte ao Nina /);
    });

    it('follows the clock while it is open, and asks nothing of the server', () => {
        vi.useFakeTimers({ now: new Date(2027, 0, 5, 11, 58, 30) });
        const fetch = stubFetch();
        shared.workspace = { id: 7, name: 'Acme', role: 'owner' };
        const { unmount } = renderPage(<Home maestro={maestro} dictation={false} />);
        const clock = () => screen.getByText('Agora').parentElement!;
        const light = () => parseFloat(clock().style.getPropertyValue('--at'));
        const before = light();
        expect(clock()).toHaveTextContent('11:58');

        act(() => void vi.advanceTimersByTime(30_000));
        expect(clock()).toHaveTextContent('11:59');
        expect(light()).toBeGreaterThan(before);
        act(() => void vi.advanceTimersByTime(60_000));
        expect(clock()).toHaveTextContent('12:00');
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Boa tarde, Ana.');

        expect(fetch).not.toHaveBeenCalled();
        expect(visit).not.toHaveBeenCalled();
        expect(reload).not.toHaveBeenCalled();
        unmount();
        expect(vi.getTimerCount()).toBe(0);
    });
});
