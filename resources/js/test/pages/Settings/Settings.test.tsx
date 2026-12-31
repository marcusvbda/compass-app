import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SavedMaestro } from '@/features/onboarding/savedMaestro';
import type { Team as TeamData } from '@/features/team/useTeam';
import { notify } from '@/lib/notify';
import Account from '@/pages/Settings/Account';
import Autonomy from '@/pages/Settings/Autonomy';
import Maestro from '@/pages/Settings/Maestro';
import Team from '@/pages/Settings/Team';
import Workspace from '@/pages/Settings/Workspace';
import { dismissToasts, findToast, pendingFetch, renderPage, sentBody, stubFetch } from '../../support/app';
import { stubBrowser } from '../../support/dom';
import { listeners, reload, shared, visit } from '../../support/inertia';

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

const account = { name: 'Ana Prado', email: 'ana@example.com', avatarColor: null, avatarUrl: null };

const team: TeamData = {
    visibility: 'own',
    members: [
        {
            id: 3,
            name: 'Bia Souza',
            email: 'bia@example.com',
            role: 'operator',
            position: 'Designer',
            responsibilities: '',
            avatarColor: null,
            avatarUrl: null,
        },
    ],
    invitations: [
        {
            id: 9,
            name: 'Caio Lima',
            email: 'caio@example.com',
            position: 'Redator',
            responsibilities: '',
            status: 'failed',
        },
    ],
};

beforeEach(() => {
    stubBrowser();
    shared.auth = { user: { id: 1, name: 'Ana Prado' } };
    shared.workspace = { id: 7, name: 'Acme', role: 'owner' };
    window.history.replaceState(null, '', '/settings/workspace');
});

afterEach(async () => {
    await dismissToasts();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.clearAllMocks();
    listeners.clear();
    shared.workspace = null;
});

const save = () => screen.getByRole('button', { name: 'Salvar alterações' });
const sections = () =>
    within(screen.getByRole('navigation', { name: 'Seções das configurações' }))
        .getAllByRole('link')
        .map((link) => link.textContent);

/** Asks to open a page, as a link does, and says whether the visit was stopped. */
function leave(path: string) {
    const event = { detail: { visit: { url: new URL(path, window.location.href), method: 'get' } } };
    let stopped = false;
    act(() => {
        for (const listener of listeners) {
            stopped = listener(event) === false || stopped;
        }
    });

    return stopped;
}

const settings = { name: 'Acme', color: '#ff7a1a', about: '' };

