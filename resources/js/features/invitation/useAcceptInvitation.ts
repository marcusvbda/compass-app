import { router } from '@inertiajs/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { JoinValues } from '@/features/auth/schemas';
import { clearClientState } from '@/lib/clearClientState';
import { type ApiError, send } from '@/lib/http';
import { visit } from '@/lib/visit';

/** Accepts an invitation. Someone signed in sends only the token. */
export function useAcceptInvitation(token: string) {
    const client = useQueryClient();

    return useMutation<void, ApiError, Partial<JoinValues>>({
        mutationFn: (values) => send('/invitation-acceptances', { token, ...values }),
        onSuccess: async () => {
            // Someone signed in may come from another workspace.
            await clearClientState(client);
            await visit('/');
        },
        onError: ({ failure }) => {
            // The link changed while the page was open: show what it can do now.
            if (failure.kind === 'validation' && failure.fields.token) {
                router.reload();
            }
        },
    });
}
