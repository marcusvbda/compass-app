import type { BoardTask, ProjectBoard } from '@/features/projects/board/board';

export const boardTask = (id: number, title: string, more: Partial<BoardTask> = {}): BoardTask => ({
    id,
    columnId: 1,
    title,
    details: `Detalhe de ${title}.`,
    personId: 1,
    startsOn: '2027-01-04',
    endsOn: '2027-01-08',
    critical: false,
    ...more,
});

/** A board as the server sends it to who runs the workspace, a moment after the plan was approved. */
export function board(more: Partial<ProjectBoard> = {}): ProjectBoard {
    return {
        id: 40,
        name: 'Linha nova',
        endsOn: '2027-02-26',
        endLabel: 'No ar',
        today: '2027-01-04',
        columns: [
            { id: 1, place: 'todo', name: 'A fazer', color: null, description: '' },
            { id: 2, place: 'doing', name: 'Fazendo', color: '#3b82f6', description: '' },
            { id: 3, place: 'done', name: 'Feito', color: '#17b765', description: 'Entregue e aceito.' },
        ],
        tasks: [
            boardTask(1, 'Fechar a lista', { critical: true }),
            boardTask(2, 'Fotografar', { personId: 2, startsOn: '2027-01-11', endsOn: '2027-01-22' }),
            boardTask(3, 'Conferir', { personId: null, startsOn: '2027-02-25', endsOn: '2027-02-25' }),
        ],
        people: [
            { id: 1, name: 'Ana Prado', you: true, avatarColor: null, avatarUrl: null },
            { id: 2, name: 'Caio Lima', you: false, avatarColor: null, avatarUrl: null },
        ],
        next: 1,
        ...more,
    };
}
