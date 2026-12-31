import { describe, expect, it } from 'vitest';
import { limits, maestroSchema, workspaceSchema } from '@/features/onboarding/schemas';

const workspace = { name: 'Agência', color: '#ff7a1a', logoColor: null, about: '' };
const maestro = {
    name: 'Tom',
    shape: 'ball',
    eyeColor: '#7a3b1e',
    tone: 'light',
    own: null,
    eyes: {
        blue: { x: 0, y: 0, scale: 1, spread: 0 },
        pink: { x: 0, y: 0, scale: 1, spread: 0 },
        own: { x: 0, y: 0, scale: 1, spread: 0 },
    },
} as const;

/** The first message of each field, as the screen shows it. */
function errors(result: { error?: { issues: { path: PropertyKey[]; message: string }[] } }) {
    const found: Record<string, string> = {};
    for (const issue of result.error?.issues ?? []) {
        found[String(issue.path[0])] ??= issue.message;
    }

    return found;
}

describe('the workspace step', () => {
    it('accepts a name and a color, with nothing about the business', () => {
        expect(workspaceSchema.safeParse(workspace).success).toBe(true);
    });

    it.each([
        ['', 'validation.workspaceName.required'],
        ['   ', 'validation.workspaceName.required'],
        ['a', 'validation.workspaceName.min'],
        ['á'.repeat(limits.workspaceNameMax + 1), 'validation.workspaceName.max'],
    ])('refuses the name %j', (name, message) => {
        expect(errors(workspaceSchema.safeParse({ ...workspace, name }))).toEqual({ name: message });
    });

    it('counts characters, as the database does', () => {
        const name = '🎼'.repeat(limits.workspaceNameMax);

        expect(workspaceSchema.safeParse({ ...workspace, name }).success).toBe(true);
    });

    it('limits the description and refuses what is not a color', () => {
        const result = workspaceSchema.safeParse({ ...workspace, color: 'red', about: 'a'.repeat(limits.about + 1) });

        expect(errors(result)).toEqual({ color: 'validation.color.format', about: 'validation.about.max' });
    });
});

describe('the maestro step', () => {
    it('accepts the default maestro', () => {
        expect(maestroSchema.safeParse(maestro).success).toBe(true);
    });

    it('needs a name of up to 40 characters', () => {
        expect(errors(maestroSchema.safeParse({ ...maestro, name: ' ' }))).toEqual({
            name: 'validation.maestroName.required',
        });
        expect(errors(maestroSchema.safeParse({ ...maestro, name: 'a'.repeat(limits.maestroName + 1) }))).toEqual({
            name: 'validation.maestroName.max',
        });
    });

    it('needs the drawing of an own shape', () => {
        expect(errors(maestroSchema.safeParse({ ...maestro, shape: 'own' }))).toEqual({
            shape: 'validation.shape.own',
        });
    });
});
