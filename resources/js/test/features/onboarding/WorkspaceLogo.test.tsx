import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { photoCanvas } from '@/components/picture/photo';
import Onboarding from '@/pages/Onboarding';
import Workspace from '@/pages/Settings/Workspace';
import { dismissToasts, findAlert, findToast, pendingFetch, renderPage, sentBody, stubFetch } from '../../support/app';
import { stubBrowser } from '../../support/dom';
import { renderSettings } from '../../support/frame';
import { listeners, shared, signedIn } from '../../support/inertia';

vi.mock('@inertiajs/react', async () => (await import('../../support/inertia')).inertia);

const cut = {} as CanvasImageSource;
const saved = { name: 'Acme', color: '#ff7a1a', about: '', logoColor: null, logoUrl: null };
const withLogo = { ...saved, logoUrl: '/workspaces/7/logo?v=saved' };
const maestro = {
    name: 'Nina',
    shape: 'ball' as const,
    eyeColor: '#17b765',
    tone: 'light' as const,
    autonomy: 'medium' as const,
    eyes: null,
    skin: null,
    hasDrawing: false,
};

// The cutter comes in a file of its own. Read ahead, so that a busy machine does
// not take longer than a test waits for it.
beforeAll(async () => {
    await import('@/components/picture/PhotoDialog');
});

beforeEach(() => {
    stubBrowser();
    shared.auth = { user: signedIn };
    shared.workspace = { id: 7, name: 'Acme', role: 'owner' };
    window.history.replaceState(null, '', '/settings/workspace');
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

const save = () => screen.getByRole('button', { name: 'Salvar alterações' });
const swatch = (user: ReturnType<typeof userEvent.setup>, group: string, color: string) =>
    user.click(within(screen.getByRole('radiogroup', { name: group })).getByRole('radio', { name: color }));
const preview = () => screen.getByRole('group', { name: 'Logo do workspace' });
const image = () => preview().querySelector('img')?.getAttribute('src') ?? null;

async function cutAnImage(user: ReturnType<typeof userEvent.setup>) {
    const file = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])], 'logo.jpg', {
        type: 'image/jpeg',
    });
    await user.upload(document.querySelector<HTMLInputElement>('input[type="file"]') as HTMLInputElement, file);
    const dialog = await screen.findByRole('dialog', { name: 'Recorte o logo' });
    await user.click(within(dialog).getByRole('button', { name: 'Usar imagem' }));
}

