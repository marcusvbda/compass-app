import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Filters } from '@/features/projects/list/filters';
import type { Counts, Now, Person, ProjectRow } from '@/features/projects/list/projects';
import { usePrivateEvent } from '@/lib/realtime';
import Projects from '@/pages/Projects';
import { dismissToasts, findAlert, findToast, renderPage, sentBody, stubFetch } from '../../support/app';
import { stubBrowser } from '../../support/dom';
import { type Asked, cancelAll, get, reload, shared, signedIn, visit } from '../../support/inertia';

vi.mock('@inertiajs/react', async () => (await import('../../support/inertia')).inertia);
vi.mock('@/lib/realtime', () => ({ usePrivateEvent: vi.fn(), useCatchUp: vi.fn() }));

const person = (id: number, name: string, you = false): Person => ({
    id,
    name,
    you,
    avatarColor: null,
    avatarUrl: null,
});
const ana = person(1, 'Ana Dias', true);
const renato = person(3, 'Renato Dias');

const doing = (task: string, day: string, who: Person | null = renato, more: Partial<Now> = {}): Now => ({
    task,
    stage: 'running',
    day,
    person: who,
    found: false,
    ...more,
});

let made = 0;
function project(name: string, endsOn: string, more: Partial<ProjectRow> = {}): ProjectRow {
    made++;

    return {
        key: `project-${made}`,
        id: made,
        name,
        section: 'coming',
        endsOn,
        milestones: [],
        now: null,
        meeting: null,
        ...more,
    };
}

const meeting = (name: string, question = ''): ProjectRow => ({
    ...project(name, ''),
    key: `meeting-${made}`,
    section: 'planning',
    endsOn: null,
    meeting: { status: question ? 'asking' : 'thinking', question },
});

const everything: Filters = { search: '', view: 'all', person: 0 };

interface Shown {
    rows?: ProjectRow[];
    next?: string | null;
    counts?: Partial<Counts>;
    people?: Person[];
    filters?: Partial<Filters>;
    role?: 'owner' | 'operator';
}

function show({ rows = [], next = null, counts = {}, people = [], filters = {}, role = 'owner' }: Shown) {
    shared.auth = { user: signedIn };
    shared.workspace = { id: 7, name: 'Acme', role };
    const total = counts.total ?? rows.length;
    const page = (
        <Projects
            projects={{ data: rows, next_cursor: next }}
            counts={{ all: total, yours: 0, planning: 0, total, ...counts }}
            people={people}
            filters={{ ...everything, ...filters }}
            today="2027-01-04"
            {...(role === 'owner' && { maestroName: 'Nina', dictation: true })}
        />
    );

    return renderPage(page);
}

const row = (name: string) => screen.getByRole('link', { name }).closest('li')!;
const field = () => screen.getByRole('textbox', { name: 'Buscar projeto ou pessoa' });
const lastGet = () => get.mock.calls.at(-1)!;
const asked = () => [lastGet()[0], lastGet()[1]];

beforeEach(() => stubBrowser());

afterEach(async () => {
    await dismissToasts();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.clearAllMocks();
    shared.auth = { user: null };
    shared.workspace = null;
});

