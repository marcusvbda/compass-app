import { router } from '@inertiajs/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { clearClientState } from '@/lib/clearClientState';
import { type ApiError, send } from '@/lib/http';
import { visit } from '@/lib/visit';

/** Enters another workspace, with nothing left of the previous one. */
export function useSwitchWorkspace() {
    const client = useQueryClient();

    return useMutation<void, ApiError, number>({
        mutationFn: (id) => send('/current-workspace', { workspace_id: id }, 'PUT'),
        onSuccess: async () => {
            await clearClientState(client);
            // The same place in the other workspace: its settings open where the person may go.
            await visit(window.location.pathname.startsWith('/settings') ? '/settings' : '/');
        },
        // They may have been removed from it meanwhile.
        onError: () => router.reload({ only: ['workspaces', 'canCreateWorkspace'] }),
    });
}