describe('The workspace logo', () => {
    it('shows the initials over the workspace color until another is picked', async () => {
        const fetch = stubFetch({ status: 204 });
        const user = userEvent.setup();
        renderSettings(<Workspace settings={saved} maestro={maestro} />);
        const circle = () => preview().querySelector('span[aria-hidden]') as HTMLElement;
        expect(circle()).toHaveTextContent('AC');
        const orange = circle().style.backgroundImage;

        await swatch(user, 'Cor do workspace', 'Verde');
        const green = circle().style.backgroundImage;
        expect(green).not.toBe(orange);

        await swatch(user, 'Cor do logo', 'Roxo');
        const purple = circle().style.backgroundImage;
        await swatch(user, 'Cor do workspace', 'Azul');
        expect(circle().style.backgroundImage).toBe(purple);

        await user.click(save());
        await waitFor(() => expect(fetch).toHaveBeenCalled());
        expect(sentBody(fetch)).toEqual({ workspace_name: 'Acme', color: '#2380f5', about: '', logo_color: '#8a3df0' });
    });

    it('follows the workspace color again once the two match', async () => {
        const fetch = stubFetch({ status: 204 });
        const user = userEvent.setup();
        renderSettings(<Workspace settings={{ ...saved, logoColor: '#8a3df0' }} maestro={maestro} />);

        await swatch(user, 'Cor do logo', 'Laranja');
        await user.click(save());

        await waitFor(() => expect(fetch).toHaveBeenCalled());
        expect(sentBody(fetch)).toMatchObject({ logo_color: null });
    });

    it('sends a chosen image with the rest, once, blocked while it goes', async () => {
        const request = pendingFetch();
        const user = userEvent.setup();
        renderSettings(<Workspace settings={saved} maestro={maestro} />);

        await cutAnImage(user);
        expect(image()).toBe('data:image/jpeg;base64,#ff7a1a');
        // It follows the color behind it until it is saved.
        await swatch(user, 'Cor do workspace', 'Verde');
        expect(image()).toBe('data:image/jpeg;base64,#17b765');

        await user.click(save());
        expect(screen.getByRole('button', { name: 'Trocar logo' })).toBeDisabled();
        expect(screen.getByRole('button', { name: 'Remover logo' })).toBeDisabled();
        expect(sentBody(request.fetch)).toMatchObject({ logo: 'data:image/jpeg;base64,#17b765' });
        request.finish();

        expect(await findToast('Alterações salvas.')).toBeInTheDocument();
        expect(screen.getByText('Tudo salvo.')).toBeInTheDocument();
    });

    it('removes the saved image', async () => {
        const fetch = stubFetch({ status: 204 });
        const user = userEvent.setup();
        renderSettings(<Workspace settings={withLogo} maestro={maestro} />);
        expect(image()).toBe(withLogo.logoUrl);

        await user.click(screen.getByRole('button', { name: 'Remover logo' }));
        expect(image()).toBeNull();
        expect(screen.getByRole('button', { name: 'Enviar logo' })).toHaveFocus();
        await user.click(save());

        await waitFor(() => expect(fetch).toHaveBeenCalled());
        expect(sentBody(fetch)).toMatchObject({ logo: null });
    });

    it('says beside the logo what the server refused', async () => {
        stubFetch({ status: 422, body: { errors: { logo: ['Imagem recusada.'] } } });
        const user = userEvent.setup();
        renderSettings(<Workspace settings={saved} maestro={maestro} />);

        await cutAnImage(user);
        await user.click(save());

        expect(await findAlert()).toHaveTextContent('Imagem recusada.');
    });

    it('keeps the image chosen on the first step until the answers are sent', async () => {
        shared.workspace = null;
        window.history.replaceState(null, '', '/onboarding');
        const fetch = stubFetch({ status: 204 });
        const user = userEvent.setup({ delay: null });
        renderPage(<Onboarding ownerEmail="ana@example.com" creationKey="key-1" />);
        const next = () => screen.getByRole('button', { name: 'Continuar' });
        const step = (name: string) => screen.findByRole('heading', { level: 1, name });

        await user.type(screen.getByRole('textbox', { name: 'Nome do workspace' }), 'Acme');
        await cutAnImage(user);
        await user.click(next());
        await step('Escolha o nome do seu maestro');
        await screen.findByRole('textbox', { name: 'Nome do maestro' });
        await user.click(screen.getByRole('button', { name: 'Voltar' }));
        await step('Vamos criar seu workspace');
        expect(image()).toBe('data:image/jpeg;base64,#ff7a1a');
        // The cut survived the trip, so it still takes the color.
        await swatch(user, 'Cor do workspace', 'Verde');
        expect(image()).toBe('data:image/jpeg;base64,#17b765');

        await user.click(next());
        await step('Escolha o nome do seu maestro');
        await user.click(next());
        await screen.findByRole('slider', { name: 'Nível de autonomia' });
        await user.click(next());
        await screen.findByRole('switch', { name: 'Participar da operação' });
        await user.click(next());
        await user.click(await screen.findByRole('button', { name: 'Pular' }));

        await waitFor(() => expect(fetch).toHaveBeenCalled());
        expect(sentBody(fetch)).toMatchObject({ logo: 'data:image/jpeg;base64,#17b765', logo_color: null });
    });
});
