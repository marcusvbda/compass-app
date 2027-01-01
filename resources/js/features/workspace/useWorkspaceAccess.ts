import { router, usePage } from '@inertiajs/react';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { clearClientState } from '@/lib/clearClientState';
import { providePageWorkspace } from '@/lib/pageWorkspace';
import { usePrivateEvent } from '@/lib/realtime';
import { visit } from '@/lib/visit';
import type { SharedProps } from '@/types/page';

/**
 * Ties the page to its workspace: every change it sends names it, and the page
 * is left as soon as the person is removed from it. Another role in it shows
 * at once.
 */
export function useWorkspaceAccess() {
    const { auth, workspace } = usePage<SharedProps & Record<string, unknown>>().props;
    const client = useQueryClient();
    const id = workspace?.id;

    useEffect(() => {
        providePageWorkspace(id);

        return () => providePageWorkspace(undefined);
    }, [id]);

    // The channel and the event of workspaces.MembershipEnded.
    const channel = id && auth.user ? `workspaces.${id}.members.${auth.user.id}` : null;
    usePrivateEvent(channel, 'MembershipEnded', () => {
        // The server decides where they go: another workspace of theirs, or the onboarding.
        void clearClientState(client).then(() => visit('/'));
    });
    // The event of workspaces.MembershipChanged. A page no longer theirs answers that it is not.
    usePrivateEvent(channel, 'MembershipChanged', () => router.reload());
}
