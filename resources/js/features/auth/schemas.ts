import type { ParseKeys } from 'i18next';
import * as z from 'zod/mini';
import { twoLetters } from '@/lib/personName';

// Limits equal to the server's: see the form structs in handlers/auth.
export const limits = { name: 120, email: 254, passwordMin: 10, passwordMaxBytes: 72 };

const message = (key: ParseKeys) => key;

// The server counts characters, not the UTF-16 units of `length`.
const characters = (value: string) => Array.from(value).length;

/** A text that cannot be left empty. */
const filled = (key: ParseKeys) => z.string().check(z.minLength(1, message(key)));

const email = z.pipe(
    z
        .string()
        .check(
            z.trim(),
            z.minLength(1, message('validation.email.required')),
            z.maxLength(limits.email, message('validation.email.max')),
        ),
    z.email(message('validation.email.format')),
);

export const personName = z.string().check(
    z.trim(),
    z.minLength(1, message('validation.name.required')),
    twoLetters,
    z.refine((value) => characters(value) <= limits.name, message('validation.name.max')),
);

const newPassword = filled('validation.password.required').check(
    z.refine((value) => characters(value) >= limits.passwordMin, message('validation.password.min')),
    z.refine(
        (value) => new TextEncoder().encode(value).length <= limits.passwordMaxBytes,
        message('validation.password.max'),
    ),
);

const confirmation = filled('validation.passwordConfirmation.required');

const matching = (values: { password: string; password_confirmation: string }) =>
    values.password === values.password_confirmation;

const mismatch = { path: ['password_confirmation'], message: message('validation.passwordConfirmation.mismatch') };

export const loginSchema = z.object({
    email,
    password: filled('validation.password.required'),
    remember: z.boolean(),
});

export const registerSchema = z
    .object({ name: personName, email, password: newPassword, password_confirmation: confirmation })
    .check(z.refine(matching, mismatch));

export const emailSchema = z.object({ email });

export const newPasswordSchema = z
    .object({ password: newPassword, password_confirmation: confirmation })
    .check(z.refine(matching, mismatch));

/** Someone joining through an invitation: the address comes with it. */
export const joinSchema = z
    .object({ name: personName, password: newPassword, password_confirmation: confirmation })
    .check(z.refine(matching, mismatch));

export const passwordChangeSchema = z
    .object({
        current_password: filled('validation.password.required'),
        password: newPassword,
        password_confirmation: confirmation,
    })
    .check(z.refine(matching, mismatch));

export type JoinValues = z.infer<typeof joinSchema>;
export type PasswordChangeValues = z.infer<typeof passwordChangeSchema>;
export type LoginValues = z.infer<typeof loginSchema>;
export type RegisterValues = z.infer<typeof registerSchema>;
export type EmailValues = z.infer<typeof emailSchema>;
export type NewPasswordValues = z.infer<typeof newPasswordSchema>;
