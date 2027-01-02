import type { Line, Meeting, Revision, Topic, Turn } from '@/features/meeting/meeting';

/** A turn of the meeting as the server sends it. */
export function turn(kind: Turn['kind'], more: Partial<Turn> = {}): Turn {
    return {
        id: 9,
        kind,
        topic: 'Tema',
        speech: 'Certo.',
        question: 'E agora?',
        openQuestion: '',
        submit: '',
        ...more,
    };
}

export function line(more: Partial<Line> = {}): Line {
    return {
        today: '2027-01-04',
        milestones: [
            {
                key: 'list',
                label: 'Lista fechada',
                at: 0.2,
                date: '2027-01-08',
                path: '',
                settled: true,
                late: 0,
                heaviest: false,
            },
            {
                key: 'air',
                label: 'No ar',
                at: 1,
                date: '2027-02-26',
                path: '',
                settled: false,
                late: 0,
                heaviest: true,
            },
        ],
        end: null,
        lit: 0.2,
        slack: null,
        ...more,
    };
}

/** An answered subject, which can be changed. */
export function answered(id: number, label: string, about: Turn, text: string, value: Topic['value'] = {}): Topic {
    return { label, current: false, turn: { ...about, id }, answer: { text, spoken: false }, value };
}

export function meeting(more: Partial<Meeting> = {}): Meeting {
    return {
        id: 3,
        status: 'asking',
        round: 2,
        title: 'Vender a linha nova',
        goal: { text: 'Quero vender a linha nova', understood: ['a linha nova'], unclear: '' },
        turn: turn('number', { number: { unit: 'peças', min: 1, max: 50, suggested: 20 } }),
        sent: null,
        topics: [{ label: 'Peças', current: true, value: {} }],
        facts: [{ key: 'goal', text: 'A linha nova', state: 'confirmed', new: true, turnId: 0, deciding: false }],
        line: line(),
        stages: [
            { key: 'list', name: 'Definir', days: 4, corrected: false },
            { key: 'photos', name: 'Fotos', days: 10, corrected: true },
        ],
        revision: null,
        planning: false,
        plan: null,
        ...more,
    };
}

export function revision(more: Partial<Revision> = {}): Revision {
    return {
        id: 5,
        status: 'ready',
        turnId: 1,
        answer: { text: '14 peças', spoken: false },
        value: { number: 14 },
        speech: 'Muda bastante.',
        question: 'Troco?',
        later: [
            { turnId: 2, topic: 'Pessoa', kind: 'person', text: 'Caio Lima', keeps: false, note: '' },
            { turnId: 4, topic: 'Data', kind: 'date', text: '26 de fevereiro', keeps: true, note: 'Sobra tempo' },
        ],
        currentHolds: false,
        facts: [{ key: 'goal', text: 'Só 14 peças', state: 'confirmed', new: true, turnId: 0, deciding: false }],
        line: line({ slack: 6, end: { at: 1, date: '2027-02-26', said: '', label: '', firm: true } }),
        short: false,
        ...more,
    };
}
