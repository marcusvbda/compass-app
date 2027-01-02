import type { Proposal, ProposalPerson, ProposalTask } from '@/features/meeting/proposal/proposal';

export const person = (id: number, name: string, more: Partial<ProposalPerson> = {}): ProposalPerson => ({
    id,
    name,
    you: false,
    position: 'Designer',
    avatarColor: null,
    avatarUrl: null,
    ...more,
});

export const task = (key: string, title: string, more: Partial<ProposalTask> = {}): ProposalTask => ({
    key,
    title,
    details: '',
    person: 1,
    start: '2027-01-04',
    end: '2027-01-08',
    days: 5,
    slack: 0,
    critical: false,
    changed: false,
    before: null,
    ...more,
});

/** A plan as the server sends it: two people, and what cannot slip goes from one to the other and back. */
export function proposal(more: Partial<Proposal> = {}): Proposal {
    return {
        id: 11,
        seal: 'seal-11',
        speech: 'Montei com quem está na equipe.',
        label: 'No ar',
        start: '2027-01-04',
        end: '2027-01-22',
        deadline: '2027-01-22',
        slack: 0,
        heaviest: 'Fotos',
        people: [person(1, 'Ana Prado', { you: true }), person(2, 'Caio Lima')],
        tasks: [
            task('list', 'Fechar a lista', { critical: true }),
            task('photos', 'Fotos', { person: 2, start: '2027-01-11', end: '2027-01-15', critical: true }),
            task('texts', 'Textos', { start: '2027-01-11', end: '2027-01-12', days: 2, slack: 3 }),
            task('air', 'Publicar', { start: '2027-01-18', end: '2027-01-22', critical: true }),
        ],
        path: ['list', 'photos', 'air'],
        closed: [],
        absences: [],
        dropped: [],
        change: null,
        late: null,
        kept: false,
        ...more,
    };
}

/** The same plan with the texts two days later, as the person asked. */
export function changedProposal(more: Partial<Proposal> = {}): Proposal {
    const plan = proposal();

    return {
        ...plan,
        id: 12,
        speech: 'A Ana escreve na volta.',
        tasks: plan.tasks.map((other) =>
            other.key === 'texts'
                ? {
                      ...other,
                      start: '2027-01-13',
                      end: '2027-01-14',
                      changed: true,
                      before: { start: '2027-01-11', end: '2027-01-12' },
                  }
                : other,
        ),
        absences: [{ person: 1, start: '2027-01-11', end: '2027-01-12', reason: 'Férias', new: true }],
        change: { status: 'ready', request: { text: 'Vou estar de férias', spoken: true } },
        kept: true,
        ...more,
    };
}
