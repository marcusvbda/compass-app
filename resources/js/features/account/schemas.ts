import * as z from 'zod/mini';
import { personName } from '@/features/auth/schemas';

export const profileSchema = z.object({
    name: personName,
    /** Null until the person picks one. */
    avatar_color: z.nullable(z.string()),
    /** Left out to keep the photo, null to remove it, or a new JPEG. */
    photo: z.optional(z.nullable(z.string())),
});

export type ProfileValues = z.infer<typeof profileSchema>;
