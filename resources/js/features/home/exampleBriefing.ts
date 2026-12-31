import type { Briefing, DayEntry, HomeRole } from '@/features/home/briefing';
import { standIn } from '@/lib/unfinished';

const maestro = { kind: 'maestro' } as const;
const you = { kind: 'you' } as const;
const person = (name: string) => ({ kind: 'person', name }) as const;

type Example = Pick<Briefing, 'pending'> & {
    day: (Omit<DayEntry, 'id' | 'at'> & { at: [hour: number, minute: number] })[];
};

const examples: Record<HomeRole, Example> = standIn('home-example-data', {
    owner: {
        pending: [
            {
                id: 'plan',
                title: 'O plano do lançamento de verão está pronto.',
                detail: 'São 18 tarefas para 4 pessoas, com entrega em 28 de fevereiro. A segunda semana ficou puxada para a Bia.',
            },
            {
                id: 'late',
                title: 'A arte da Cafeteria Aurora passou do prazo.',
                detail: 'O Caio espera as fotos do cliente há dois dias.',
            },
            {
                id: 'load',
                title: 'A Marina tem cinco entregas na quinta.',
                detail: 'Posso passar duas para o Rafael.',
            },
        ],
        day: [
            { at: [7, 40], by: maestro, text: 'Cobrei as fotos da Cafeteria Aurora', done: true },
            { at: [8, 15], by: maestro, text: 'Avisei a equipe das prioridades de hoje', done: true },
            { at: [11, 0], by: you, text: 'Aprovar o roteiro do Reels', done: false },
            { at: [15, 0], by: person('Caio'), text: 'Entrega o carrossel da Padaria Sol', done: false },
            { at: [18, 0], by: person('Marina'), text: 'Fecha o calendário de fevereiro', done: false },
        ],
    },
    operator: {
        pending: [
            {
                id: 'first',
                title: 'Comece pelo carrossel da Padaria Sol.',
                detail: 'É para as 15:00, e a Marina precisa dele para fechar o calendário de fevereiro.',
            },
            {
                id: 'second',
                title: 'Depois, as legendas da Clínica Vida.',
                detail: 'Até as 17:30. O briefing já está na tarefa.',
            },
            {
                id: 'waiting',
                title: 'A arte da Cafeteria Aurora continua travada.',
                detail: 'Faltam as fotos do cliente. Cobrei hoje cedo e te aviso quando chegarem.',
            },
        ],
        day: [
            { at: [7, 40], by: maestro, text: 'Cobrei as fotos da Cafeteria Aurora', done: true },
            { at: [8, 30], by: you, text: 'Entregou o roteiro do Reels', done: true },
            { at: [11, 0], by: person('Vinicius'), text: 'Aprova o roteiro do Reels', done: false },
            { at: [15, 0], by: you, text: 'Entregar o carrossel da Padaria Sol', done: false },
            { at: [17, 30], by: you, text: 'Entregar as legendas da Clínica Vida', done: false },
        ],
    },
});

/** The sample shown until the server has projects and tasks to tell of, on the day of `now`. */
export function exampleBriefing(role: HomeRole, now: number): Briefing {
    const { pending, day } = examples[role];

    return {
        pending,
        day: day.map(({ at, ...entry }, index) => ({
            ...entry,
            id: String(index),
            at: new Date(new Date(now).setHours(...at, 0, 0)).toISOString(),
        })),
    };
}