describe('a line of the list', () => {
    it.each<[string, Now, string]>([
        ['today', doing('Textos', '2027-01-04'), 'Renato Dias: Textos até hoje'],
        ['a day of the week', doing('Textos', '2027-01-08'), 'Renato Dias: Textos até sexta'],
        ['a day of the month', doing('Textos', '2027-01-13'), 'Renato Dias: Textos até dia 13'],
        ['another month', doing('Textos', '2027-02-12'), 'Renato Dias: Textos até 12 de fevereiro'],
        ['another year', doing('Textos', '2028-02-12'), 'Renato Dias: Textos até 12 de fevereiro de 2028'],
        [
            'what starts later',
            doing('Textos', '2027-01-14', renato, { stage: 'next' }),
            'Renato Dias: Começa em 14 de janeiro',
        ],
        [
            'what is over',
            doing('Textos', '2027-01-02', renato, { stage: 'over' }),
            'Renato Dias: Textos até 2 de janeiro',
        ],
        ['nobody', doing('Textos', '2027-01-05', null), 'Sem responsável, textos até terça'],
        [
            'nobody yet',
            doing('Textos', '2027-01-14', null, { stage: 'next' }),
            'Sem responsável, começa em 14 de janeiro',
        ],
        ['who was searched for', doing('Textos', '2027-01-13', renato, { found: true }), 'Renato, textos até dia 13'],
        ['an acronym', doing('PDF final', '2027-01-13', renato, { found: true }), 'Renato, PDF final até dia 13'],
        [
            'what they start later',
            doing('Textos', '2027-01-14', renato, { stage: 'next', found: true }),
            'Renato, textos a partir de 14 de janeiro',
        ],
        [
            'a name with marks',
            doing('<b>Fotos</b> & {{day}}', '2027-01-13'),
            'Renato Dias: <b>Fotos</b> & {{day}} até dia 13',
        ],
    ])('says until when: %s', (_, now, text) => {
        show({ rows: [project('Primeiro', '2027-02-01'), project('Vitrine', '2027-03-19', { now })] });

        expect(row('Vitrine').querySelector('.project-now')).toHaveTextContent(text, { normalizeWhitespace: true });
    });

    it('says when it is delivered, in words and beside its light', () => {
        show({
            rows: [
                project('Primeiro', '2027-02-01'),
                project('Perto', '2027-03-19'),
                project('Longe', '2027-06-11'),
                project('Passado', '2026-12-20', { section: 'past' }),
            ],
        });

        expect(row('Perto')).toHaveTextContent('Entrega em 19 de março19 mar');
        expect(row('Longe')).toHaveTextContent('Entrega em 11 de junho11 de junho');
        expect(row('Longe')).toHaveAttribute('data-when', 'beyond');
        expect(row('Passado')).toHaveTextContent('A entrega era 20 de dezembroera 20 de dezembro');
        expect(row('Passado')).toHaveAttribute('data-when', 'past');
        expect(screen.queryByText(/%|atras/i)).not.toBeInTheDocument();
    });

    it('is the link of the project, with the whole name at hand', () => {
        show({ rows: [project('Um nome comprido que não cabe', '2027-02-01')] });

        const link = screen.getByRole('link', { name: 'Um nome comprido que não cabe' });
        expect(link).toHaveAttribute('href', `/projects/${made}`);
        expect(link).toHaveAttribute('title', 'Um nome comprido que não cabe');
    });

    it('goes back to a meeting at the question it stopped at', () => {
        show({ rows: [meeting('Festa', 'Quantos convidados?'), meeting('Loja')] });

        expect(screen.getByRole('link', { name: 'Festa' })).toHaveAttribute('href', `/meetings/${made - 1}`);
        expect(row('Festa')).toHaveTextContent('“Quantos convidados?”Continuarsem data');
        expect(row('Loja')).toHaveTextContent('O maestro está pensando');
    });

    it('draws what is on the scale, and keeps the drawing from who listens', () => {
        const milestones = [
            { name: 'Textos', day: '2027-01-20' },
            { name: 'Impressão', day: '2027-05-20' },
        ];
        show({ rows: [project('Primeiro', '2027-02-01'), project('Longe', '2027-06-11', { milestones })] });

        expect(row('Longe').querySelectorAll('.path-mark')).toHaveLength(1);
        expect(row('Longe').querySelector('.path')).toHaveAttribute('aria-hidden', 'true');
        expect(row('Longe')).not.toHaveTextContent('Textos');
    });
});

