import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { photoCanvas } from '@/components/picture/photo';
import type { AccountData } from '@/features/account/useProfileForm';
import Account from '@/pages/Settings/Account';
import { dismissToasts, findAlert, findToast, pendingFetch, renderPage, sentBody, stubFetch } from '../../support/app';
import { stubBrowser } from '../../support/dom';
import { listeners, reload, shared } from '../../support/inertia';
import { inOperation } from '../../support/operation';

vi.mock('@inertiajs/react', async () => (await import('../../support/inertia')).inertia);

const account: AccountData = { name: 'Ana Prado', email: 'ana@example.com', avatarColor: null, avatarUrl: null };
const withPhoto: AccountData = { ...account, avatarUrl: '/avatars/1?v=saved' };

const cut = {} as CanvasImageSource;

beforeEach(() => {
    stubBrowser();
    shared.workspace = { id: 7, name: 'Acme', role: 'operator' };
    vi.spyOn(photoCanvas, 'read').mockResolvedValue({
        image: cut,
        pixels: { width: 800, height: 600 },
        preview: 'data:image/png;base64,preview',
    });
    vi.spyOn(photoCanvas, 'cut').mockReturnValue(cut);
    // Says which color it was painted over.
    vi.spyOn(photoCanvas, 'paint').mockImplementation((_, color) => `data:image/jpeg;base64,${color}`);
});

afterEach(async () => {
    await dismissToasts();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.clearAllMocks();
    listeners.clear();
    shared.workspace = null;
});

const show = (data: AccountData = account) => renderPage(<Account account={data} {...inOperation} />);
const name = () => screen.getByRole('textbox', { name: 'Nome' });
const save = () => screen.getByRole('button', { name: 'Salvar perfil' });
const press = (user: ReturnType<typeof userEvent.setup>, label: string) =>
    user.click(screen.getByRole('button', { name: label }));
/** The circle beside the buttons: the only preview. */
const circles = () => Array.from(document.querySelectorAll('span[aria-hidden][style*="linear-gradient"]'));
const images = () => circles().map((circle) => circle.querySelector('img')?.getAttribute('src') ?? null);

const jpegFile = () =>
    new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])], 'me.jpg', { type: 'image/jpeg' });
const choose = (user: ReturnType<typeof userEvent.setup>, file: File) =>
    user.upload(document.querySelector<HTMLInputElement>('input[type="file"]') as HTMLInputElement, file);

async function cutAPhoto(user: ReturnType<typeof userEvent.setup>) {
    await choose(user, jpegFile());
    const dialog = await screen.findByRole('dialog', { name: 'Recorte a foto' });
    await user.click(within(dialog).getByRole('button', { name: 'Usar foto' }));
}

