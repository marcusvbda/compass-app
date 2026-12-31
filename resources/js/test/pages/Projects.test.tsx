import { QueryClientProvider } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { notify } from '@/lib/notify';
import Projects from '@/pages/Projects';
import { dismissToasts, findToast, renderPage, stubFetch } from '../support/app';
import { stubBrowser } from '../support/dom';
import { shared, signedIn, visit } from '../support/inertia';

vi.mock('@inertiajs/react', async () => (await import('../support/inertia')).inertia);

const example = 'Ex.: lançar a coleção de verão até fevereiro';
const field = () => screen.getByRole('textbox', { name: 'Seu primeiro objetivo' });

function renderProjects(role: 'owner' | 'operator', avatarUrl: string | null = null) {
    shared.auth = { user: { ...signedIn, avatarUrl } };
    shared.workspace = { id: 7, name: 'Acme', role };

    return renderPage(<Projects maestroName={role === 'owner' ? 'Nina' : undefined} />);
}

beforeEach(() => stubBrowser());

afterEach(async () => {
    await dismissToasts();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.clearAllMocks();
    shared.auth = { user: null };
    shared.workspace = null;
});

describe('the projects of an owner who has none', () => {
    it('asks for the first goal, and names the maestro', () => {
        const { container } = renderProjects('owner');

        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Aonde você quer chegar?');
        expect(
            screen.getByText('Você ainda não tem projetos. Conte o primeiro objetivo, e o Nina monta tudo com você.'),
        ).toBeVisible();
        expect(field()).toHaveAttribute('placeholder', example);
        expect(screen.getByRole('button', { name: 'Falar em vez de digitar' })).toBeEnabled();
        expect(screen.getByRole('button', { name: 'Enviar' })).toBeEnabled();
        expect(screen.getByText('Já sabe o que precisa ser feito?')).toBeVisible();
        expect(screen.getByRole('button', { name: 'Montar do meu jeito' })).toBeEnabled();
        // The drawing says nothing that the words do not.
        expect(container.querySelector('.land')).toHaveAttribute('aria-hidden', 'true');
    });

    it('has a shorter example on a phone', () => {
        stubBrowser({ phone: true });
        renderProjects('owner');

        expect(field()).toHaveAttribute('placeholder', 'Ex.: lançar a coleção de verão');
    });

    it.each(['Enviar', 'Falar em vez de digitar', 'Montar do meu jeito'])(
        'keeps what was typed after %s says it is not there yet',
        async (name) => {
            const fetch = stubFetch();
            const user = userEvent.setup();
            renderProjects('owner');
            await user.type(field(), 'Dobrar as vendas');

            await user.click(screen.getByRole('button', { name }));

            expect(await findToast('Ainda não implementado')).toBeVisible();
            expect(field()).toHaveValue('Dobrar as vendas');
            expect(fetch).not.toHaveBeenCalled();
            expect(visit).not.toHaveBeenCalled();
        },
    );

    it('sends with Enter', async () => {
        const user = userEvent.setup();
        renderProjects('owner');

        await user.type(field(), 'Dobrar as vendas{Enter}');

        expect(await findToast('Ainda não implementado')).toBeVisible();
        expect(field()).toHaveValue('Dobrar as vendas');
    });

    it.each(['', '   '])('does nothing when %j is sent', async (text) => {
        // The toasts keep what they announced, so what is asked of them is watched instead.
        const toast = vi.spyOn(notify, 'info');
        const user = userEvent.setup();
        renderProjects('owner');
        if (text) {
            await user.type(field(), text);
        }

        await user.click(screen.getByRole('button', { name: 'Enviar' }));
        await user.type(field(), '{Enter}');

        expect(toast).not.toHaveBeenCalled();
    });

    it('starts over with the text in another workspace', async () => {
        const user = userEvent.setup();
        const { rerender, client } = renderProjects('owner');
        await user.type(field(), 'Dobrar as vendas');
        shared.workspace = { id: 8, name: 'Outra', role: 'owner' };

        rerender(
            <QueryClientProvider client={client}>
                <Projects maestroName="Otto" />
            </QueryClientProvider>,
        );

        expect(field()).toHaveValue('');
    });
});

describe('the projects of an operator who is in none', () => {
    it('says where the next one will appear, with nothing to create', () => {
        renderProjects('operator');

        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Seu próximo projeto aparece aqui.');
        expect(
            screen.getByText(
                'Por enquanto, você não está em nenhum. Quando te chamarem, você vê o objetivo do time e a sua parte nele.',
            ),
        ).toBeVisible();
        expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
        expect(screen.queryByRole('button')).not.toBeInTheDocument();
        expect(screen.queryByText(/permissão/)).not.toBeInTheDocument();
    });

    it('asks for a photo of who has none', () => {
        renderProjects('operator');

        expect(screen.getByText('Enquanto isso, coloque sua foto. A equipe te acha mais rápido.')).toBeVisible();
        expect(screen.getByRole('link', { name: 'Completar perfil' })).toHaveAttribute('href', '/settings/account');
    });

    it('asks nothing of who has one', () => {
        renderProjects('operator', '/avatars/1');

        expect(screen.queryByText(/coloque sua foto/)).not.toBeInTheDocument();
        expect(screen.queryByRole('link')).not.toBeInTheDocument();
    });
});
