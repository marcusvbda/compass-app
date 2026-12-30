import type { ParseKeys } from 'i18next';
import { z } from 'zod';

// Limits equal to the server's: see the form structs in handlers/auth.
export const limits = { name: 120, email: 254, passwordMin: 10, passwordMaxBytes: 72 };

const message = (key: ParseKeys) => key;

// The server counts characters, not the UTF-16 units of `length`.
const characters = (value: string) => Array.from(value).length;

const email = z
    .string()
    .trim()
    .min(1, message('validation.email.required'))
    .max(limits.email, message('validation.email.max'))
    .pipe(z.email(message('validation.email.format')));

const name = z
    .string()
    .trim()
    .min(1, message('validation.name.required'))
    .refine((value) => characters(value) <= limits.name, message('validation.name.max'));

const newPassword = z
    .string()
    .min(1, message('validation.password.required'))
    .refine((value) => characters(value) >= limits.passwordMin, message('validation.password.min'))
    .refine(
        (value) => new TextEncoder().encode(value).length <= limits.passwordMaxBytes,
        message('validation.password.max'),
    );

const confirmation = z.string().min(1, message('validation.passwordConfirmation.required'));

const matching = (values: { password: string; password_confirmation: string }) =>
    values.password === values.password_confirmation;

const mismatch = { path: ['password_confirmation'], message: message('validation.passwordConfirmation.mismatch') };

export const loginSchema = z.object({
    email,
    password: z.string().min(1, message('validation.password.required')),
    remember: z.boolean(),
});

export const registerSchema = z
    .object({ name, email, password: newPassword, password_confirmation: confirmation })
    .refine(matching, mismatch);

export const emailSchema = z.object({ email });

export const newPasswordSchema = z
    .object({ password: newPassword, password_confirmation: confirmation })
    .refine(matching, mismatch);

export type LoginValues = z.infer<typeof loginSchema>;
export type RegisterValues = z.infer<typeof registerSchema>;
export type EmailValues = z.infer<typeof emailSchema>;
export type NewPasswordValues = z.infer<typeof newPasswordSchema>;
