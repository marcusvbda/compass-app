import { useMutation } from '@tanstack/react-query';
import type { Person, Visibility } from '@/features/team/schemas';
import { reload } from '@/features/settings/useSettingsForm';
import { type ApiError, send } from '@/lib/http';

/** Someone who joined. */
export interface Member extends Person {
    id: number;
    role: string;
    avatarColor: string | null;
    avatarUrl: string | null;
}

/** Someone asked who has not joined. */
export interface Pending extends Person {
    id: number;
    status: 'sending' | 'sent' | 'failed' | 'expired';
}

export interface Team {
    visibility: Visibility;
    members: Member[];
    invitations: Pending[];
}

const onSuccess = () => reload(['team']);

/** Every change the settings make to the team. */
export function useTeam() {
    const invite = useMutation<void, ApiError, Person>({
        mutationFn: (person) => send('/settings/team/invitations', person),
        onSuccess,
    });
    const updateInvitation = useMutation<void, ApiError, Pending>({
        mutationFn: ({ id, name, position, responsibilities }) =>
            send(`/settings/team/invitations/${id}`, { name, position, responsibilities }, 'PUT'),
        onSuccess,
    });
    const revoke = useMutation<void, ApiError, number>({
        mutationFn: (id) => send(`/settings/team/invitations/${id}`, undefined, 'DELETE'),
        onSuccess,
        // Someone may have accepted it meanwhile: show the team as it is.
        onError: () => void reload(['team']),
    });
    const updateMember = useMutation<void, ApiError, Member>({
        mutationFn: ({ id, position, responsibilities }) =>
            send(`/settings/team/members/${id}`, { position, responsibilities }, 'PUT'),
        onSuccess,
    });
    const removeMember = useMutation<void, ApiError, Member>({
        mutationFn: ({ id }) => send(`/settings/team/members/${id}`, undefined, 'DELETE'),
        onSuccess,
        // Another tab may have removed them already: show the team as it is.
        onError: () => void reload(['team']),
    });
    const visibility = useMutation<void, ApiError, Visibility>({
        mutationFn: (choice) => send('/settings/team/visibility', { visibility: choice }, 'PUT'),
        onSuccess,
    });

    return { invite, updateInvitation, revoke, updateMember, removeMember, visibility };
}
