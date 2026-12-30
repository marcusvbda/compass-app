import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Home from '@/pages/Home';
import { pendingFetch, renderPage } from '../support/app';
import { replace, visit } from '../support/inertia';

vi.mock('@inertiajs/react', async () => (await import('../support/inertia')).inertia);

afterEach(() => vi.unstubAllGlobals());

describe('Home', () => {
    it('signs out once, forgets the cache, and replaces the page with the sign-in', async () => {
        const request = pendingFetch();
        const user = userEvent.setup();
        const { client } = renderPage(<Home />);
        client.setQueryData(['workspaces', '1'], 'secret');

        await user.click(screen.getByRole('button', { name: 'Sair' }));
        await user.click(screen.getByRole('button', { name: 'Sair' }));
        expect(request.fetch).toHaveBeenCalledTimes(1);

        request.finish();

        await waitFor(() => expect(visit).toHaveBeenCalledWith('/login', expect.objectContaining({ replace: true })));
        // Brings the new page's title, which a replacing visit leaves behind.
        expect(replace).toHaveBeenCalledWith({ preserveState: true, preserveScroll: true });
        expect(client.getQueryData(['workspaces', '1'])).toBeUndefined();
    });
});
