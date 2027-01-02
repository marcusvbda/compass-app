import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MaestroAppearance } from '@/features/maestro/savedMaestro';
import type { ProjectBoard } from '@/features/projects/board/board';
import { forgetStart, noteStart } from '@/features/projects/justStarted';
import Project from '@/pages/Project';
import { dismissToasts, findToast, renderPage, stubFetch } from '../support/app';
import { board, boardTask } from '../support/board';
import { stubBrowser } from '../support/dom';
import { shared, signedIn } from '../support/inertia';

vi.mock('@inertiajs/react', async () => (await import('../support/inertia')).inertia);

const maestro: MaestroAppearance = {
    name: 'Nina',
    shape: 'ball',
    eyeColor: '#17b765',
    eyes: null,
    skin: null,
    hasDrawing: false,
};

function open(more: Partial<ProjectBoard> = {}, role = 'owner') {
    shared.workspace = { id: 7, name: 'Acme', role };

    return renderPage(<Project board={board(more)} maestro={maestro} dictation={false} />);
}

const column = (name: string) => within(screen.getByRole('region', { name: new RegExp(`^${name}`) }));
const card = (title: string) =>
    within(screen.getByRole('heading', { level: 3, name: new RegExp(`^${title}`) }).closest('li') as HTMLElement);

/** Opens the menu of three dots, and returns what it offers. */
async function options(user: ReturnType<typeof userEvent.setup>, name: string) {
    await user.click(screen.getByRole('button', { name }));

    return (await screen.findAllByRole('menuitem')).map((item) => item.textContent);
}

// The menus come in files of their own. Read ahead, so that a busy machine does
// not take longer than a test waits for them.
beforeAll(async () => {
    await import('@/features/projects/board/TaskMenu');
    await import('@/features/projects/board/ProjectMenu');
});

beforeEach(() => {
    stubBrowser();
    shared.auth = { user: signedIn };
});

afterEach(async () => {
    await dismissToasts();
    forgetStart();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    shared.auth = { user: null };
    shared.workspace = null;
});

describe('the board', () => {
    it('has the columns in order, each with its tasks', () => {
        open();

        expect(screen.getByRole('heading', { level: 1, name: 'Linha nova' })).toBeVisible();
        expect(screen.getByText('Três tarefas, duas pessoas. No ar em 26 de fevereiro.')).toBeVisible();
        expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
            'A fazer 3',
            'Fazendo 0',
            'Feito 0',
        ]);
        expect(column('A fazer').getAllByRole('listitem')).toHaveLength(3);
        expect(column('Fazendo').getByText('A tarefa vem para cá quando alguém começa.')).toBeVisible();
        // What the workspace wrote about a column is worth more than our words.
        expect(column('Feito').getByText('Entregue e aceito.')).toBeVisible();
    });

    it('makes the next task stand out where it is, with its details and its day', () => {
        open();
        const next = card('Fechar a lista');

        expect(next.getByText('Detalhe de Fechar a lista.')).toBeVisible();
        expect(next.getByText('Até sexta-feira, 8 de janeiro')).toBeVisible();
        expect(next.getByText('Você')).toBeVisible();
        expect(next.getByRole('heading')).toHaveAccessibleName('Fechar a lista, não pode atrasar');
        expect(card('Fotografar').queryByText(/Detalhe/)).not.toBeInTheDocument();
        expect(card('Fotografar').getByText('11 a 22 jan')).toBeVisible();
        expect(card('Conferir').getByText('Sem responsável')).toBeVisible();
    });

    it('takes a board without anything to do', () => {
        open({ tasks: [], people: [], next: 0 });

        expect(screen.getByText('Nenhuma tarefa. No ar em 26 de fevereiro.')).toBeVisible();
        expect(column('A fazer').getByText('Nada espera para começar.')).toBeVisible();
    });
});

describe('the first opening', () => {
    it.each([
        ['whose it is', {}, 'Valendo! A primeira é sua, e é para sexta-feira.'],
        ['that it is someone else’s', { next: 2 }, 'Valendo! A primeira é com Caio, e é para 22 de janeiro.'],
        [
            'that it is nobody’s, and for today',
            { tasks: [boardTask(3, 'Conferir', { personId: null, endsOn: '2027-01-04' })], next: 3 },
            'Valendo! A primeira ainda não tem responsável, e é para hoje.',
        ],
    ])('has the maestro saying which task is first, and %s', (_, more, words) => {
        noteStart(40);
        open(more);

        expect(screen.getByText(words)).toBeVisible();
    });

    it('happens once', () => {
        noteStart(40);
        open().unmount();
        open();

        expect(screen.queryByText(/^Valendo!/)).not.toBeInTheDocument();
    });

    it('is not the one of another project', () => {
        noteStart(41);
        open();

        expect(screen.queryByText(/^Valendo!/)).not.toBeInTheDocument();
    });
});

describe('what is not there yet', () => {
    it('is said when the next task is started', async () => {
        const fetch = stubFetch();
        const user = userEvent.setup();
        open();

        await user.click(screen.getByRole('button', { name: 'Começar' }));

        expect(await findToast('Ainda não implementado')).toBeVisible();
        expect(fetch).not.toHaveBeenCalled();
    });

    it('is offered to who runs the workspace on any task, and delivering only on their own', async () => {
        const user = userEvent.setup();
        open();

        await expect(options(user, 'Opções de Fechar a lista')).resolves.toEqual([
            'Começar ou mover',
            'Entregar',
            'Revisar entrega',
        ]);
        await user.keyboard('{Escape}');
        await expect(options(user, 'Opções de Fotografar')).resolves.toEqual(['Começar ou mover', 'Revisar entrega']);
        await user.click(screen.getByRole('menuitem', { name: 'Revisar entrega' }));
        expect(await findToast('Ainda não implementado')).toBeVisible();
    });

    it('gives an operator a say over their own tasks alone', async () => {
        const user = userEvent.setup();
        open({}, 'operator');

        expect(screen.queryByRole('button', { name: 'Opções do projeto' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Opções de Fotografar' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Opções de Conferir' })).not.toBeInTheDocument();
        await expect(options(user, 'Opções de Fechar a lista')).resolves.toEqual(['Começar ou mover', 'Entregar']);
    });

    it('does not let an operator start the task of someone else', () => {
        open({ next: 2 }, 'operator');

        expect(screen.queryByRole('button', { name: 'Começar' })).not.toBeInTheDocument();
    });

    it('has the alerts in the menu of the project', async () => {
        const user = userEvent.setup();
        open();

        await expect(options(user, 'Opções do projeto')).resolves.toEqual(['Avisar quando atrasar']);
        await user.click(screen.getByRole('menuitem'));
        expect(await findToast('Ainda não implementado')).toBeVisible();
    });

    it('keeps what was written to the maestro', async () => {
        const user = userEvent.setup();
        open();
        const field = screen.getByRole('textbox', { name: 'Peça algo ao Nina ou conte o que aconteceu' });

        await user.type(field, 'A câmera quebrou{Enter}');

        expect(await findToast('Ainda não implementado')).toBeVisible();
        expect(field).toHaveValue('A câmera quebrou');
    });
});
