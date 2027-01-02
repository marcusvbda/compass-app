import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PendingItem } from '@/features/home/briefing';
import { exampleBriefing } from '@/features/home/exampleBriefing';
import { HomeScreen } from '@/features/home/HomeScreen';
import type { MaestroAppearance } from '@/features/maestro/savedMaestro';
import { dismissToasts, findAlert, findToast, renderPage, sentBody, stubFetch } from '../../support/app';
import { stubBrowser } from '../../support/dom';
import { visit } from '../../support/inertia';

vi.mock('@inertiajs/react', async () => (await import('../../support/inertia')).inertia);

const maestro: MaestroAppearance = {
    name: 'Tom',
    shape: 'ball',
    eyeColor: '#17b765',
    eyes: null,
    skin: null,
    hasDrawing: false,
};
const at = (hour: number, minute = 0) => new Date(2027, 0, 5, hour, minute).getTime();
const now = at(9, 5);

function renderHome(props: Partial<ComponentProps<typeof HomeScreen>> = {}) {
    const role = props.role ?? 'owner';

    return renderPage(
        <HomeScreen
            role={role}
            person="Ana Prado"
            maestro={maestro}
            accent="#ff7a1a"
            briefing={exampleBriefing(role, now)}
            now={now}
            dictation={false}
            {...props}
        />,
    );
}

const title = () => screen.getByRole('heading', { level: 1 });
const waiting = (count: number): PendingItem[] =>
    Array.from({ length: count }, (_, index) => ({ id: String(index), title: `Item ${index}`, detail: 'Detail' }));
const day = () =>
    within(within(screen.getByRole('region', { name: 'Linha do dia' })).getByRole('list')).getAllByRole('listitem');
const opened = () =>
    within(screen.getByRole('list', { name: 'O que precisa de você' }))
        .getAllByRole('button', { expanded: true })
        .map((button) => button.textContent);

beforeEach(() => stubBrowser());

afterEach(async () => {
    await dismissToasts();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
});

describe('the home', () => {
    it.each([
        {
            role: 'owner',
            summary: 'Três coisas dependem de você.',
            first: 'O plano do lançamento de verão está pronto.',
            actions: ['Ver o plano', 'Agora não'],
            field: 'Conte ao Tom o que você quer alcançar',
            short: 'O que você quer alcançar?',
        },
        {
            role: 'operator',
            summary: 'Você tem três tarefas hoje.',
            first: 'Comece pelo carrossel da Padaria Sol.',
            actions: ['Começar', 'Estou travado'],
            field: 'Conte ao Tom como está indo',
            short: 'Como está indo?',
        },
    ] as const)('speaks to the $role', ({ role, summary, first, actions, field, short }) => {
        const { unmount } = renderHome({ role });

        expect(title()).toHaveTextContent(`Bom dia, Ana. ${summary}`);
        expect(opened()).toEqual([first]);
        actions.forEach((name) => expect(screen.getByRole('button', { name })).toBeVisible());
        expect(screen.getByRole('textbox', { name: field })).toHaveAttribute('placeholder', field);
        unmount();

        // A phone has room for less, and a screen reader still hears it all.
        stubBrowser({ phone: true });
        renderHome({ role });
        expect(screen.getByRole('textbox', { name: field })).toHaveAttribute('placeholder', short);
    });

    it('opens one item at a time, and closes it', async () => {
        const user = userEvent.setup();
        renderHome();

        await user.click(screen.getByRole('button', { name: 'A Marina tem cinco entregas na quinta.' }));
        expect(opened()).toEqual(['A Marina tem cinco entregas na quinta.']);
        expect(screen.getAllByRole('button', { name: 'Ver o plano' })).toHaveLength(1);

        await user.keyboard('{Enter}');
        expect(screen.queryByRole('button', { name: 'Ver o plano' })).not.toBeInTheDocument();
    });

    it.each([
        [0, 'Boa noite'],
        [4, 'Boa noite'],
        [5, 'Bom dia'],
        [11, 'Bom dia'],
        [12, 'Boa tarde'],
        [17, 'Boa tarde'],
        [18, 'Boa noite'],
        [23, 'Boa noite'],
    ])('at %i h says %s', (hour, greeting) => {
        renderHome({ now: at(hour, 59) });

        expect(title()).toHaveTextContent(`${greeting}, Ana.`);
    });

    it.each([
        ['owner', 1, 'Uma coisa depende de você.'],
        ['owner', 2, 'Duas coisas dependem de você.'],
        ['owner', 11, '11 coisas dependem de você.'],
        ['operator', 1, 'Você tem uma tarefa hoje.'],
        ['operator', 10, 'Você tem dez tarefas hoje.'],
        ['operator', 12, 'Você tem 12 tarefas hoje.'],
    ] as const)('counts for the %s with %i', (role, count, summary) => {
        renderHome({ role, briefing: { pending: waiting(count), day: [] } });

        expect(title()).toHaveTextContent(summary);
    });

    it('has a state of its own when nothing is waiting', () => {
        renderHome({ briefing: { pending: [], day: [] } });

        expect(title()).toHaveTextContent('Bom dia, Ana. Está tudo em dia.');
        expect(screen.getByText('Quando algo precisar de você, eu aviso por aqui.')).toBeVisible();
        expect(screen.queryByRole('list', { name: 'O que precisa de você' })).not.toBeInTheDocument();
        // The line is still there, with only the time now.
        expect(day().map((item) => item.textContent)).toEqual(['Agora 09:05']);
        expect(screen.getByRole('textbox')).toBeEnabled();
    });

    it('tells the day in order, with each time and who it is up to', () => {
        renderHome();

        expect(day().map((item) => item.textContent)).toEqual([
            '07:40 TomCobrei as fotos da Cafeteria AuroraFeito',
            '08:15 TomAvisei a equipe das prioridades de hojeFeito',
            'Agora 09:05',
            '11:00 VocêAprovar o roteiro do Reels',
            '15:00 CaioEntrega o carrossel da Padaria Sol',
            '18:00 MarinaFecha o calendário de fevereiro',
        ]);
        expect(day()[2]).toHaveAttribute('aria-current', 'time');
    });

    it("calls the maestro by the workspace's name for it, and draws it as configured", async () => {
        const { container } = renderHome({ maestro: { ...maestro, name: 'Nina', shape: 'pink' } });

        expect(screen.getByRole('textbox', { name: 'Conte ao Nina o que você quer alcançar' })).toBeInTheDocument();
        expect(day()[0]).toHaveTextContent('Nina');
        expect(container).not.toHaveTextContent('Tom');
        const character = await screen.findByTestId('maestro');
        expect(character).toHaveAttribute('data-shape', 'pink');
        // Shown once its pictures are ready.
        await waitFor(() => expect(character.parentElement).toHaveAttribute('data-ready'));
    });
});

