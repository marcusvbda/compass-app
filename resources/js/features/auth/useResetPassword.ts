import { useMutation } from '@tanstack/react-query';
import type { NewPasswordValues } from '@/features/auth/schemas';
import { type ApiError, send } from '@/lib/http';
import { visit } from '@/lib/visit';

export function useResetPassword(token: string, email: string) {
    return useMutation<void, ApiError, NewPasswordValues>({
        mutationFn: (values) => send('/reset-password', { token, email, ...values }),
        onSuccess: () => visit('/password-updated'),
    });
}