describe('the one that stands out', () => {
    it('is the first that needs the person, and says it is their turn', () => {
        show({
            rows: [
                project('Site', '2027-01-20', {
                    section: 'yours',
                    now: doing('Revisar a tradução', '2027-01-08', ana),
                    milestones: [{ name: 'Textos prontos', day: '2027-01-12' }],
                }),
                project('Vitrine', '2027-03-19', {
                    section: 'yours',
                    now: doing('Aprovar as cores', '2027-01-13', ana),
                }),
            ],
            counts: { yours: 2 },
        });

        expect(row('Site')).toHaveAttribute('data-featured');
        expect(row('Site')).toHaveTextContent('Sua vez: revisar a tradução até sexta');
        expect(row('Site')).toHaveTextContent('20 de janeirofaltam 16 dias');
        expect(within(row('Site')).getByText('Textos prontos')).toBeInTheDocument();
        expect(within(row('Site')).getByText('Abrir projeto')).toBeInTheDocument();
        expect(row('Vitrine')).not.toHaveAttribute('data-featured');
        expect(document.querySelectorAll('[data-featured]')).toHaveLength(1);
    });

    it('is the next delivery when nothing needs the person', () => {
        show({ rows: [project('Catálogo', '2027-01-05', { now: doing('Textos', '2027-01-05') })] });

        expect(row('Catálogo')).toHaveAttribute('data-featured');
        expect(row('Catálogo')).toHaveTextContent('falta 1 dia');
        expect(row('Catálogo')).not.toHaveTextContent('Sua vez');
    });

    it('is none when there are only past deliveries and meetings', () => {
        show({ rows: [project('Velho', '2026-12-20', { section: 'past' }), meeting('Festa')] });

        expect(document.querySelector('[data-featured]')).toBeNull();
    });
});

describe('the groups', () => {
    const rows = [
        project('Site', '2027-01-20', { section: 'yours', now: doing('Revisar', '2027-01-08', ana) }),
        project('Catálogo', '2027-01-29'),
        project('Velho', '2026-12-20', { section: 'past' }),
        meeting('Festa'),
    ];

    it('come in order, each project in one of them', () => {
        show({ rows, counts: { yours: 1 } });

        expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
            'Precisam de você',
            'A caminho',
            'Em planejamento',
        ]);
        const coming = screen.getByRole('region', { name: 'A caminho' });
        expect(
            within(coming)
                .getAllByRole('link')
                .map((link) => link.textContent),
        ).toEqual(['Catálogo', 'Velho']);
        expect(screen.queryByRole('button', { name: /^Ver todos/ })).not.toBeInTheDocument();
    });

    it('show every one that needs the person when there are more', async () => {
        show({ rows, counts: { yours: 38, total: 1000 } });

        await userEvent.click(screen.getByRole('button', { name: 'Ver todos os 38' }));

        expect(asked()).toEqual(['/projects', { view: 'yours' }]);
    });
});

