import type { ParseKeys } from 'i18next';
import * as z from 'zod/mini';
import { characters, message } from '@/features/team/schemas';

// Equal to the server's: see package kanban.
export const columnLimits = { name: 24, description: 240 };

/** The places a column may stand in, in the order of the board. */
export const places = ['todo', 'ready', 'doing', 'review', 'done'] as const;
export type Place = (typeof places)[number];

/** The stages a board may do without, which alone explain themselves. */
export type OptionalPlace = 'ready' | 'review';
export const isOptional = (place: Place): place is OptionalPlace => place === 'ready' || place === 'review';

const column = z.object({
    name: z.string().check(
        z.trim(),
        z.minLength(1, message('settings.kanban.errors.name')),
        z.refine((value) => characters(value) <= columnLimits.name, message('settings.kanban.errors.nameLong')),
    ),
    /** Without one, the column follows the workspace's color. */
    color: z.nullable(z.string().check(z.regex(/^#[0-9a-f]{6}$/))),
    description: z.string().check(
        z.trim(),
        z.refine(
            (value) => characters(value) <= columnLimits.description,
            message('settings.kanban.errors.description'),
        ),
    ),
});

const fold = (name: string) => name.trim().toLocaleLowerCase('pt-BR');

type Names = Record<Place, { name: string } | null>;

/** Whether no other column has this one's name, ignoring case. */
const unique = (place: Place) => (board: Names) => {
    const own = board[place];

    return !own || places.every((other) => other === place || fold(board[other]?.name ?? '') !== fold(own.name));
};

export const boardSchema = z
    .object({
        todo: column,
        ready: z.nullable(column),
        doing: column,
        review: z.nullable(column),
        done: column,
    })
    .check(
        ...places.map((place) =>
            z.refine((board) => unique(place)(board as Names), {
                path: [place, 'name'],
                message: message('settings.kanban.errors.nameTaken'),
            }),
        ),
    );

export type Board = z.input<typeof boardSchema>;
export type ColumnValue = z.input<typeof column>;
export type SavedColumn = ColumnValue & { place: Place };

/** What is wrong with each column, by field. The schema's are translation keys, the server's are translated. */
export type Problems = Partial<Record<Place, Partial<Record<'name' | 'color' | 'description', string>>>>;

export function toBoard(columns: SavedColumn[]): Board {
    const at = (place: Place): ColumnValue | null => {
        const found = columns.find((column) => column.place === place);

        return found ? { name: found.name, color: found.color, description: found.description } : null;
    };

    return { todo: at('todo')!, ready: at('ready'), doing: at('doing')!, review: at('review'), done: at('done')! };
}

/** The columns there are, in the order of the board. */
export const toColumns = (board: Board): SavedColumn[] =>
    places.flatMap((place) => {
        const column = board[place];

        return column ? [{ place, ...column }] : [];
    });

export function problemsOf(board: Board, translate: (key: ParseKeys) => string): Problems {
    const found: Problems = {};
    for (const issue of boardSchema.safeParse(board).error?.issues ?? []) {
        const [place, field] = issue.path as [Place, 'name' | 'color' | 'description'];
        const column = (found[place] ??= {});
        column[field] ??= translate(issue.message as ParseKeys);
    }

    return found;
}

/** The server's errors, such as `columns.3.name`, put on the columns that were sent. */
export function refusedProblems(fields: Record<string, string>, sent: SavedColumn[]): Problems {
    const found: Problems = {};
    for (const [key, text] of Object.entries(fields)) {
        const [, index, field] = key.split('.');
        const place = sent[Number(index)]?.place;
        if (!place) {
            continue;
        }
        // A place cannot be edited, so what is wrong with it shows on the name.
        const on = field === 'color' || field === 'description' ? field : 'name';
        (found[place] ??= {})[on] ??= text;
    }

    return found;
}
