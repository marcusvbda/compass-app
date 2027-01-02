import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Meeting, TurnOption } from '@/features/meeting/meeting';
import type { MaestroAppearance } from '@/features/maestro/savedMaestro';
import MeetingPage from '@/pages/Meeting';
import { dismissToasts, findAlert, findToast, pendingFetch, renderPage, sentBody, stubFetch } from '../../support/app';
import { stubBrowser } from '../../support/dom';
import { reload, shared, signedIn } from '../../support/inertia';
import { answered, line, meeting, revision, turn } from '../../support/meeting';

vi.mock('@inertiajs/react', async () => (await import('../../support/inertia')).inertia);

const maestro: MaestroAppearance = {
    name: 'Nina',
    shape: 'ball',
    eyeColor: '#17b765',
    eyes: null,
    skin: null,
    hasDrawing: false,
};

const open = (more: Partial<Meeting> = {}) =>
    renderPage(<MeetingPage maestro={maestro} dictation={false} meeting={meeting(more)} />);
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const plan = () => within(screen.getByRole('region', { name: 'O plano até aqui' }));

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

afterEach(async () => {
    await dismissToasts();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    shared.auth = { user: null };
    shared.workspace = null;
});

describe('answering', () => {
    it('sends the number that was suggested, or another inside its limits', async () => {
        const fetch = stubFetch({});
        const user = userEvent.setup();
        open();
        const amount = screen.getByRole('textbox', { name: 'E agora? (peças)' });
        expect(amount).toHaveValue('20');
        expect(screen.getByText('a linha nova').tagName).toBe('MARK');

        await user.click(button('Aumentar: E agora?'));
        await user.clear(amount);
        expect(button('Responder')).toBeDisabled();
        await user.type(amount, '9x9');
        expect(button('Responder')).toBeDisabled();
        await user.tab();
        expect(amount).toHaveValue('50');
        await user.click(button('Responder'));

        expect(fetch.mock.calls[0]?.[0]).toBe('/meetings/3/turns/9/answer');
        expect(sentBody(fetch)).toEqual({ number: 50 });
        await waitFor(() => expect(reload).toHaveBeenCalledWith(expect.objectContaining({ only: ['meeting'] })));
    });

    it('blocks the whole turn while an answer is on its way', async () => {
        const { fetch, finish } = pendingFetch();
        const user = userEvent.setup();
        open({
            topics: [answered(1, 'Peças', turn('number'), '20 peças'), { label: 'Dia', current: true, value: {} }],
        });

        await user.click(button('Responder'));
        await user.keyboard('{Enter}');

        expect(button('Responder')).toHaveAttribute('aria-busy', 'true');
        expect(button('Mudar: Peças')).toBeDisabled();
        expect(screen.getByRole('textbox')).toBeDisabled();
        expect(fetch).toHaveBeenCalledOnce();
        await act(async () => finish());
    });

    const options: TurnOption[] = [
        { label: 'Prontas', consequence: 'Ganha tempo.' },
        { label: 'Faltam', consequence: 'Pesa.', amount: { unit: 'fotos', min: 1, max: 9, suggested: 4 } },
        { label: 'Toda semana', consequence: 'É uma rotina.', routine: true },
    ];

    it('asks how many inside the option that needs it', async () => {
        const fetch = stubFetch({});
        const user = userEvent.setup();
        open({ turn: turn('options', { options }) });
        expect(button('Responder')).toBeDisabled();

        await user.click(screen.getByRole('radio', { name: /Faltam/ }));
        await user.click(button('Diminuir: fotos'));
        await user.click(button('Responder'));

        expect(sentBody(fetch)).toEqual({ option: 1, number: 3 });
    });

    it('does not start a routine yet, and says so', async () => {
        const fetch = stubFetch();
        const user = userEvent.setup();
        open({ turn: turn('options', { options }) });

        await user.click(screen.getByRole('radio', { name: /Toda semana/ }));
        await user.click(button('Montar como rotina'));

        expect(await findToast('Ainda não implementado')).toBeVisible();
        expect(fetch).not.toHaveBeenCalled();
    });

    it('rewrites a vague goal with the choice, with both numbers or none', async () => {
        const fetch = stubFetch({});
        const user = userEvent.setup();
        open({
            goal: { text: 'Quero melhorar as vendas', understood: [], unclear: 'melhorar' },
            turn: turn('options', {
                options: [
                    {
                        label: 'Mais pedidos',
                        consequence: 'Busca gente.',
                        measure: 'Pedidos',
                        goal: 'Ir de {from} para {to} pedidos',
                        goalUnknown: 'Ter mais pedidos',
                    },
                ],
            }),
        });
        expect(screen.getByText('melhorar')).toHaveAttribute('data-unclear');

        await user.click(screen.getByRole('radio', { name: /Mais pedidos/ }));
        expect(screen.getByText('Ter mais pedidos')).toBeVisible();
        await user.type(screen.getByLabelText('Pedidos: hoje'), '40');
        expect(button('Responder')).toBeDisabled();
        await user.type(screen.getByLabelText('Pedidos: quero chegar a'), '80');
        expect(screen.getByText(/^Ir de/)).toHaveTextContent('Ir de 40 para 80 pedidos');
        await user.click(button('Responder'));

        expect(sentBody(fetch)).toEqual({ option: 0, from: 40, to: 80 });
    });

    it('chooses a person by what is known of them', async () => {
        const fetch = stubFetch({});
        const user = userEvent.setup();
        const person = { nextDue: null, responsibilities: '', avatarColor: null, avatarUrl: null, openTasks: 0 };
        open({
            turn: turn('person', {
                people: [
                    { ...person, id: 11, name: 'Ana Prado', you: true, position: 'Dona' },
                    { ...person, id: 12, name: 'Caio Lima', you: false, position: 'Designer', openTasks: 2 },
                ],
            }),
        });
        expect(screen.getByRole('radio', { name: /Ana Prado.*você.*Nenhuma tarefa aberta/ })).toBeVisible();

        await user.click(screen.getByRole('radio', { name: /Caio Lima.*2 tarefas abertas/ }));
        await user.click(button('Fica com Caio'));

        expect(sentBody(fetch)).toEqual({ person: 12 });
    });

    const split = { total: 24, unit: 'peças', left: 'loja', right: 'site', suggested: 12, alternatives: ['Não sei'] };

    it('takes from one half what goes to the other', async () => {
        const fetch = stubFetch({});
        const user = userEvent.setup();
        open({ turn: turn('split', { split, submit: 'Dividir assim' }) });

        await user.click(button('Aumentar: site, peças'));
        expect(screen.getByRole('textbox', { name: 'loja, peças' })).toHaveValue('11');
        await user.click(button('Dividir assim'));

        expect(sentBody(fetch)).toEqual({ number: 11 });
    });

    it('takes an answer that does not share', async () => {
        const fetch = stubFetch({});
        open({ turn: turn('split', { split }) });

        await userEvent.click(button('Não sei'));

        expect(sentBody(fetch)).toEqual({ text: 'Não sei', spoken: false });
    });

    it('answers yes or no with one click', async () => {
        const fetch = stubFetch({});
        open({ turn: turn('yes_no') });

        await userEvent.click(button('Não'));

        expect(sentBody(fetch)).toEqual({ yes: false });
    });

    it('explains an answer that the server refused, and keeps it', async () => {
        stubFetch({ status: 422, body: { errors: { answer: ['Não serve.'] } } });
        open();

        await userEvent.click(button('Responder'));

        expect(await findAlert()).toHaveTextContent('Não serve.');
        expect(screen.getByRole('textbox')).toHaveValue('20');
    });

    it('reads the meeting again when another tab took it further', async () => {
        stubFetch({ status: 409, body: { code: 'meeting_moved_on' } });
        open();

        await userEvent.click(button('Responder'));

        expect(await findAlert()).toHaveTextContent('A reunião já tinha andado em outra aba.');
        expect(reload).toHaveBeenCalled();
    });
});

