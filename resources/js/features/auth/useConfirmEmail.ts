import { useMutation } from '@tanstack/react-query';
import { type ApiError, send } from '@/lib/http';

export type LinkState = 'valid' | 'confirmed' | 'expired' | 'invalid';

export function useConfirmEmail(token: string) {
    return useMutation<{ state: LinkState }, ApiError>({
        mutationFn: () => send<{ state: LinkState }>('/email/verify', { token }),
    });
}
