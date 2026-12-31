import type { ParseKeys } from 'i18next';
import * as z from 'zod/mini';

/** The letters of a text, each with its accents. Digits, symbols, and emoji are not letters. */
export const letters = (text: string): string[] => text.normalize('NFC').match(/\p{L}\p{M}*/gu) ?? [];

/** A person without a photo is shown by two letters of their name. The server counts them too. */
export const twoLetters = z.refine<string>(
    (name) => letters(name).length >= 2,
    'validation.name.letters' satisfies ParseKeys,
);

/** What to call someone. */
export const firstName = (name: string) => name.trim().split(/\s+/)[0];
