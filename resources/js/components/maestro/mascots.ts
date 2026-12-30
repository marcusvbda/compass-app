import blue from '@/components/maestro/assets/mascot-blue.webp?no-inline';
import pink from '@/components/maestro/assets/mascot-pink.webp?no-inline';
import type { EyePlacement } from '@/components/maestro/maestroRig';

/** A drawing that stands in for the body and limbs, with the system's eyes on it. */
export interface Artwork {
    /** An image address. */
    source: string;
    /** The drawing's main color, which the eyelids take. */
    skin: string;
    eyes: EyePlacement;
}

/** The built-in characters that are one drawing each, beside the ball. */
export const mascots = {
    blue: { source: blue, skin: '#164bd6', eyes: { x: 0, y: 75, scale: 1, spread: 0 } },
    pink: { source: pink, skin: '#f359a8', eyes: { x: 0, y: 130, scale: 1, spread: 0 } },
} satisfies Record<string, Artwork>;

export type BuiltInShape = 'ball' | keyof typeof mascots;
