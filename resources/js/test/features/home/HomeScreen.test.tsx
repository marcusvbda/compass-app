import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PendingItem } from '@/features/home/briefing';
import { exampleBriefing } from '@/features/home/exampleBriefing';
import { HomeScreen } from '@/features/home/HomeScreen';
import type { MaestroAppearance } from '@/features/maestro/savedMaestro';
import { dismissToasts, findToast, renderPage } from '../../support/app';
import { stubBrowser } from '../../support/dom';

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
        ['owner', 'Falar em vez de digitar'],
        ['owner', 'Enviar'],
    ] as const)('for the %s, says so on %s', async (role, name) => {
        const user = userEvent.setup();
        renderHome({ role });

        await user.click(screen.getByRole('button', { name }));

        expect(await findToast('Ainda não implementado')).toBeVisible();
    });

    it('keeps what was typed', async () => {
        const user = userEvent.setup();
        renderHome();

        await user.type(screen.getByRole('textbox'), 'Dobrar as vendas{Enter}');

        expect(await findToast('Ainda não implementado')).toBeVisible();
        expect(screen.getByRole('textbox')).toHaveValue('Dobrar as vendas');
    });
});