describe('Settings, account', () => {
    it('says that notices on the phone are not there yet', async () => {
        const user = userEvent.setup();
        show();

        await user.click(screen.getByRole('button', { name: 'Ativar avisos' }));

        expect(await findToast('Ainda não implementado')).toBeVisible();
    });

    it.each([
        ['owner', 'Dono', 'Administrador'],
        ['admin', 'Administrador', 'Administrador'],
        ['operator', 'Operador', 'Designer'],
    ])('says what a person may do and what they are in the team: %s', (role, type, position) => {
        // Whatever is stored, who runs the workspace is its administrator.
        shared.workspace = { id: 7, name: 'Acme', role, position: 'Designer' };
        show();

        expect(screen.getByRole('heading', { level: 1 }).parentElement).toHaveTextContent(
            `Sua contaTipo de usuário: ${type}Posição: ${position}`,
        );
        expect(screen.queryByText('Owner')).not.toBeInTheDocument();
    });

    it.each(['owner', 'admin'])('lets who runs the workspace leave the operation: %s', async (role) => {
        const fetch = stubFetch({ status: 204 });
        const user = userEvent.setup();
        shared.workspace = { id: 7, name: 'Acme', role };
        show();
        const position = screen.getByRole('textbox', { name: 'Posição no time' });
        expect(position).toHaveValue('Administrador');
        expect(position).toHaveAttribute('readonly');
        expect(screen.getByText(/o Tom usa a sua descrição/)).toBeInTheDocument();

        const participates = screen.getByRole('switch', { name: 'Participar da operação' });
        expect(participates).toBeChecked();
        await user.click(participates);
        expect(participates).toHaveAccessibleDescription('Você só administra, sem receber tarefas.');
        await user.type(screen.getByRole('textbox', { name: /O que você faz na operação/ }), 'Fecho as vendas.');
        await user.click(screen.getByRole('button', { name: 'Salvar função' }));

        await findToast('Função salva.');
        expect(fetch.mock.calls[0]?.[0]).toBe('/settings/operation');
        expect(fetch.mock.calls[0]?.[1]?.method).toBe('PUT');
        expect(sentBody(fetch)).toEqual({ responsibilities: 'Fecho as vendas.', participates_in_operation: false });
        expect(reload).toHaveBeenCalled();
    });

    it('lets an operator say what they do, but not leave the operation', async () => {
        const fetch = stubFetch({ status: 204 });
        const user = userEvent.setup();
        show();
        expect(screen.queryByRole('switch')).not.toBeInTheDocument();
        const position = screen.getByRole('textbox', { name: 'Posição no time' });

        await user.clear(position);
        await user.click(screen.getByRole('button', { name: 'Salvar função' }));
        expect(position).toHaveAccessibleDescription('Informe a posição no time.');
        expect(fetch).not.toHaveBeenCalled();
        await user.type(position, 'Editora');
        await user.click(screen.getByRole('button', { name: 'Salvar função' }));

        await findToast('Função salva.');
        expect(sentBody(fetch)).toEqual({ position: 'Editora', responsibilities: '' });
    });

    it('blocks the fields while what the person does is being saved', async () => {
        const request = pendingFetch();
        const user = userEvent.setup();
        shared.workspace = { id: 7, name: 'Acme', role: 'owner' };
        show();
        const submit = screen.getByRole('button', { name: 'Salvar função' });

        await user.click(submit);

        expect(submit).toHaveAttribute('aria-busy', 'true');
        expect(screen.getByRole('switch')).toBeDisabled();
        await user.click(submit);
        expect(request.fetch).toHaveBeenCalledTimes(1);
        request.finish();
        await findToast('Função salva.');
    });

    it('previews the name and the color before they are saved', async () => {
        const fetch = stubFetch({ status: 204 });
        const user = userEvent.setup();
        show();
        // Not chosen yet: the color of the address is shown as the one in use.
        const colors = screen.getByRole('radiogroup', { name: 'Cor' });
        expect(within(colors).getAllByRole('radio')).toHaveLength(5);
        expect(within(colors).getByRole('radio', { checked: true })).toBeInTheDocument();

        await user.clear(name());
        await user.type(name(), 'Bruno Lima');
        await user.click(within(colors).getByRole('radio', { name: 'Verde' }));

        expect(circles().map((circle) => circle.textContent)).toEqual(['BL']);
        expect(fetch).not.toHaveBeenCalled();

        await user.click(save());
        await findToast('Perfil salvo.');
        expect(sentBody(fetch)).toEqual({ name: 'Bruno Lima', avatar_color: '#17b765' });
    });

    it('takes any color beyond the ready ones', async () => {
        const fetch = stubFetch({ status: 204 });
        const user = userEvent.setup();
        show({ ...account, avatarColor: '#2380f5' });
        expect(screen.getByRole('radio', { name: 'Azul' })).toBeChecked();

        fireEvent.input(screen.getByLabelText('Outra cor', { selector: 'input' }), { target: { value: '#fdf6b2' } });
        await user.click(save());

        await findToast('Perfil salvo.');
        expect(sentBody(fetch)).toEqual({ name: 'Ana Prado', avatar_color: '#fdf6b2' });
    });

    it('cuts a chosen photo, shows it at once, and sends it with the rest, blocked while it goes', async () => {
        const request = pendingFetch();
        const user = userEvent.setup();
        show({ ...account, avatarColor: '#17b765' });
        expect(screen.queryByRole('button', { name: 'Remover foto' })).not.toBeInTheDocument();

        await cutAPhoto(user);
        expect(images()).toEqual(['data:image/jpeg;base64,#17b765']);
        expect(screen.getByRole('button', { name: 'Trocar foto' })).toBeInTheDocument();
        expect(screen.getByText('A cor aparece quando não há foto.')).toBeInTheDocument();

        // What is transparent follows the color until it is saved.
        await user.click(screen.getByRole('radio', { name: 'Azul' }));
        expect(images()[0]).toBe('data:image/jpeg;base64,#2380f5');

        await user.click(save());
        expect(save()).toHaveAttribute('aria-busy', 'true');
        expect(save()).toBeDisabled();
        expect(screen.getByRole('button', { name: 'Trocar foto' })).toBeDisabled();
        expect(screen.getByRole('button', { name: 'Remover foto' })).toBeDisabled();
        expect(screen.getByRole('radio', { name: 'Azul' })).toBeDisabled();
        expect(name()).toHaveAttribute('readonly');
        await user.click(save());
        expect(request.fetch).toHaveBeenCalledTimes(1);
        expect(JSON.parse(request.fetch.mock.calls[0]?.[1]?.body as string)).toEqual({
            name: 'Ana Prado',
            avatar_color: '#2380f5',
            photo: 'data:image/jpeg;base64,#2380f5',
        });

        request.finish();
        await findToast('Perfil salvo.');
        expect(reload).toHaveBeenCalled();
        // The draft gives way to what the server has, which this test's props still say is nothing.
        expect(images()).toEqual([null]);
    });

    it('goes back to the initials when the photo is removed, and saves that', async () => {
        const fetch = stubFetch({ status: 204 });
        const user = userEvent.setup();
        show(withPhoto);
        expect(images()).toEqual(['/avatars/1?v=saved']);

        await press(user, 'Remover foto');
        expect(images()).toEqual([null]);
        expect(circles()[0]).toHaveTextContent('AP');
        expect(screen.getByRole('button', { name: 'Enviar foto' })).toHaveFocus();

        await user.click(save());
        await findToast('Perfil salvo.');
        expect(sentBody(fetch)).toEqual({ name: 'Ana Prado', avatar_color: null, photo: null });
    });

    it('only drops a photo that was never saved', async () => {
        const fetch = stubFetch({ status: 204 });
        const user = userEvent.setup();
        show();

        await cutAPhoto(user);
        await press(user, 'Remover foto');
        await user.click(save());

        await findToast('Perfil salvo.');
        expect(sentBody(fetch)).toEqual({ name: 'Ana Prado', avatar_color: null });
    });

    it('shows the initials when the saved photo does not load', () => {
        show(withPhoto);

        for (const image of document.querySelectorAll('img[src="/avatars/1?v=saved"]')) {
            fireEvent.error(image);
        }

        expect(images()).toEqual([null]);
        expect(circles()[0]).toHaveTextContent('AP');
    });

    it('keeps the photo it had when the cut is cancelled', async () => {
        const user = userEvent.setup();
        show(withPhoto);

        await choose(user, jpegFile());
        const dialog = await screen.findByRole('dialog', { name: 'Recorte a foto' });
        // The circle stays on the image: a wide photo only moves sideways.
        expect(within(dialog).getByRole('slider', { name: 'Horizontal' })).not.toHaveAttribute('data-disabled');
        expect(within(dialog).getByRole('slider', { name: 'Vertical' })).toHaveAttribute('data-disabled');
        await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

        expect(images()).toEqual(['/avatars/1?v=saved']);
    });

    it('says why a file is refused, beside the photo', async () => {
        const user = userEvent.setup({ applyAccept: false });
        show();

        await choose(user, new File(['GIF89a......'], 'me.gif'));

        expect(await findAlert()).toHaveTextContent('Use uma imagem JPEG, PNG ou WebP.');
        expect(screen.getByRole('group', { name: 'Foto' })).toHaveAccessibleDescription(
            /Use uma imagem JPEG, PNG ou WebP\./,
        );
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('puts what the server refused on its field', async () => {
        stubFetch({
            status: 422,
            body: { errors: { photo: ['Foto recusada.'], avatar_color: ['Cor recusada.'], name: ['Nome recusado.'] } },
        });
        const user = userEvent.setup();
        show();

        await cutAPhoto(user);
        await user.click(save());

        await waitFor(() => expect(name()).toHaveAccessibleDescription('Nome recusado.'));
        expect(screen.getByRole('group', { name: 'Foto' })).toHaveAccessibleDescription(/Foto recusada\./);
        expect(screen.getByRole('radiogroup', { name: 'Cor' })).toHaveAccessibleDescription(/Cor recusada\./);
    });

    it.each(['B', 'A1', 'A.', 'A ', '🎉A'])('does not send the name %j, which lacks two letters', async (typed) => {
        const fetch = stubFetch();
        const user = userEvent.setup();
        show();

        await user.clear(name());
        await user.type(name(), typed);
        await user.click(save());

        expect(name()).toHaveAccessibleDescription('Use pelo menos 2 letras.');
        expect(fetch).not.toHaveBeenCalled();
    });
});
