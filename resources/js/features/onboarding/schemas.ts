import type { ParseKeys } from 'i18next';
import { z } from 'zod';

// `workspaces.name` holds 120 characters. The other limits have no server side
// yet, because the wizard sends nothing.
export const limits = { workspaceNameMin: 2, workspaceNameMax: 120, about: 2000, maestroName: 40 };

const shapeNames = ['ball', 'fox', 'chameleon', 'own'] as const;
export const toneNames = ['serious', 'light', 'playful'] as const;

const message = (key: ParseKeys) => key;

// The server counts characters, not the UTF-16 units of `length`.
const characters = (value: string) => Array.from(value).length;

const color = z.string().regex(/^#[0-9a-f]{6}$/i, message('validation.color.format'));

export const workspaceSchema = z.object({
    name: z
        .string()
        .trim()
        .min(1, message('validation.workspaceName.required'))
        .refine((value) => characters(value) >= limits.workspaceNameMin, message('validation.workspaceName.min'))
        .refine((value) => characters(value) <= limits.workspaceNameMax, message('validation.workspaceName.max')),
    color,
    about: z.string().refine((value) => characters(value) <= limits.about, message('validation.about.max')),
});

const ownShape = z.object({
    image: z.string().startsWith('data:image/png;base64,'),
    skin: color,
});

const eyePlacement = z.object({ x: z.number(), y: z.number(), scale: z.number().positive(), spread: z.number() });

export const maestroSchema = z
    .object({
        name: z
            .string()
            .trim()
            .min(1, message('validation.maestroName.required'))
            .refine((value) => characters(value) <= limits.maestroName, message('validation.maestroName.max')),
        shape: z.enum(shapeNames),
        eyeColor: color,
        tone: z.enum(toneNames),
        own: ownShape.nullable(),
        // Kept for each shape, so that trying another one does not undo the work.
        eyes: z.object({ fox: eyePlacement, chameleon: eyePlacement, own: eyePlacement }),
    })
    .refine((values) => values.shape !== 'own' || values.own !== null, {
        path: ['shape'],
        message: message('validation.shape.own'),
    });

export type WorkspaceValues = z.input<typeof workspaceSchema>;
export type MaestroValues = z.input<typeof maestroSchema>;
export type OwnShape = z.infer<typeof ownShape>;
export type Tone = (typeof toneNames)[number];
