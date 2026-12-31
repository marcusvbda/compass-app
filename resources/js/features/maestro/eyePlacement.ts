import { type EyePlacement, front, ownShape } from '@/components/maestro/maestroRig';
import { mascots } from '@/components/maestro/mascots';
import type { MaestroValues } from '@/features/onboarding/schemas';

/** A shape whose eyes a person may move: every one but the default ball. */
type AdjustableShape = Exclude<MaestroValues['shape'], 'ball'>;

/** How far the eyes may go from where the character's canvas has them, in its pixels. */
export const eyeRange = { x: [-260, 260], y: [-240, 360], scale: [0.4, 1.6], spread: [-90, 180] } as const;

/** Where the eyes of each shape start. */
export const initialEyes: Record<AdjustableShape, EyePlacement> = {
    blue: mascots.blue.eyes,
    pink: mascots.pink.eyes,
    own: ownShape.eyes,
};

const clamp = (value: number, [min, max]: readonly [number, number]) => Math.min(max, Math.max(min, value));

export function movedEyes(eyes: EyePlacement, change: Partial<EyePlacement>): EyePlacement {
    const next = { ...eyes, ...change };

    return {
        x: clamp(next.x, eyeRange.x),
        y: clamp(next.y, eyeRange.y),
        scale: clamp(next.scale, eyeRange.scale),
        spread: clamp(next.spread, eyeRange.spread),
    };
}

/** How far down a drawing its eyes start, as a share of its height. */
const eyeLine = 0.36;

/**
 * The eyes a new drawing starts with. A drawing stands on the floor of its box, so a wide
 * one is short, and eyes left where a tall one has them would float above it.
 */
export function startingEyes(width: number, height: number): EyePlacement {
    const [, top, boxWidth, boxHeight] = ownShape.body;
    const drawn = height * Math.min(boxWidth / width, boxHeight / height);
    const y = top + boxHeight - drawn + drawn * eyeLine - front.center[1];

    // In the sliders' steps of 5.
    return movedEyes(ownShape.eyes, { y: Math.round(y / 5) * 5 });
}

/** What to tell the character so that it draws `shape`, with the eyes where the person left them. */
export function drawing(
    { own, eyes, awaited }: Pick<MaestroValues, 'own' | 'eyes' | 'awaited'>,
    shape: MaestroValues['shape'],
) {
    if (shape === 'ball') {
        return { shape };
    }
    if (shape === 'own') {
        if (own) {
            return { own: { source: own.image, skin: own.skin, eyes: eyes.own } };
        }

        // The ball would show for a moment as if it had been chosen.
        return awaited ? { awaited } : {};
    }

    return { shape, eyes: eyes[shape] };
}
