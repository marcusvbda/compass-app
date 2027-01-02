import * as z from 'zod/mini';

/** The same limit as the server's. */
export const maxAnswer = 2000;

/** What someone says in their own words, typed or spoken. */
export const wordsSchema = z.string().check(z.trim(), z.minLength(1), z.maxLength(maxAnswer));
