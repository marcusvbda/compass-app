import { QueryClientProvider } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MaestroAppearance } from '@/features/maestro/savedMaestro';
import type { Meeting } from '@/features/meeting/meeting';
import type { Proposal } from '@/features/meeting/proposal/proposal';
import { isJustStarted } from '@/features/projects/justStarted';
import MeetingPage from '@/pages/Meeting';
import { findAlert, pendingFetch, renderPage, sentBody, stubFetch } from '../../support/app';
import { stubBrowser } from '../../support/dom';
import { reload, shared, signedIn, visit } from '../../support/inertia';
import { meeting, turn } from '../../support/meeting';
import { changedProposal, proposal } from '../../support/proposal';

vi.mock('@inertiajs/react', async () => (await import('../../support/inertia')).inertia);

const maestro: MaestroAppearance = {
    name: 'Nina',
    shape: 'ball',
    eyeColor: '#17b765',
    eyes: null,
    skin: null,
    hasDrawing: false,
};

const page = (more: Partial<Meeting>) => (
    <MeetingPage
        maestro={maestro}
        dictation={false}
        meeting={meeting({ status: 'planned', planning: true, turn: null, ...more })}
    />
);
const open = (plan: Proposal) => renderPage(page({ plan }));
const button = (name: string | RegExp) => screen.getByRole('button', { name });
/** The plan comes in a file of its own. */
const opened = (title: string | RegExp) => screen.findByRole('heading', { level: 1, name: title });
const planned = /^No ar em 22 de janeiro/;

// Read ahead, so that a busy machine does not take longer than a test waits for it.
beforeAll(async () => {
    await import('@/features/meeting/proposal/ProposalScreen');
    await import('@/components/ui/ConfirmPopoverGlass');
});

beforeEach(() => {
    stubBrowser();
    vi.stubGlobal(
        'ResizeObserver',
        class {
            observe() {}
            unobserve() {}
            disconnect() {}
        },
    );
    shared.auth = { user: signedIn };
    shared.workspace = { id: 7, name: 'Acme', role: 'owner' };
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    shared.auth = { user: null };
    shared.workspace = null;
});

describe('the plan', () => {
    it('says what comes of it and what cannot slip, over a row for each person', async () => {
        open(proposal());

        expect(await opened('No ar em 22 de janeiro, com duas pessoas e quatro tarefas.')).toBeVisible();
        expect(screen.getByText(/cada dia perdido em “Fotos” tira a entrega da data/)).toBeVisible();
        const timeline = within(screen.getByRole('region', { name: 'O plano no tempo' }));
        expect(timeline.getByText('Caio')).toBeVisible();
        expect(timeline.getByText('11 a 15 jan')).toBeVisible();
        expect(timeline.getByText('11 e 12 jan')).toBeVisible();
        // The questions are over: what changes now is the plan.
        expect(screen.queryByRole('button', { name: /^Mudar/ })).not.toBeInTheDocument();
    });

    it('takes the focus that the meeting left when it comes after it', async () => {
        const { rerender, client } = renderPage(page({ status: 'thinking', plan: null }));

        rerender(
            <QueryClientProvider client={client}>{page({ status: 'planned', plan: proposal() })}</QueryClientProvider>,
        );

        await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus());
        expect(screen.getByRole('heading', { level: 1, name: planned })).toBeVisible();
    });

    it.each([
        ['leaves time to spare', proposal({ slack: 3 }), /Sobram 3 dias úteis até a data/],
        [
            'has nothing that can slip',
            proposal({ tasks: proposal().tasks.filter((task) => task.critical) }),
            /^Aqui nada pode atrasar/,
        ],
    ])('says so when it %s', async (_, plan, words) => {
        open(plan);
        await opened(planned);

        expect(screen.getByText(words)).toBeVisible();
    });

    it('is a list from top to bottom on a phone', async () => {
        stubBrowser({ phone: true });
        open(proposal());
        await opened(planned);

        const steps = within(screen.getByRole('list', { name: 'O plano no tempo' })).getAllByRole('listitem');
        expect(steps.map((step) => step.querySelector('b')?.textContent)).toEqual([
            'Começo',
            'Fechar a lista',
            'Fotos',
            'Textos',
            'Publicar',
            '22 de janeiro',
        ]);
        expect(within(steps[2]).getByText('Caio')).toBeVisible();
    });

    it('shows whose work nobody has', async () => {
        const plan = proposal();
        open(
            proposal({
                people: [...plan.people, { ...plan.people[0], id: 0, name: '', you: false }],
                tasks: [...plan.tasks, { ...plan.tasks[2], key: 'loose', title: 'Solta', person: 0 }],
            }),
        );
        await opened('No ar em 22 de janeiro, com duas pessoas e cinco tarefas.');

        expect(screen.getByText('Sem responsável')).toBeVisible();
    });
});

