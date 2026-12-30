import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Onboarding from '@/pages/Onboarding';
import { pendingFetch, renderPage } from '../support/app';
import { stubBrowser } from '../support/dom';
import { shared, visit } from '../support/inertia';

vi.mock('@inertiajs/react', async () => (await import('../support/inertia')).inertia);

beforeEach(() => {
    stubBrowser();
    shared.auth = { user: { id: 1, name: 'Ana' } };
    // A clean history for each test.
    window.history.replaceState(null, '', '/onboarding');
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.clearAllMocks();
});

const theme = () => document.documentElement.style.getPropertyValue('--color-brand');
const continueButton = () => screen.getByRole('button', { name: 'Continuar' });
const workspaceName = () => screen.getByRole('textbox', { name: 'Nome do workspace' });
const maestroName = () => screen.getByRole('textbox', { name: 'Nome do maestro' });
const title = (name: string) => screen.findByRole('heading', { level: 1, name });

/** Whether closing or reloading the tab would be questioned. */
function warnsOnUnload() {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);

    return event.defaultPrevented;
}

async function open() {
    // No pause between keystrokes: with every worker busy, the longer journeys neared the time limit.
    const user = userEvent.setup({ delay: null });
    renderPage(<Onboarding />);

    return user;
}

const swatch = (group: string, color: string) =>
    within(screen.getByRole('radiogroup', { name: group })).getByRole('radio', { name: color });

async function toSecondStep(user: ReturnType<typeof userEvent.setup>) {
    await user.type(workspaceName(), 'Agência Exemplo');
    await user.click(continueButton());
    await title('Escolha o nome do seu maestro');
}

