import { fireEvent, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import Account from '@/pages/Settings/Account';
import { stubBrowser } from '../../support/dom';
import { renderSettings } from '../../support/frame';
import { shared, signedIn } from '../../support/inertia';

vi.mock('@inertiajs/react', async () => (await import('../../support/inertia')).inertia);
vi.mock('@/lib/realtime', () => ({ usePrivateEvent: () => undefined, useReloadOnSubscribe: () => undefined }));

// On its own file: the menu is only missing the first time it is asked for.
it('keeps a press that comes before the menu, and opens it once it arrives', async () => {
    stubBrowser();
    shared.auth = { user: signedIn };
    shared.workspace = { id: 7, name: 'Acme', role: 'owner' };
    shared.workspaces = [shared.workspace, { id: 8, name: 'Agência Exemplo', role: 'operator' }];
    renderSettings(<Account account={signedIn} />);

    fireEvent.click(screen.getByRole('button', { name: /Trocar de workspace/ }));

    expect(await screen.findAllByRole('menuitemradio')).toHaveLength(2);
});