describe('what the home does not do yet', () => {
    it.each([
        ['owner', 'Ver o plano'],
        ['owner', 'Agora não'],
        ['operator', 'Começar'],
        ['operator', 'Estou travado'],
    ] as const)('for the %s, says so on %s', async (role, name) => {
        const user = userEvent.setup();
        renderHome({ role });

        await user.click(screen.getByRole('button', { name }));

        expect(await findToast('Ainda não implementado')).toBeVisible();
    });
});

describe('telling the maestro something', () => {
    const say = async (text: string) => userEvent.setup().type(screen.getByRole('textbox'), `${text}{Enter}`);

    it('opens a meeting about a goal', async () => {
        const fetch = stubFetch({ status: 200, body: { meeting: 12 } });
        renderHome();

        await say('Quero dobrar as vendas');

        await waitFor(() => expect(visit).toHaveBeenCalledWith('/meetings/12', expect.anything()));
        expect(fetch.mock.calls[0]?.[0]).toBe('/maestro/messages');
        expect(sentBody(fetch)).toEqual({ message: 'Quero dobrar as vendas', creation_key: expect.any(String) });
    });

    it('keeps anything else in its place, and says it is not there yet', async () => {
        stubFetch({ status: 200, body: { meeting: null } });
        renderHome();

        await say('Como foi a semana?');

        expect(await findToast('Ainda não implementado')).toBeVisible();
        expect(screen.getByRole('textbox')).toHaveValue('Como foi a semana?');
        expect(visit).not.toHaveBeenCalled();
    });

    it('explains why the maestro did not answer, and keeps the text', async () => {
        stubFetch({ status: 503, body: { code: 'maestro_unavailable', reason: 'over_budget' } });
        renderHome();

        await say('Quero dobrar as vendas');

        expect(await findAlert()).toHaveTextContent('O workspace atingiu o limite de consumo de IA deste mês.');
        expect(screen.getByRole('textbox')).toHaveValue('Quero dobrar as vendas');
    });

    it('asks nothing of the server for an operator, who starts no project', async () => {
        const fetch = stubFetch();
        renderHome({ role: 'operator' });

        await say('Quero dobrar as vendas');

        expect(await findToast('Ainda não implementado')).toBeVisible();
        expect(fetch).not.toHaveBeenCalled();
    });

    it('has a microphone only where speech becomes text', () => {
        const { unmount } = renderHome();
        expect(screen.queryByRole('button', { name: 'Falar em vez de digitar' })).not.toBeInTheDocument();
        unmount();

        renderHome({ dictation: true });
        expect(screen.getByRole('button', { name: 'Falar em vez de digitar' })).toBeEnabled();
    });
});
