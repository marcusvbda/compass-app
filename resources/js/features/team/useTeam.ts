import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { Person, Visibility } from '@/features/team/schemas';
import { reload } from '@/features/settings/useSettingsForm';
import { type ApiError, send } from '@/lib/http';
import { notify } from '@/lib/notify';
import type { WorkspaceRole } from '@/lib/role';

/** Someone who joined. */
export interface Member extends Omit<Person, 'role'> {
    id: number;
    role: WorkspaceRole;
    participatesInOperation: boolean;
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

/** Every change the settings make to the team. */
export function useTeam() {
    const { t } = useTranslation();
    /** The team and the sidebar's count of it, as they are now. */
    const refresh = () => reload(['team', 'summary']);
    /** Shows the team as it is now, and then says what was done. */
    const done = async (message: string) => {
        await refresh();
        void notify.success(message);
    };

    const invite = useMutation<void, ApiError, Person>({
        mutationFn: (person) => send('/settings/team/invitations', person),
        onSuccess: () => done(t('settings.team.invited')),
    });
    const updateInvitation = useMutation<void, ApiError, Pending>({
        mutationFn: ({ id, name, role, position, responsibilities }) =>
            send(`/settings/team/invitations/${id}`, { name, role, position, responsibilities }, 'PUT'),
        onSuccess: () => done(t('settings.saved')),
    });
    const revoke = useMutation<void, ApiError, number>({
        mutationFn: (id) => send(`/settings/team/invitations/${id}`, undefined, 'DELETE'),
        onSuccess: () => done(t('settings.team.revoked')),
        // Someone may have accepted it meanwhile: show the team as it is.
        onError: () => void refresh(),
    });
    const updateMember = useMutation<void, ApiError, Person & { id: number }>({
        mutationFn: ({ id, role, position, responsibilities }) =>
            send(`/settings/team/members/${id}`, { role, position, responsibilities }, 'PUT'),
        onSuccess: () => done(t('settings.saved')),
    });
    const removeMember = useMutation<void, ApiError, Member>({
        mutationFn: ({ id }) => send(`/settings/team/members/${id}`, undefined, 'DELETE'),
        onSuccess: (_, { name }) => done(t('settings.team.removed', { name })),
        // Another tab may have removed them already: show the team as it is.
        onError: () => void refresh(),
    });
    const visibility = useMutation<void, ApiError, Visibility>({
        mutationFn: (choice) => send('/settings/team/visibility', { visibility: choice }, 'PUT'),
        onSuccess: () => done(t('settings.saved')),
    });

    return { invite, updateInvitation, revoke, updateMember, removeMember, visibility };
}