describe('the search and the filters', () => {
    const rows = [project('Site', '2027-01-20'), project('Catálogo', '2027-01-29')];

    it.each([
        [1, false],
        [5, false],
        [6, true],
        [21, true],
    ])('of %i projects are there: %s', (total, there) => {
        show({ rows, counts: { total } });

        expect(screen.queryAllByRole('radio')).toHaveLength(there ? 3 : 0);
        expect(screen.queryAllByRole('textbox', { name: 'Buscar projeto ou pessoa' })).toHaveLength(there ? 1 : 0);
    });

    it('say how many there are of each', () => {
        show({ rows, counts: { all: 1000, yours: 38, planning: 14, total: 1000 } });

        expect(screen.getAllByRole('radio').map((radio) => radio.closest('label')?.textContent)).toEqual([
            'Todos 1.000',
            'Precisam de você 38',
            'Em planejamento 14',
        ]);
        expect(screen.getByRole('radio', { name: /Todos/ })).toBeChecked();
    });

    it('wait for a pause, and send only the last text', () => {
        vi.useFakeTimers();
        show({ rows, counts: { total: 10 } });

        for (const text of ['r', 'ra', ' rafa ']) {
            fireEvent.change(field(), { target: { value: text } });
            act(() => void vi.advanceTimersByTime(200));
        }
        expect(get).not.toHaveBeenCalled();
        act(() => void vi.advanceTimersByTime(100));

        expect(get).toHaveBeenCalledOnce();
        expect(asked()).toEqual(['/projects', { search: 'rafa' }]);
        expect(lastGet()[2]).toMatchObject({ replace: true, reset: ['projects'], preserveState: true });
        // A page that was on its way is of the other list.
        expect(cancelAll).toHaveBeenCalledWith({ sync: false, prefetch: false });
        // What was there stays until the answer.
        expect(row('Site')).toBeVisible();
    });

    it('go together in the address', async () => {
        show({ rows, counts: { total: 10 }, people: [ana, renato], filters: { search: 'loja', person: 3 } });

        expect(field()).toHaveValue('loja');
        expect(screen.getByRole('button', { name: 'Pessoa: Renato' })).toBeVisible();
        await userEvent.click(screen.getByRole('radio', { name: /Precisam de você/ }));

        expect(asked()).toEqual(['/projects', { search: 'loja', view: 'yours', person: 3 }]);
        expect(screen.getByRole('radio', { name: /Precisam de você/ })).toBeChecked();
    });

    it('narrow the list to a person', async () => {
        show({ rows, counts: { total: 10 }, people: [ana, renato] });

        await userEvent.click(screen.getByRole('button', { name: 'Pessoa' }));
        await userEvent.click(await screen.findByRole('menuitemradio', { name: 'Renato Dias' }));

        expect(asked()).toEqual(['/projects', { person: 3 }]);
    });

    it('say what was found, and give the whole list back', async () => {
        show({ rows, counts: { all: 2, total: 10 }, filters: { search: 'renato' } });

        expect(screen.getByText(/2 de 10 projetos têm “renato”\./)).toBeVisible();
        await userEvent.click(screen.getAllByRole('button', { name: 'Limpar busca' }).at(-1)!);

        expect(asked()).toEqual(['/projects', {}]);
        expect(field()).toHaveValue('');
        expect(field()).toHaveFocus();
    });

    it('say what was not found', () => {
        show({ counts: { all: 0, total: 10 }, filters: { search: '100%' } });

        expect(screen.getByText(/Nada encontrado para “100%”\./)).toBeVisible();
        expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
    });

    it.each([
        [{ view: 'yours' as const }, 'Nada precisa de você agora.'],
        [{ view: 'planning' as const }, 'Você não tem reuniões abertas.'],
        [{ person: 3 }, 'Nenhum projeto com esse filtro.'],
    ])('say why %o is empty', async (filters, text) => {
        show({ counts: { all: 0, total: 10 }, filters });

        expect(screen.getByText(text, { exact: false })).toBeVisible();
        await userEvent.click(screen.getByRole('button', { name: 'Ver todos' }));
        expect(asked()).toEqual(['/projects', {}]);
    });

    it('keep the list when the answer does not come, and ask again', async () => {
        show({ rows, counts: { total: 10 } });
        await userEvent.click(screen.getByRole('radio', { name: /Precisam de você/ }));
        const options = lastGet()[2];
        act(() => {
            options.onStart?.();
            expect(options.onNetworkError?.()).toBe(false);
            options.onFinish?.({ cancelled: false, interrupted: false });
        });

        expect(await findAlert()).toHaveTextContent('Não foi possível atualizar a lista.');
        expect(row('Site')).toBeVisible();
        await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
        expect(asked()).toEqual(['/projects', { view: 'yours' }]);
    });

    it('open in place of the title on a phone', async () => {
        stubBrowser({ phone: true });
        show({ rows, counts: { all: 10, total: 10 } });
        expect(screen.getByRole('radio', { name: /Com você/ })).toBeInTheDocument();
        expect(screen.queryByRole('textbox', { name: 'Buscar projeto ou pessoa' })).not.toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Buscar projeto ou pessoa' }));
        expect(field()).toHaveFocus();
        expect(screen.getByRole('heading', { level: 1 })).toHaveClass('sr-only');

        await userEvent.click(screen.getByRole('button', { name: 'Limpar busca' }));
        expect(screen.getByRole('button', { name: 'Buscar projeto ou pessoa' })).toHaveFocus();
        expect(get).not.toHaveBeenCalled();
    });
});

