import type { ParseKeys } from 'i18next';
import * as z from 'zod/mini';
import { twoLetters } from '@/lib/personName';

// Equal to the server's: see the form structs in handlers. `invitations` is how
// many people a workspace's owner can have, invited or joined, until plans
// decide it.
export const teamLimits = {
    email: 254,
    inviteeName: 120,
    position: 80,
    responsibilities: 2000,
    invitations: 15,
};

export const visibilities = ['own', 'all'] as const;

// Counted in characters, as the server does: an emoji is one, not two.
export const characters = (value: string) => Array.from(value).length;

/** A schema message: the key the form translates. */
export const message = (key: ParseKeys) => key;

/** A text that must be filled in, up to `max` characters. */
const required = (max: number, empty: ParseKeys, long: ParseKeys) =>
    z.string().check(
        z.trim(),
        z.minLength(1, message(empty)),
        z.refine((value) => characters(value) <= max, message(long)),
    );

export const inviteEmailSchema = z.object({
    email: z.pipe(
        z
            .string()
            .check(
                z.trim(),
                z.toLowerCase(),
                z.minLength(1, message('validation.email.required')),
                z.maxLength(teamLimits.email, message('validation.email.max')),
            ),
        z.email(message('validation.email.format')),
    ),
});

/** What someone does day to day, which the maestro reads to give them work. */
export const responsibilities = z.string().check(
    z.trim(),
    z.refine((value) => characters(value) <= teamLimits.responsibilities, message('validation.responsibilities.max')),
);

/** What an operator is called in the team. */
export const position = required(teamLimits.position, 'validation.position.required', 'validation.position.max');

/** The roles a person can be given. A workspace has one owner, who is never made here. */
export const givenRoles = ['operator', 'admin'] as const;

export const personSchema = z
    .object({
        name: required(teamLimits.inviteeName, 'validation.inviteeName.required', 'validation.inviteeName.max').check(
            twoLetters,
        ),
        role: z.enum(givenRoles),
        position: z.string().check(z.trim()),
        responsibilities,
    })
    .check((context) => {
        // An administrator's position follows from the role, so nothing is asked.
        const result = context.value.role === 'operator' ? position.safeParse(context.value.position) : null;
        for (const issue of result?.error?.issues ?? []) {
            context.issues.push({
                code: 'custom',
                input: context.value.position,
                path: ['position'],
                message: issue.message,
            });
        }
    });

export type Person = z.output<typeof personSchema> & { email: string };
export type Visibility = (typeof visibilities)[number];
