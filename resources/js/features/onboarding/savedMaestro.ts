import type { EyePlacement } from '@/components/maestro/maestroRig';
import { initialEyes } from '@/features/onboarding/eyePlacement';
import { type Autonomy, type MaestroValues, savedDrawing, type Tone } from '@/features/onboarding/schemas';

/** The maestro as the server has it. */
export interface SavedMaestro {
    name: string;
    shape: MaestroValues['shape'];
    eyeColor: string;
    tone: Tone;
    autonomy: Autonomy;
    /** Of the shape chosen. The ball's cannot be moved. */
    eyes: EyePlacement | null;
    skin: string | null;
    /** Whether the person's own drawing is stored already. */
    hasDrawing: boolean;
    /** Whether that drawing is still on its way. */
    drawingPending?: boolean;
}

/** The saved maestro as the wizard's form and character take it. */
export function savedValues(saved: SavedMaestro): MaestroValues {
    const { shape, eyes, skin, hasDrawing } = saved;

    return {
        name: saved.name,
        shape,
        eyeColor: saved.eyeColor,
        tone: saved.tone,
        own: hasDrawing && skin ? { image: savedDrawing, skin } : null,
        ...(!hasDrawing && saved.drawingPending ? { awaited: true } : {}),
        eyes: shape === 'ball' || !eyes ? initialEyes : { ...initialEyes, [shape]: eyes },
    };
}