describe('a long list', () => {
    let near: (isIntersecting: boolean) => void;
    const rows = [project('Site', '2027-01-20'), project('Catálogo', '2027-01-29')];
    const lastReload = () => reload.mock.calls.at(-1)![0] as Asked;

    beforeEach(() => {
        reload.mockImplementation(() => undefined);
        vi.stubGlobal(
            'IntersectionObserver',
            class {
                constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
                    near = (isIntersecting) => act(() => callback([{ isIntersecting }]));
                }
                observe() {}
                disconnect() {}
            },
        );
    });

    it('brings the next page when its end is near', () => {
        show({ rows, next: 'abc', counts: { total: 40 } });
        expect(document.querySelectorAll('.project-skeletons p')).toHaveLength(3);

        near(false);
        expect(reload).not.toHaveBeenCalled();
        near(true);

        expect(lastReload()).toMatchObject({ only: ['projects'], data: { cursor: 'abc' }, preserveUrl: true });
        act(() => lastReload().onStart?.());
        expect(screen.getByText('Carregando mais projetos')).toBeInTheDocument();
        act(() => lastReload().onSuccess?.());
        expect(screen.queryByText('Carregando mais projetos')).not.toBeInTheDocument();
    });

    it('keeps what it has when the next page fails, and tries again', async () => {
        show({ rows, next: 'abc', counts: { total: 40 } });
        near(true);
        act(() => expect(lastReload().onHttpException?.()).toBe(false));

        expect(await findAlert()).toHaveTextContent('Não foi possível carregar o resto da lista.');
        expect(document.querySelector('.project-skeletons')).toBeNull();
        expect(row('Site')).toBeVisible();

        await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
        expect(reload).toHaveBeenCalledTimes(2);
    });

    it('ends', () => {
        show({ rows, counts: { total: 40 } });

        expect(document.querySelector('.project-skeletons')).toBeNull();
    });

    it('is read again, as far as it was, when someone changes a project', () => {
        show({ rows, next: 'abc', counts: { total: 40 } });
        const [channel, event, changed] = vi.mocked(usePrivateEvent).mock.calls.at(-1)!;
        expect([channel, event]).toEqual(['workspaces.7.setup', 'ProjectsChanged']);

        changed({});

        expect(lastReload()).toMatchObject({ reset: ['projects'], data: { loaded: 2 }, preserveUrl: true });
    });

    it('leaves a change to the search that is on its way', async () => {
        show({ rows, counts: { total: 40 } });
        await userEvent.click(screen.getByRole('radio', { name: /Precisam de você/ }));
        act(() => lastGet()[2].onStart?.());

        vi.mocked(usePrivateEvent).mock.calls.at(-1)![2]({});

        expect(reload).not.toHaveBeenCalled();
    });
});

describe('who runs the workspace and who works in it', () => {
    const rows = [
        project('Site', '2027-01-20', { now: doing('Textos', '2027-01-08', ana) }),
        project('Loja', '2027-04-30', { now: doing('Visita', '2027-01-14', ana) }),
    ];

    it('start the next project at the foot of the list', async () => {
        const fetch = stubFetch({ status: 200, body: { meeting: 12 } });
        show({ rows });
        expect(screen.getByRole('heading', { level: 1, name: 'Projetos' })).toBeVisible();

        await userEvent.click(screen.getByRole('button', { name: 'Montar do meu jeito' }));
        expect(await findToast('Ainda não implementado')).toBeVisible();
        await userEvent.type(screen.getByRole('textbox', { name: 'Qual é o próximo objetivo?' }), 'Vender mais{Enter}');

        await waitFor(() => expect(visit).toHaveBeenCalledWith('/meetings/12', expect.anything()));
        expect(sentBody(fetch)).toEqual({ goal: 'Vender mais', creation_key: expect.any(String) });
    });

    it('see only their own, with nothing to plan', () => {
        show({ rows, role: 'operator', counts: { total: 8 } });

        expect(screen.getByRole('heading', { level: 1, name: 'Seus projetos' })).toBeVisible();
        expect(screen.queryByRole('textbox', { name: 'Qual é o próximo objetivo?' })).not.toBeInTheDocument();
        expect(screen.queryByText('Montar do meu jeito')).not.toBeInTheDocument();
        expect(screen.getAllByRole('radio')).toHaveLength(2);
        expect(screen.queryByRole('button', { name: /Pessoa/ })).not.toBeInTheDocument();
        // Their own face on every line says nothing.
        expect(row('Loja').querySelector('.project-now')).toHaveTextContent(/^Visita até dia 14$/);
        expect(vi.mocked(usePrivateEvent).mock.calls.at(-1)?.[0]).toBe('workspaces.7.members.1');
    });
});
