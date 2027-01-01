import i18next, { type ParseKeys } from 'i18next';
import { describe, expect, it } from 'vitest';
import { profileSchema } from '@/features/account/schemas';
import { joinSchema, registerSchema } from '@/features/auth/schemas';
import { personSchema } from '@/features/team/schemas';
import { letters } from '@/lib/personName';

const password = 'correct horse battery';
const passwords = { password, password_confirmation: password };

/** Every form that writes a person's name. */
const forms = {
    account: (name: string) => profileSchema.safeParse({ name, avatar_color: null }),
    registration: (name: string) => registerSchema.safeParse({ name, email: 'a@example.com', ...passwords }),
    acceptance: (name: string) => joinSchema.safeParse({ name, ...passwords }),
    invitation: (name: string) =>
        personSchema.safeParse({ name, role: 'operator', position: 'Lead', responsibilities: '' }),
};

describe.each(Object.entries(forms))('the name of the %s', (_, parse) => {
    it.each(['B', 'A1', 'A.', 'A ', '42', '🎉🎉'])('refuses %j, with the same message', (name) => {
        const messages = parse(name).error?.issues.map((issue) => i18next.t(issue.message as ParseKeys));

        expect(messages).toEqual(['Use pelo menos 2 letras.']);
    });

    it.each(['Jô', 'A B', 'Ω7Σ', 'o'.repeat(120)])('accepts %j', (name) => {
        expect(parse(name).success).toBe(true);
    });

    it('still stops at 120 characters', () => {
        expect(parse('o'.repeat(121)).success).toBe(false);
    });
});

describe('letters', () => {
    it('counts each with its accents, written together or apart', () => {
        expect(letters('e\u0301 1.')).toEqual(['é']);
    });
});
