import * as z from 'zod/mini';
import { savedDrawing } from '@/features/maestro/savedDrawing';
import { characters, message, type Person, responsibilities, type Visibility } from '@/features/team/schemas';

// Equal to the server's: see the form structs in handlers/onboarding.
export const limits = { workspaceNameMin: 2, workspaceNameMax: 120, about: 2000, maestroName: 40 };

const shapeNames = ['ball', 'blue', 'pink', 'own'] as const;
export const toneNames = ['serious', 'light', 'playful'] as const;
/** From the most cautious to the most autonomous. */
export const autonomyLevels = ['lowest', 'low', 'medium', 'high', 'highest'] as const;

const color = z.string().check(z.regex(/^#[0-9a-f]{6}$/i, message('validation.color.format')));

export const workspaceSchema = z.object({
    name: z.string().check(
        z.trim(),
        z.minLength(1, message('validation.workspaceName.required')),
        z.refine((value) => characters(value) >= limits.workspaceNameMin, message('validation.workspaceName.min')),
        z.refine((value) => characters(value) <= limits.workspaceNameMax, message('validation.workspaceName.max')),
    ),
    color,
    /** Null while the logo follows the workspace's color. */
    logoColor: z.nullable(color),
    /** Left out to keep the logo, null to remove it, or a new JPEG. */
    logo: z.optional(z.nullable(z.string())),
    about: z.string().check(z.refine((value) => characters(value) <= limits.about, message('validation.about.max'))),
});

const ownShape = z.object({
    // A file just chosen, or the one saved before.
    image: z.string().check(z.refine((value) => value.startsWith('data:image/png;base64,') || value === savedDrawing)),
    skin: color,
});

const eyePlacement = z.object({
    x: z.number(),
    y: z.number(),
    scale: z.number().check(z.positive()),
    spread: z.number(),
});

export const maestroSchema = z
    .object({
        name: z.string().check(
            z.trim(),
            z.minLength(1, message('validation.maestroName.required')),
            z.refine((value) => characters(value) <= limits.maestroName, message('validation.maestroName.max')),
        ),
        shape: z.enum(shapeNames),
        eyeColor: color,
        tone: z.enum(toneNames),
        own: z.nullable(ownShape),
        // A saved drawing that is not stored yet: nothing stands in for it meanwhile.
        awaited: z.optional(z.boolean()),
        // Kept for each shape, so that trying another one does not undo the work.
        eyes: z.object({ blue: eyePlacement, pink: eyePlacement, own: eyePlacement }),
    })
    .check(
        z.refine((values) => values.shape !== 'own' || values.own !== null, {
            path: ['shape'],
            message: message('validation.shape.own'),
        }),
    );

/** What the owner does in the operation, which they say whether or not there is a team. */
export const dutiesSchema = z.object({ responsibilities, participates_in_operation: z.boolean() });

export type WorkspaceValues = z.input<typeof workspaceSchema>;
export type MaestroValues = z.input<typeof maestroSchema>;
export type OwnShape = z.infer<typeof ownShape>;
export type Tone = (typeof toneNames)[number];

export type Autonomy = (typeof autonomyLevels)[number];

export interface TeamValues {
    invitations: Person[];
    visibility: Visibility;
}