describe('choosing a day', () => {
    const calendar = {
        suggested: '2027-01-29',
        tight: 'Fotos',
        days: [
            { date: '2027-01-27', state: 'no', workdays: 18, slack: -2 },
            { date: '2027-01-28', state: 'cut', workdays: 19, slack: -1 },
            { date: '2027-01-29', state: 'fits', workdays: 20, slack: 0 },
            { date: '2027-01-30', state: 'off', workdays: 20, slack: 0 },
            { date: '2027-01-31', state: 'off', workdays: 20, slack: 0 },
            { date: '2027-02-01', state: 'fits', workdays: 21, slack: 1 },
        ],
    } satisfies NonNullable<ReturnType<typeof turn>['calendar']>;
    const day = (name: string) => button(new RegExp(`${name}$`));

    it('says what each day means, and sends the chosen one', async () => {
        const fetch = stubFetch({});
        const user = userEvent.setup();
        open({ turn: turn('date', { calendar }) });
        expect(screen.getByText('dias úteis, já sem os feriados').previousSibling).toHaveTextContent('20');
        expect(screen.getByText(/“Fotos” não pode atrasar/)).toBeVisible();

        await user.click(day('28 de janeiro, só cortando algo'));
        expect(screen.getByText(/Só cabe cortando uma parte/).previousSibling).toHaveTextContent('1');
        expect(button('Quero o dia 28')).toBeEnabled();
        await user.click(day('29 de janeiro, cabe'));
        await user.click(button('Fechar no dia 29'));

        expect(sentBody(fetch)).toEqual({ date: '2027-01-29' });
    });

    it('moves with the arrows, over the days off and into the next month', async () => {
        const user = userEvent.setup();
        open({ turn: turn('date', { calendar }) });
        day('29 de janeiro, cabe').focus();

        await user.keyboard('{ArrowRight}');
        expect(day('30 de janeiro, não é dia útil')).toHaveFocus();
        await user.keyboard('{Enter}');
        expect(button('Fechar no dia 29')).toBeVisible();
        await user.keyboard('{ArrowRight}{ArrowRight}');

        expect(day('1 de fevereiro, cabe')).toHaveFocus();
        expect(screen.getByRole('grid', { name: 'Fevereiro' })).toBeVisible();
        await user.keyboard('{ArrowDown}');
        expect(day('1 de fevereiro, cabe')).toHaveFocus();
    });

    it('corrects the durations behind the count', async () => {
        const fetch = stubFetch({});
        const user = userEvent.setup();
        open({ turn: turn('date', { calendar }) });

        await user.click(button('Ver e corrigir'));
        const dialog = within(await screen.findByRole('dialog', { name: 'Quanto tempo leva cada etapa' }));
        expect(dialog.getByText('Você corrigiu')).toBeVisible();
        expect(dialog.getByRole('button', { name: 'Refazer a conta' })).toBeDisabled();
        await user.click(dialog.getByRole('button', { name: 'Aumentar: Definir' }));
        await user.click(dialog.getByRole('button', { name: 'Refazer a conta' }));

        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(fetch.mock.calls.map(([url, init]) => [url, init?.method])).toEqual([
            ['/meetings/3/stages/list', 'PUT'],
        ]);
        expect(sentBody(fetch)).toEqual({ days: 5 });
    });
});

