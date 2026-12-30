import { useMutation, useQueryClient } from '@tanstack/react-query';
import { clearClientState } from '@/lib/clearClientState';
import { type ApiError, send } from '@/lib/http';
import { visit } from '@/lib/visit';

export function useLogout() {
    const client = useQueryClient();

    return useMutation<void, ApiError>({
        mutationFn: () => send('/logout'),
        onSuccess: async () => {
            await clearClientState(client);
            await visit('/login');
        },
    });
}