describe('Settings', () => {
    it('gives an owner every section, and anyone else only the account', () => {
        renderPage(<Account account={account} />);
        expect(sections()).toEqual(['Workspace', 'Maestro', 'Autonomia', 'Equipe', 'Conta']);
    });

    it('gives an operator only the account', () => {
        shared.workspace = { id: 7, name: 'Acme', role: 'operator' };
        renderPage(<Account account={account} />);
        expect(sections()).toEqual(['Conta']);
    });

    it('saves the workspace only once something changed', async () => {
        const fetch = stubFetch({ status: 204 });
        const user = userEvent.setup();
        renderPage(<Workspace settings={settings} maestro={maestro} />);
        expect(save()).toBeDisabled();

        const name = screen.getByRole('textbox', { name: 'Nome do workspace' });
        await user.clear(name);
        await user.type(name, 'Acme 2');
        expect(screen.getByText('Há alterações por salvar.')).toBeInTheDocument();
        await user.click(save());

        expect(await findToast('Alterações salvas.')).toBeInTheDocument();
        expect(screen.getByText('Tudo salvo.')).toBeInTheDocument();
        expect(fetch.mock.calls[0]?.[0]).toBe('/settings/workspace');
        expect(fetch.mock.calls[0]?.[1]?.method).toBe('PUT');
        expect(sentBody(fetch)).toEqual({ workspace_name: 'Acme 2', color: '#ff7a1a', about: '' });
        expect(reload).toHaveBeenCalled();
    });

    it('does not send an invalid name, and shows what the server refused on its field', async () => {
        const fetch = stubFetch({ status: 422, body: { errors: { workspace_name: ['Recusado.'] } } });
        const user = userEvent.setup();
        renderPage(<Workspace settings={settings} maestro={maestro} />);
        const name = screen.getByRole('textbox', { name: 'Nome do workspace' });

        await user.clear(name);
        await user.click(save());
        expect(name).toHaveAttribute('aria-invalid', 'true');
        expect(fetch).not.toHaveBeenCalled();

        await user.type(name, 'Outra');
        await user.click(save());
        await waitFor(() => expect(name).toHaveAccessibleDescription('Recusado.'));
    });

    it('says that nothing changed when another tab moved to another workspace', async () => {
        stubFetch({ status: 409, body: { code: 'workspace_changed' } });
        const user = userEvent.setup();
        renderPage(<Workspace settings={settings} maestro={maestro} />);

        await user.type(screen.getByRole('textbox', { name: 'Nome do workspace' }), '!');
        await user.click(save());

        expect(await screen.findByText(/Você mudou de workspace em outra aba/)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Ir para o workspace atual' })).toBeInTheDocument();
    });

    it('asks before leaving with changes not saved', async () => {
        const user = userEvent.setup();
        renderPage(<Workspace settings={settings} maestro={maestro} />);
        expect(leave('/settings/team')).toBe(false);
        await user.type(screen.getByRole('textbox', { name: 'Nome do workspace' }), '!');

        // Reloading this page's props loses nothing.
        expect(leave('/settings/workspace')).toBe(false);
        expect(leave('/settings/team')).toBe(true);
        const dialog = screen.getByRole('dialog', { name: 'Descartar alterações?' });
        await user.click(within(dialog).getByRole('button', { name: 'Descartar' }));

        expect(visit).toHaveBeenCalledWith(expect.stringContaining('/settings/team'));
    });

    it('saves the maestro as it is chosen', async () => {
        const fetch = stubFetch({ status: 204 });
        const user = userEvent.setup();
        renderPage(<Maestro maestro={maestro} />);

        await user.click(screen.getByRole('radio', { name: 'Brincalhão' }));
        await user.click(save());

        await waitFor(() => expect(fetch).toHaveBeenCalled());
        expect(sentBody(fetch)).toMatchObject({ maestro_name: 'Nina', tone: 'playful', eyes: null, drawing: null });
    });

    it('saves the level of autonomy', async () => {
        const fetch = stubFetch({ status: 204 });
        const user = userEvent.setup();
        renderPage(<Autonomy maestro={maestro} />);

        fireEvent.keyDown(screen.getByRole('slider', { name: 'Nível de autonomia' }), { key: 'Home' });
        await user.click(save());

        await waitFor(() => expect(fetch).toHaveBeenCalled());
        expect(sentBody(fetch)).toEqual({ autonomy: 'lowest' });
    });

    it('renames the account, keeping the address as it is', async () => {
        const fetch = stubFetch({ status: 204 });
        const user = userEvent.setup();
        renderPage(<Account account={account} />);
        expect(screen.getByRole('textbox', { name: 'E-mail' })).toHaveAttribute('readonly');

        const name = screen.getByRole('textbox', { name: 'Nome' });
        await user.clear(name);
        await user.type(name, 'Ana P.');
        await user.click(screen.getByRole('button', { name: 'Salvar perfil' }));

        await findToast('Perfil salvo.');
        expect(sentBody(fetch)).toEqual({ name: 'Ana P.', avatar_color: null });
    });

    it('changes the password, and clears the fields', async () => {
        const fetch = stubFetch(
            { status: 422, body: { errors: { current_password: ['Senha atual incorreta.'] } } },
            { status: 204 },
        );
        const user = userEvent.setup();
        renderPage(<Account account={account} />);
        const current = screen.getByLabelText('Senha atual');
        const submit = screen.getByRole('button', { name: 'Alterar senha' });

        await user.type(current, 'wrong-password');
        await user.type(screen.getByLabelText('Senha', { selector: 'input' }), 'another-long-password');
        await user.type(screen.getByLabelText('Confirme a senha'), 'another-long-password');
        await user.click(submit);
        await waitFor(() => expect(current).toHaveAccessibleDescription('Senha atual incorreta.'));
        await user.click(submit);

        await findToast(/Senha alterada/);
        expect(current).toHaveValue('');
        expect(fetch.mock.calls[1]?.[0]).toBe('/settings/account/password');
    });
});

describe('Settings, team', () => {
    const show = (data: TeamData = team) =>
        renderPage(<Team ownerEmail="ana@example.com" maestro={maestro} team={data} />);
    const emailField = () => screen.getByRole('textbox', { name: 'Convidar por e-mail' });

    it('lists who joined and who is still invited', () => {
        show();

        expect(screen.getByRole('list', { name: 'Na equipe' })).toHaveTextContent('Bia Souza');
        expect(screen.getByRole('list', { name: 'Convites pendentes' })).toHaveTextContent('Falha no envio');
        expect(screen.getByText('2 de 15 lugares')).toBeInTheDocument();
    });

    it('says when nobody is in the team yet', () => {
        show({ visibility: 'own', members: [], invitations: [] });

        expect(screen.getByText(/Ninguém além de você/)).toBeInTheDocument();
    });

    it('invites someone, and shows what the server refused', async () => {
        const fetch = stubFetch({ status: 422, body: { errors: { email: ['Time cheio.'] } } }, { status: 201 });
        const user = userEvent.setup();
        show();
        await user.type(emailField(), 'bia@example.com{Enter}');
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        await user.clear(emailField());
        await user.type(emailField(), 'duda@example.com{Enter}');
        const dialog = await screen.findByRole('dialog', { name: 'Quem é essa pessoa?' });
        await user.type(within(dialog).getByRole('textbox', { name: 'Nome' }), 'Duda');
        await user.type(within(dialog).getByRole('textbox', { name: 'Posição no time' }), 'Mídia');

        await user.click(within(dialog).getByRole('button', { name: 'Adicionar pessoa' }));
        await within(dialog).findByText('Time cheio.');
        await user.click(within(dialog).getByRole('button', { name: 'Adicionar pessoa' }));

        await findToast(/Convite criado/);
        expect(sentBody(fetch, 1)).toMatchObject({ email: 'duda@example.com', name: 'Duda', position: 'Mídia' });
        expect(reload).toHaveBeenCalledWith(expect.objectContaining({ only: ['team'] }));
    });

    it('edits a member, keeping the name, and an invitation', async () => {
        const fetch = stubFetch({ status: 204 }, { status: 204 });
        const user = userEvent.setup();
        show();

        await user.click(screen.getByRole('button', { name: 'Editar Bia Souza' }));
        let dialog = await screen.findByRole('dialog', { name: 'Editar pessoa' });
        expect(within(dialog).getByRole('textbox', { name: 'Nome' })).toHaveAttribute('readonly');
        await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(fetch.mock.calls[0]?.[0]).toBe('/settings/team/members/3');
        await findToast('Alterações salvas.');

        await user.click(screen.getByRole('button', { name: 'Editar Caio Lima' }));
        dialog = await screen.findByRole('dialog', { name: 'Editar pessoa' });
        await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(fetch.mock.calls[1]?.[0]).toBe('/settings/team/invitations/9');
    });

    it('revokes an invitation only after confirming', async () => {
        const fetch = stubFetch({ status: 204 });
        const user = userEvent.setup();
        show();

        await user.click(screen.getByRole('button', { name: 'Revogar convite de Caio Lima' }));
        const dialog = await screen.findByRole('dialog', { name: 'Revogar convite?' });
        expect(fetch).not.toHaveBeenCalled();
        await user.click(within(dialog).getByRole('button', { name: 'Revogar' }));

        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(fetch.mock.calls[0]?.[1]?.method).toBe('DELETE');
        await findToast('Convite revogado.');
    });

    it('removes a member only after confirming, and says so', async () => {
        const request = pendingFetch();
        const user = userEvent.setup();
        show();

        await user.click(screen.getByRole('button', { name: 'Remover Bia Souza da equipe' }));
        let dialog = await screen.findByRole('dialog', { name: 'Remover Bia Souza?' });
        expect(dialog).toHaveTextContent('perde o acesso a Acme agora mesmo');
        await user.click(within(dialog).getByRole('button', { name: 'Manter na equipe' }));
        expect(request.fetch).not.toHaveBeenCalled();

        await user.click(screen.getByRole('button', { name: 'Remover Bia Souza da equipe' }));
        dialog = await screen.findByRole('dialog', { name: 'Remover Bia Souza?' });
        const confirm = within(dialog).getByRole('button', { name: 'Remover da equipe' });
        await user.click(confirm);
        expect(confirm).toBeDisabled();
        expect(request.fetch.mock.calls[0]?.[0]).toBe('/settings/team/members/3');
        expect(request.fetch.mock.calls[0]?.[1]?.method).toBe('DELETE');
        request.finish();

        await findToast('Bia Souza saiu da equipe.');
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(reload).toHaveBeenCalledWith(expect.objectContaining({ only: ['team'] }));
    });

    it('explains a removal that failed, and reads the team again', async () => {
        stubFetch({ status: 404 });
        const success = vi.spyOn(notify, 'success');
        const user = userEvent.setup();
        show();

        await user.click(screen.getByRole('button', { name: 'Remover Bia Souza da equipe' }));
        await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Remover da equipe' }));

        expect(await screen.findByText(/Não foi possível concluir/)).toBeInTheDocument();
        expect(reload).toHaveBeenCalledWith(expect.objectContaining({ only: ['team'] }));
        expect(success).not.toHaveBeenCalled();
    });

    it('saves who sees the tasks as soon as it is chosen', async () => {
        const fetch = stubFetch({ status: 204 });
        const user = userEvent.setup();
        show();

        await user.click(screen.getByRole('radio', { name: 'Todos veem tudo' }));

        await waitFor(() => expect(sentBody(fetch)).toEqual({ visibility: 'all' }));
        await findToast('Alterações salvas.');
    });
});