describe('a day that does not fit', () => {
    it('shows what is in line, and sends the way out', async () => {
        const fetch = stubFetch({});
        open({
            turn: turn('deadline', {
                shortage: {
                    day: '2027-02-05',
                    available: 25,
                    needed: 38,
                    missing: 13,
                    queue: [
                        { key: 'list', name: 'Definir', days: 20 },
                        { key: 'photos', name: 'Fotos', days: 18 },
                    ],
                    parallel: ['Textos'],
                    ways: [
                        {
                            way: 'cut',
                            title: 'Só as principais',
                            consequence: 'O resto vem depois.',
                            submit: 'Fazer com menos',
                            day: '2027-02-05',
                            needed: 22,
                            slack: 3,
                        },
                        {
                            way: 'move',
                            title: '',
                            consequence: '',
                            submit: '',
                            day: '2027-02-26',
                            needed: 38,
                            slack: 0,
                        },
                    ],
                },
            }),
        });
        expect(screen.getByText('faltam', { exact: false })).toHaveTextContent('faltam 13');
        expect(screen.getByText(/corre ao mesmo tempo/)).toHaveTextContent('38 dias úteis em fila. Textos corre');
        expect(screen.getByRole('heading', { name: 'Tudo, em 26 de fevereiro' })).toBeVisible();
        expect(screen.getByText(/não sobra nenhum/)).toBeVisible();
        expect(screen.queryByRole('button', { name: 'Responder' })).not.toBeInTheDocument();

        await userEvent.click(button('Fazer com menos'));

        expect(sentBody(fetch)).toEqual({ way: 'cut' });
    });
});