describe('Onboarding', () => {
    it('shows the five steps with only the first one current', async () => {
        await open();
        const steps = within(screen.getByRole('navigation', { name: 'Etapas da configuração' })).getAllByRole(
            'listitem',
        );

        expect(steps.map((step) => step.dataset.state)).toEqual(['current', 'next', 'next', 'next', 'next']);
        expect(steps[0]).toHaveAttribute('aria-current', 'step');
    });

    it('names the maestro Tom until told otherwise', async () => {
        const user = await open();
        expect(screen.getByText('Tom')).toBeInTheDocument();
        expect(screen.getByText(/Eu sou o Tom, seu maestro/)).toBeInTheDocument();

        await toSecondStep(user);

        expect(maestroName()).toHaveValue('Tom');
        expect(screen.queryByDisplayValue('Maestro')).not.toBeInTheDocument();
    });

    it('does not advance without a valid name, and says why on the field', async () => {
        const user = await open();

        await user.click(continueButton());
        expect(workspaceName()).toHaveAttribute('aria-invalid', 'true');
        expect(workspaceName()).toHaveAccessibleDescription('Informe o nome do workspace.');
        expect(workspaceName()).toHaveFocus();

        await user.type(workspaceName(), 'a');
        await user.click(continueButton());
        expect(screen.getByRole('alert')).toHaveTextContent('Use pelo menos 2 caracteres.');
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Vamos criar seu workspace');
    });

    it('repaints the theme as soon as the accent changes, but not the logo mark', async () => {
        const user = await open();
        expect(theme()).toBe('');

        await user.click(screen.getByRole('radio', { name: 'Roxo' }));
        expect(theme()).toMatch(/^rgb\(/);
        expect(screen.getByTestId('logo-dot')).toHaveClass('bg-mark');

        fireEvent.change(screen.getByLabelText('Outra cor'), { target: { value: '#12b5b0' } });
        expect(screen.getByRole('radio', { name: 'Roxo' })).not.toBeChecked();

        await user.click(screen.getByRole('radio', { name: 'Laranja' }));
        expect(theme()).toBe('');
    });

    it('keeps every answer in memory when going back and forth', async () => {
        const user = await open();
        await user.click(screen.getByRole('radio', { name: 'Verde' }));
        await user.type(screen.getByRole('textbox', { name: /Sobre o seu negócio/ }), 'Fazemos sites.');
        await toSecondStep(user);

        await user.clear(maestroName());
        await user.type(maestroName(), 'Nina');
        await user.click(screen.getByRole('radio', { name: 'Triângulo' }));
        await user.click(swatch('Cor do maestro', 'Azul'));
        await user.click(swatch('Cor dos olhos', 'Verde'));
        await user.click(screen.getByRole('radio', { name: 'Brincalhão' }));
        expect(screen.getByText(/Prometo não desafinar/)).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'Voltar' }));
        await title('Vamos criar seu workspace');
        expect(workspaceName()).toHaveValue('Agência Exemplo');
        expect(screen.getByRole('textbox', { name: /Sobre o seu negócio/ })).toHaveValue('Fazemos sites.');
        expect(screen.getByRole('radio', { name: 'Verde' })).toBeChecked();

        await user.click(continueButton());
        await title('Escolha o nome do seu maestro');
        expect(maestroName()).toHaveValue('Nina');
        expect(screen.getByRole('radio', { name: 'Triângulo' })).toBeChecked();
        expect(swatch('Cor do maestro', 'Azul')).toBeChecked();
        expect(swatch('Cor dos olhos', 'Verde')).toBeChecked();
        expect(screen.getByRole('radio', { name: 'Brincalhão' })).toBeChecked();
    });

    it('changes only what the maestro says with the tone of voice', async () => {
        const user = await open();
        await toSecondStep(user);
        const character = () => document.querySelector('.onboarding-character')!.innerHTML;
        const before = character();

        for (const [tone, line] of [
            ['Mais sério', /Três itens aguardam a sua aprovação/],
            ['Brincalhão', /Prometo não desafinar/],
        ] as const) {
            await user.click(screen.getByRole('radio', { name: tone }));
            expect(screen.getByText(line)).toBeInTheDocument();
            expect(character()).toBe(before);
        }
    });

    it('repaints only the irises of the maestro with the eye color', async () => {
        const user = await open();
        await toSecondStep(user);
        const irises = () =>
            [...document.querySelectorAll('.onboarding-character [data-part="pupil"]')].map((pupil) =>
                pupil.getAttribute('data-color'),
            );
        const theme = document.documentElement.getAttribute('style');
        expect(irises()).toEqual([null, null]);

        await user.click(swatch('Cor dos olhos', 'Azul'));

        expect(irises()).toEqual(['#2380f5', '#2380f5']);
        expect(document.documentElement.getAttribute('style')).toBe(theme);
        expect(document.querySelectorAll('.onboarding-character canvas')).toHaveLength(2);
    });

    it('returns through the stepper, and through the browser, without losing anything', async () => {
        const user = await open();
        await toSecondStep(user);

        await user.click(screen.getByRole('button', { name: 'Workspace' }));
        await title('Vamos criar seu workspace');
        expect(workspaceName()).toHaveValue('Agência Exemplo');

        await user.click(continueButton());
        await title('Escolha o nome do seu maestro');
        window.history.back();
        await title('Vamos criar seu workspace');
        expect(workspaceName()).toHaveValue('Agência Exemplo');
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('blocks advancing from the second step and says why', async () => {
        const user = await open();
        await toSecondStep(user);

        expect(continueButton()).toBeDisabled();
        expect(continueButton()).toHaveAccessibleDescription(/próximos passos ainda não estão disponíveis/);
        await user.type(maestroName(), '{Enter}');
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Escolha o nome do seu maestro');
    });

    it('shows the name error when the person leaves it empty', async () => {
        const user = await open();
        await toSecondStep(user);

        await user.clear(maestroName());
        await user.tab();

        expect(maestroName()).toHaveAccessibleDescription('Dê um nome ao seu maestro.');
    });

    it('warns about a reload only once there is something to lose', async () => {
        const user = await open();
        expect(warnsOnUnload()).toBe(false);

        await user.type(workspaceName(), 'A');

        expect(warnsOnUnload()).toBe(true);
    });

    it('asks before the browser goes back past the first step', async () => {
        const user = await open();
        await user.type(workspaceName(), 'Agência');

        window.history.back();
        const dialog = await screen.findByRole('dialog', { name: 'Sair sem concluir?' });
        await user.click(within(dialog).getAllByRole('button', { name: 'Continuar aqui' }).at(-1)!);

        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(workspaceName()).toHaveValue('Agência');
        expect(warnsOnUnload()).toBe(true);
    });

    it('drops the answers and goes back once leaving is confirmed, even with nothing behind', async () => {
        const user = await open();
        await user.type(workspaceName(), 'Agência');
        window.history.back();
        const dialog = await screen.findByRole('dialog', { name: 'Sair sem concluir?' });
        // As in a tab that opened on this page.
        const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});

        await user.click(within(dialog).getByRole('button', { name: 'Sair mesmo assim' }));

        expect(back).toHaveBeenCalledOnce();
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(workspaceName()).toHaveValue('');
        expect(warnsOnUnload()).toBe(false);

        // What is typed next is protected again.
        back.mockRestore();
        await user.type(workspaceName(), 'Outra');
        expect(warnsOnUnload()).toBe(true);
        window.history.back();
        expect(await screen.findByRole('dialog', { name: 'Sair sem concluir?' })).toBeInTheDocument();
    });

    it('asks before signing out, and signs out once confirmed', async () => {
        const request = pendingFetch();
        const user = await open();
        await user.type(workspaceName(), 'Agência');

        await user.click(screen.getByRole('button', { name: 'Sair' }));
        expect(request.fetch).not.toHaveBeenCalled();
        await user.click(screen.getByRole('button', { name: 'Sair mesmo assim' }));
        expect(request.fetch).toHaveBeenCalledTimes(1);
        expect(screen.getByRole('button', { name: 'Sair mesmo assim' })).toBeDisabled();
        expect(warnsOnUnload()).toBe(false);

        request.finish();
        await waitFor(() => expect(visit).toHaveBeenCalledWith('/login', expect.anything()));
    });

    it('signs out without asking while nothing was filled in', async () => {
        const request = pendingFetch();
        const user = await open();

        await user.click(screen.getByRole('button', { name: 'Sair' }));

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(request.fetch).toHaveBeenCalledTimes(1);
    });

    it('goes on without a mascot of its own, and cancelling the upload keeps the shape', async () => {
        const user = await open();
        await toSecondStep(user);

        await user.click(screen.getByRole('button', { name: 'Seu próprio' }));
        const dialog = await screen.findByRole('dialog', { name: 'Seu próprio mascote' });
        expect(within(dialog).getByRole('button', { name: 'Usar este mascote' })).toBeDisabled();
        expect(within(dialog).getByRole('link', { name: 'Baixar o modelo' })).toHaveAttribute(
            'href',
            '/maestro-template-star.svg',
        );
        await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

        expect(screen.getByRole('radio', { name: 'Bolinha' })).toBeChecked();
    });

    it('uses an uploaded drawing with the eyes placed on it', async () => {
        const user = await open();
        await toSecondStep(user);
        await user.click(screen.getByRole('button', { name: 'Seu próprio' }));
        const dialog = await screen.findByRole('dialog');
        const input = dialog.querySelector('input[type="file"]')!;
        const drawing = (fill: string) =>
            new File(
                [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle r="5" fill="${fill}"/></svg>`],
                'mine.svg',
                { type: 'image/svg+xml' },
            );

        await user.upload(input as HTMLInputElement, drawing('#ff0000'));
        expect(await within(dialog).findByRole('alert')).toHaveTextContent('Use só branco ou currentColor.');

        await user.upload(input as HTMLInputElement, drawing('currentColor'));
        await within(dialog).findByRole('slider', { name: 'Tamanho' });
        const size = () => within(dialog).getByRole('slider', { name: 'Tamanho' });
        fireEvent.keyDown(size(), { key: 'ArrowRight' });
        expect(size()).toHaveAttribute('aria-valuenow', '105');
        const spacing = () => within(dialog).getByRole('slider', { name: 'Distância' });
        fireEvent.keyDown(spacing(), { key: 'ArrowLeft' });
        expect(spacing()).toHaveAttribute('aria-valuenow', '-5');

        await user.click(within(dialog).getByRole('button', { name: 'Usar este mascote' }));
        expect(screen.getByRole('radio', { name: 'Seu próprio' })).toBeChecked();
        expect(screen.getByRole('button', { name: 'Ajustar meu desenho' })).toBeInTheDocument();
    });

    it('lets a phone go straight to the first form', async () => {
        stubBrowser({ phone: true });
        await open();

        expect(screen.queryByText('Pré-visualização')).not.toBeInTheDocument();
    });
});
