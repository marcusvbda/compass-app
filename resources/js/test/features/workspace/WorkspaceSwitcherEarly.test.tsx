import { fireEvent, screen } from '@testing-library/react';
import { beforeAll, expect, it, vi } from 'vitest';
import Account from '@/pages/Settings/Account';
import { stubBrowser } from '../../support/dom';
import { renderSettings } from '../../support/frame';
import { shared, signedIn } from '../../support/inertia';
import { inOperation } from '../../support/operation';

vi.mock('@inertiajs/react', async () => (await import('../../support/inertia')).inertia);
vi.mock('@/lib/realtime', () => ({ usePrivateEvent: () => undefined, useReloadOnSubscribe: () => undefined }));

// Read ahead, so that a busy machine is not what the test waits for. React still
// shows the button that stands in the first time the menu is rendered.
beforeAll(() => import('@/features/workspace/WorkspaceMenu'));

// On its own file: the menu is only missing the first time it is asked for.
it('keeps a press that comes before the menu, and opens it once it arrives', async () => {
    stubBrowser();
    shared.auth = { user: signedIn };
    shared.workspace = { id: 7, name: 'Acme', role: 'owner' };
    shared.workspaces = [shared.workspace, { id: 8, name: 'Agência Exemplo', role: 'operator' }];
    renderSettings(<Account account={signedIn} {...inOperation} />);

    fireEvent.click(screen.getByRole('button', { name: /Trocar de workspace/ }));

    expect(await screen.findAllByRole('menuitemradio')).toHaveLength(2);
});