describe('while the maestro thinks, and when it fails', () => {
    it('keeps what was said on the screen', () => {
        open({ status: 'thinking', turn: null, sent: { text: '24 peças', spoken: false } });

        expect(screen.getByText('24 peças')).toBeVisible();
        expect(screen.getByText('Nina está pensando.')).toHaveAttribute('role', 'status');
        expect(screen.queryByRole('button', { name: 'Responder' })).not.toBeInTheDocument();
    });

    it('says why, that nothing was lost, and tries again', async () => {
        const fetch = stubFetch({});
        open({ status: 'failed', failure: 'timed_out', turn: null, sent: { text: '24 peças', spoken: false } });

        expect(await findAlert()).toHaveTextContent(
            'Demorei demais para responder. Tente de novo. O que você respondeu está salvo.',
        );
        expect(screen.getByText('24 peças')).toBeVisible();
        await userEvent.click(button('Tentar de novo'));

        expect(fetch.mock.calls[0]?.[0]).toBe('/meetings/3/attempts');
    });

    it('says when the connection is gone', () => {
        open();
        expect(screen.queryByText(/Sem conexão/)).not.toBeInTheDocument();

        vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
        act(() => void window.dispatchEvent(new Event('offline')));
        expect(screen.getByText(/Sem conexão. O que você respondeu está salvo/)).toBeVisible();

        vi.mocked(vi.spyOn(navigator, 'onLine', 'get')).mockReturnValue(true);
        act(() => void window.dispatchEvent(new Event('online')));
        expect(screen.queryByText(/Sem conexão/)).not.toBeInTheDocument();
        vi.restoreAllMocks();
    });
});

describe('going back', () => {
    const pieces = turn('number', { question: 'Quantas?', number: { unit: 'peças', min: 1, max: 50, suggested: 20 } });
    const topics = [
        answered(1, 'Peças', pieces, '24 peças', { number: 24 }),
        answered(4, 'Data', turn('date'), '26 de fevereiro', { date: '2027-02-26' }),
        { label: 'Aprovação', current: true, value: {} },
    ];

    it('opens an answer as it was, and asks what would change', async () => {
        const fetch = stubFetch({});
        const user = userEvent.setup();
        open({ topics });

        await user.click(button('Mudar: Peças'));
        expect(screen.getByRole('heading', { level: 1, name: 'Quantas?' })).toBeVisible();
        expect(screen.getByRole('textbox')).toHaveValue('24');
        expect(screen.getByText('Peças').closest('li')).toHaveAttribute('aria-current', 'step');
        await user.click(button('Diminuir: Quantas?'));
        await user.click(button('Ver o que muda'));

        expect(fetch.mock.calls[0]?.[0]).toBe('/meetings/3/revisions');
        expect(sentBody(fetch)).toEqual({ turn: 1, number: 23 });
    });

    it('leaves it as it was without asking the server', async () => {
        const fetch = stubFetch();
        const user = userEvent.setup();
        open({ topics });

        await user.click(button('Mudar: Peças'));
        await user.click(button('Deixar como estava'));

        expect(screen.getByRole('heading', { level: 1, name: 'E agora?' })).toBeVisible();
        expect(fetch).not.toHaveBeenCalled();
    });

    it('shows what stays and what falls before anything changes', async () => {
        const fetch = stubFetch({});
        const { container } = open({ topics, revision: revision(), line: line({ slack: 2 }) });

        expect(screen.getByText('24 peças').tagName).toBe('S');
        expect(screen.getByText('14 peças')).toBeVisible();
        expect(screen.getByText('Caio Lima').tagName).toBe('S');
        expect(screen.getByText('Não vale mais.')).toBeVisible();
        expect(screen.getByText('Sobra tempo')).toBeVisible();
        expect(screen.getByText('Não precisa mais. Sigo para a próxima.')).toBeVisible();
        expect(screen.getByText('Agora sobram 6 dias úteis.')).toBeVisible();
        // The strip has the plan as it would be, with what it loses.
        expect(plan().getByText('Só 14 peças')).toBeVisible();
        expect(plan().getByText('A linha nova').tagName).toBe('S');
        expect(container.querySelector('.line-spare')).toHaveTextContent('6 dias de folga');

        await userEvent.click(button('Trocar e continuar'));
        expect(fetch.mock.calls.map(([url, init]) => [url, init?.method])).toEqual([
            ['/meetings/3/revisions/5', 'PUT'],
        ]);
    });

    it('warns when the change does not fit the day', () => {
        open({ topics, revision: revision({ short: true }) });

        expect(
            screen.getByText('Com essa troca, 26 de fevereiro não cabe mais. Vemos isso juntos em seguida.'),
        ).toBeVisible();
    });

    it('chooses another option from what is shown', async () => {
        const options = [
            { label: 'Prontas', consequence: '' },
            { label: 'Do zero', consequence: '' },
        ];
        open({
            topics: [answered(1, 'Fotos', turn('options', { options }), 'Do zero', { option: 1 })],
            revision: revision({ value: { option: 0 }, answer: { text: 'Prontas', spoken: false }, later: [] }),
        });
        expect(button(/^Do zero/)).toHaveTextContent('Você tinha dito: Do zero');

        await userEvent.click(button(/^Do zero/));

        expect(screen.getByRole('radio', { name: /Do zero/ })).toBeChecked();
        expect(button('Ver o que muda')).toBeEnabled();
    });

    it('gives up a change that failed, or tries it again', async () => {
        const fetch = stubFetch({}, {});
        const user = userEvent.setup();
        open({ topics, revision: revision({ status: 'failed', failure: 'invalid', line: null }) });

        await user.click(button('Tentar de novo'));
        await waitFor(() => expect(button('Deixar como estava')).toBeEnabled());
        await user.click(button('Deixar como estava'));

        expect(fetch.mock.calls.map(([url, init]) => [url, init?.method])).toEqual([
            ['/meetings/3/revisions/5/attempts', 'POST'],
            ['/meetings/3/revisions', 'DELETE'],
        ]);
    });
});

