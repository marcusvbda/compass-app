import chameleon from '@/components/maestro/assets/mascot-chameleon.webp?no-inline';
import fox from '@/components/maestro/assets/mascot-fox.webp?no-inline';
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
    fox: { source: fox, skin: '#fa1724', eyes: { x: 90, y: 0, scale: 1.05, spread: -45 } },
    chameleon: { source: chameleon, skin: '#52d819', eyes: { x: 65, y: 145, scale: 1.25, spread: -35 } },
} satisfies Record<string, Artwork>;

export type BuiltInShape = 'ball' | keyof typeof mascots;