describe('approving', () => {
    it('sends what was seen, once, and opens the project', async () => {
        const { fetch, finish } = pendingFetch();
        const user = userEvent.setup();
        open(proposal());
        await opened(planned);

        await user.click(button('Aprovar plano'));
        await user.click(button('Aprovar plano'));
        expect(button('Aprovar plano')).toHaveAttribute('aria-busy', 'true');
        expect(button('Rejeitar')).toBeDisabled();
        finish({ status: 200, body: { project: 40 } });

        await waitFor(() => expect(visit).toHaveBeenCalledWith('/projects/40', expect.anything()));
        expect(fetch).toHaveBeenCalledOnce();
        expect(fetch.mock.calls[0]?.[0]).toBe('/meetings/3/approval');
        expect(sentBody(fetch)).toEqual({ plan: 11, seal: 'seal-11' });
        expect(isJustStarted(40)).toBe(true);
    });

    it('reads the plan again and explains when it is not the same anymore', async () => {
        stubFetch({ status: 409, body: { code: 'plan_changed' } });
        const user = userEvent.setup();
        open(proposal());
        await opened(planned);

        await user.click(button('Aprovar plano'));

        expect(await findAlert()).toHaveTextContent('O plano mudou desde que você abriu.');
        expect(reload).toHaveBeenCalledWith(expect.objectContaining({ only: ['meeting'] }));
        expect(visit).not.toHaveBeenCalled();
        expect(button('Aprovar plano')).toBeEnabled();
    });
});

describe('rejecting', () => {
    it('asks first, and then ends the meeting', async () => {
        const fetch = stubFetch({});
        const user = userEvent.setup();
        open(proposal());
        await opened(planned);

        await user.click(button('Rejeitar'));
        const question = within(await screen.findByRole('dialog', { name: 'Rejeitar este plano?' }));
        expect(question.getByText(/nenhum projeto é criado/)).toBeInTheDocument();
        expect(fetch).not.toHaveBeenCalled();
        await user.click(question.getByRole('button', { name: 'Rejeitar' }));

        await waitFor(() => expect(visit).toHaveBeenCalledWith('/projects', expect.anything()));
        expect(fetch.mock.calls[0]?.[0]).toBe('/meetings/3/rejection');
    });
});

describe('a change to the plan', () => {
    it('is asked in the person’s own words', async () => {
        const fetch = stubFetch({});
        const user = userEvent.setup();
        open(proposal());
        await opened(planned);

        await user.type(screen.getByRole('textbox', { name: 'Peça um ajuste ao Nina' }), 'Vou estar de férias{Enter}');

        await waitFor(() => expect(reload).toHaveBeenCalled());
        expect(fetch.mock.calls[0]?.[0]).toBe('/meetings/3/plans');
        expect(sentBody(fetch)).toEqual({ plan: 11, text: 'Vou estar de férias', spoken: false });
    });

    it('keeps what was asked on the screen while the maestro thinks, and the plan under it', async () => {
        open(proposal({ change: { status: 'thinking', request: { text: 'Vou estar de férias', spoken: false } } }));

        await opened('Vendo o que muda no plano');
        expect(screen.getByText('Vou estar de férias')).toBeVisible();
        expect(screen.getByText('O plano abaixo continua valendo enquanto isso.')).toBeVisible();
        expect(screen.getByText('11 a 15 jan')).toBeVisible();
        expect(screen.queryByRole('button', { name: 'Aceitar mudança' })).not.toBeInTheDocument();
    });

    it('shows only what changes, the old days beside the new, and takes it', async () => {
        const fetch = stubFetch({});
        const user = userEvent.setup();
        open(changedProposal());

        await opened('Uma tarefa muda, e 22 de janeiro continua de pé.');
        expect(screen.getByText('A Ana escreve na volta. As outras três ficam iguais.')).toBeVisible();
        const changed = screen.getByText('Textos').closest('li') as HTMLElement;
        expect(changed).toHaveAttribute('data-changed', 'true');
        expect(within(changed).getByText('11 e 12 jan').tagName).toBe('S');
        expect(within(changed).getByText('13 e 14 jan')).toBeVisible();
        expect(screen.getByText('Fotos').closest('li')).toHaveAttribute('data-same', 'true');
        expect(screen.getByText('Férias')).toBeVisible();
        expect(screen.queryByRole('button', { name: 'Aprovar plano' })).not.toBeInTheDocument();

        await user.click(button('Aceitar mudança'));
        await waitFor(() => expect(reload).toHaveBeenCalled());
        expect(fetch.mock.calls[0]).toEqual(['/meetings/3/plans/12', expect.objectContaining({ method: 'PUT' })]);
    });

    it('can be left aside, on a phone too', async () => {
        stubBrowser({ phone: true });
        const fetch = stubFetch({});
        const user = userEvent.setup();
        open(
            changedProposal({
                dropped: [{ key: 'old', title: 'Fotos extras', person: 2, start: '2027-01-15', end: '2027-01-15' }],
            }),
        );
        await opened('Duas tarefas mudam, e 22 de janeiro continua de pé.');
        expect(screen.getByText('Fotos extras').tagName).toBe('S');
        expect(screen.getByText('Sai do plano')).toBeVisible();

        await user.click(button('Deixar como estava'));

        await waitFor(() => expect(reload).toHaveBeenCalled());
        expect(fetch.mock.calls[0]).toEqual(['/meetings/3/plans', expect.objectContaining({ method: 'DELETE' })]);
    });

    it('says why the maestro could not, and tries again', async () => {
        const fetch = stubFetch({});
        const user = userEvent.setup();
        open(
            proposal({
                change: {
                    status: 'failed',
                    failure: 'timeout',
                    request: { text: 'Vou estar de férias', spoken: false },
                },
                kept: true,
            }),
        );
        expect(await findAlert()).toHaveTextContent('O seu pedido está salvo, e o plano continua como estava.');
        expect(screen.getByText('Vou estar de férias')).toBeVisible();

        await user.click(button('Tentar de novo'));

        await waitFor(() => expect(reload).toHaveBeenCalled());
        expect(fetch.mock.calls[0]?.[0]).toBe('/meetings/3/plan-attempts');
    });
});