describe('the closing', () => {
    const closing: Partial<Meeting> = {
        turn: turn('close', {
            summary: [
                { label: 'Entrega', text: '', date: '2027-02-26', turnId: 4 },
                { label: 'O quê', text: 'Vender a linha nova', turnId: 0 },
            ],
        }),
        topics: [answered(4, 'Data', turn('date', { calendar: undefined }), '26 de fevereiro', { date: '2027-02-26' })],
    };

    it('has every line within reach of a change, the goal included', async () => {
        const fetch = stubFetch({});
        const user = userEvent.setup();
        open(closing);
        expect(screen.getByText('Sexta-feira, 26 de fevereiro')).toBeVisible();

        await user.click(button('Mudar: O quê'));
        expect(screen.getByRole('heading', { level: 1, name: 'O que muda no objetivo?' })).toBeVisible();
        await user.type(screen.getByRole('textbox'), 'É a linha de verão');
        await user.click(button('Ver o que muda'));

        expect(sentBody(fetch)).toEqual({ turn: 0, text: 'É a linha de verão', spoken: false });
    });

    it('takes one more thing in words', async () => {
        const fetch = stubFetch({});
        const user = userEvent.setup();
        open(closing);

        await user.click(button('Falta contar uma coisa'));
        await user.type(screen.getByRole('textbox'), 'Tem um desfile');
        await user.click(button('Responder'));

        expect(sentBody(fetch)).toEqual({ text: 'Tem um desfile', spoken: false });
    });
});

describe('on a phone', () => {
    it('opens the plan from a strip, and changes an answer from it', async () => {
        stubBrowser({ phone: true });
        const user = userEvent.setup();
        open({
            topics: [answered(1, 'Peças', turn('number'), '24 peças', { number: 24 })],
            facts: [
                { key: 'size', text: '24 peças', state: 'confirmed', new: false, turnId: 1, deciding: false },
                { key: 'day', text: 'Data', state: 'open', new: false, turnId: 0, deciding: true },
            ],
        });

        await user.click(await screen.findByRole('button', { name: /O plano até aqui.*1 confirmado/ }));
        const sheet = within(screen.getByRole('dialog', { name: 'O plano até aqui' }));
        expect(sheet.getByText('decidindo agora')).toBeVisible();
        expect(sheet.getByText('Lista fechada')).toBeVisible();
        expect(sheet.getByText('É o que mais pesa no prazo')).toBeVisible();
        expect(sheet.getByText('Sem data ainda')).toBeVisible();
        await user.click(sheet.getByRole('button', { name: 'Mudar: 24 peças' }));

        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(button('Ver o que muda')).toBeVisible();
    });
});
