import type * as z from 'zod/mini';
import { savedDrawing } from '@/features/maestro/savedDrawing';
import type { maestroSchema, workspaceSchema } from '@/features/onboarding/schemas';

/** The server's name of each field, and the form's. */
export const workspaceFields = {
    workspace_name: 'name',
    color: 'color',
    about: 'about',
    logo: 'logo',
    logo_color: 'logoColor',
} as const;

export const maestroFields = {
    maestro_name: 'name',
    shape: 'shape',
    eye_color: 'eyeColor',
    tone: 'tone',
    eyes: 'shape',
    drawing: 'shape',
    skin_color: 'shape',
} as const;

export const dutiesFields = {
    responsibilities: 'responsibilities',
    participates_in_operation: 'participates_in_operation',
} as const;

/** The server's errors that belong to a form, under the form's names. */
export function formErrors(fields: Record<string, string>, names: Readonly<Record<string, string>>) {
    const found: Record<string, string> = {};

    for (const [field, message] of Object.entries(fields)) {
        const name = names[field.split('.')[0]];
        if (name) {
            found[name] ??= message;
        }
    }

    return found;
}

export function workspaceBody({ name, color, about, logoColor, logo }: z.output<typeof workspaceSchema>) {
    // A logo left alone is not sent: JSON has no undefined.
    return { workspace_name: name, color, about, logo_color: logoColor, logo };
}

export function maestroBody({ name, shape, eyeColor, tone, own, eyes }: z.output<typeof maestroSchema>) {
    const drawn = shape === 'own' ? own : null;

    return {
        maestro_name: name,
        shape,
        eye_color: eyeColor,
        tone,
        eyes: shape === 'ball' ? null : eyes[shape],
        // Only a drawing just chosen travels: the saved one stays where it is.
        drawing: drawn && drawn.image !== savedDrawing ? drawn.image : null,
        skin_color: drawn?.skin ?? null,
    };
}
