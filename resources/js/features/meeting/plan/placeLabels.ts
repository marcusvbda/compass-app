import type { Milestone } from '@/features/meeting/meeting';

export type Side = 'above' | 'below';

/** Roughly what a letter of a label takes, in pixels, and the room between two labels. */
const letter = 8;
const room = 20;

const widthOf = (label: string) => label.length * letter + room;

/** A stretch of the line, in pixels. */
export interface Stretch {
    from: number;
    to: number;
}

/** What a label centred on a mark takes. */
export function stretchOf(at: number, label: string, width: number): Stretch {
    const half = widthOf(label) / 2;

    return { from: at * width - half, to: at * width + half };
}

/**
 * The side of the line each label goes to, or null where there is no room and the
 * mark stands alone. Below comes first, and the two ends of the line have their
 * own labels there.
 */
export function placeLabels(
    milestones: readonly Pick<Milestone, 'label' | 'at'>[],
    width: number,
    taken: (Stretch & { side: Side })[],
): (Side | null)[] {
    const sides: Record<Side, Stretch[]> = { above: [], below: [] };
    for (const { side, ...stretch } of taken) {
        sides[side].push(stretch);
    }

    return milestones.map(({ at, label }) => {
        const wanted = stretchOf(at, label, width);
        const side = (['below', 'above'] as const).find((candidate) =>
            sides[candidate].every((placed) => wanted.to <= placed.from || wanted.from >= placed.to),
        );
        if (!side) {
            return null;
        }
        sides[side].push(wanted);

        return side;
    });
}

/**
 * The side of its mark that a label on a branch goes to, or null where neither has
 * room. `before` and `after` are where the words of others end and start.
 */
export function placeOnBranch(mark: number, label: string, before: number, after: number): 'after' | 'before' | null {
    if (mark + widthOf(label) <= after) {
        return 'after';
    }

    return mark - widthOf(label) >= before ? 'before' : null;
}
