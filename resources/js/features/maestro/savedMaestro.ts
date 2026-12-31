import type { EyePlacement } from '@/components/maestro/maestroRig';
import { initialEyes } from '@/features/maestro/eyePlacement';
import { savedDrawing } from '@/features/maestro/savedDrawing';
import type { Autonomy, MaestroValues, Tone } from '@/features/onboarding/schemas';

/** The maestro as every member of the workspace sees it. */
export interface MaestroAppearance {
    name: string;
    shape: MaestroValues['shape'];
    eyeColor: string;
    /** Of the shape chosen. The ball's cannot be moved. */
    eyes: EyePlacement | null;
    skin: string | null;
    /** Whether the person's own drawing is stored already. */
    hasDrawing: boolean;
    /** Whether that drawing is still on its way. */
    drawingPending?: boolean;
}

/** The maestro as the server has it, for the owner. */
export interface SavedMaestro extends MaestroAppearance {
    tone: Tone;
    autonomy: Autonomy;
}

/** What to draw of a saved maestro, as `drawing` takes it. */
export function savedDrawingOf({ shape, eyes, skin, hasDrawing, drawingPending }: MaestroAppearance) {
    return {
        own: hasDrawing && skin ? { image: savedDrawing, skin } : null,
        ...(!hasDrawing && drawingPending ? { awaited: true } : {}),
        eyes: shape === 'ball' || !eyes ? initialEyes : { ...initialEyes, [shape]: eyes },
    };
}

/** The saved maestro as the wizard's form and character take it. */
export function savedValues(saved: SavedMaestro): MaestroValues {
    return {
        name: saved.name,
        shape: saved.shape,
        eyeColor: saved.eyeColor,
        tone: saved.tone,
        ...savedDrawingOf(saved),
    };
}