describe('a plan that does not fit', () => {
    const shortage = {
        day: '2027-02-05',
        available: 25,
        needed: 38,
        missing: 13,
        queue: [{ key: 'photos', name: 'Fotos', days: 38 }],
        parallel: [],
        estimated: true,
        ways: [
            {
                way: 'move' as const,
                title: '',
                consequence: 'O resultado chega mais tarde.',
                submit: '',
                day: '2027-02-26',
                needed: 38,
                slack: 0,
            },
        ],
    };
    const late = turn('deadline', { question: 'Mudamos o tamanho ou a data?', shortage });

    it('is never shown: what has to give is decided first', async () => {
        const fetch = stubFetch({});
        const user = userEvent.setup();
        open(proposal({ late }));

        await opened('Mudamos o tamanho ou a data?');
        expect(screen.queryByRole('region', { name: 'O plano no tempo' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Aprovar plano' })).not.toBeInTheDocument();
        // Nothing was asked yet, and nothing is there to go back to.
        expect(document.querySelector('.talk-sent')).toBeNull();
        expect(screen.queryByRole('button', { name: 'Deixar como estava' })).not.toBeInTheDocument();

        await user.click(button('Mudar para o dia 26'));
        await waitFor(() => expect(reload).toHaveBeenCalled());
        expect(fetch.mock.calls[0]).toEqual(['/meetings/3/plans/11', expect.objectContaining({ method: 'PUT' })]);
        expect(sentBody(fetch)).toEqual({ way: 'move' });
    });

    it('sends the durations that were corrected together', async () => {
        const fetch = stubFetch({});
        const user = userEvent.setup();
        open(proposal({ late }));

        await user.click(await screen.findByRole('button', { name: 'Ver e corrigir' }));
        const dialog = within(await screen.findByRole('dialog', { name: 'Quanto tempo leva cada etapa' }));
        await user.click(dialog.getByRole('button', { name: 'Diminuir: Definir' }));
        await user.click(dialog.getByRole('button', { name: 'Diminuir: Fotos' }));
        await user.click(dialog.getByRole('button', { name: 'Refazer a conta' }));

        await waitFor(() => expect(reload).toHaveBeenCalled());
        expect(fetch.mock.calls[0]?.[0]).toBe('/meetings/3/plans/11/durations');
        expect(sentBody(fetch)).toEqual({ days: { list: 3, photos: 9 } });
    });

    it('goes back to the plan there was when it came from a change', async () => {
        const fetch = stubFetch({});
        const user = userEvent.setup();
        open(changedProposal({ late }));
        await opened('Mudamos o tamanho ou a data?');
        expect(screen.getByText('Vou estar de férias')).toBeVisible();

        await user.click(button('Deixar como estava'));

        await waitFor(() => expect(reload).toHaveBeenCalled());
        expect(fetch.mock.calls[0]).toEqual(['/meetings/3/plans', expect.objectContaining({ method: 'DELETE' })]);
    });
});
