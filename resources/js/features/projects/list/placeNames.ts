/** Room between two names on the same side of the way. */
const gap = 12;
/** What a letter takes on average, rounded up, in the size of the names. */
const letter = 7.4;

export interface PlacedName {
    name: string;
    side: 'below' | 'above';
    /** From where the way leaves, in pixels. */
    left: number;
    width: number;
}

interface Bounds {
    /** How far a name may go on each side, where the day of the delivery begins. */
    below: number;
    above: number;
}

/**
 * Puts the names of the milestones around the way, one below and the next above.
 * When they do not fit without touching, only the next one is named.
 */
export function placeNames(milestones: { name: string; x: number }[], bounds: Bounds): PlacedName[] {
    const ends = { below: 0, above: 0 };
    const placed: PlacedName[] = [];
    for (const [index, { name, x }] of milestones.entries()) {
        const side = index % 2 === 0 ? 'below' : 'above';
        const width = Math.ceil(name.length * letter);
        const left = Math.max(ends[side], Math.min(x - width / 2, bounds[side] - width));
        // It has to fit, and to stay next to its own mark.
        if (left + width > bounds[side] || x < left || x > left + width) {
            return only(milestones[0], bounds.below);
        }
        placed.push({ name, side, left, width });
        ends[side] = left + width + gap;
    }

    return placed;
}

function only({ name, x }: { name: string; x: number }, end: number): PlacedName[] {
    const width = Math.min(Math.ceil(name.length * letter), end);

    return [{ name, side: 'below', left: Math.max(0, Math.min(x - width / 2, end - width)), width }];
}
