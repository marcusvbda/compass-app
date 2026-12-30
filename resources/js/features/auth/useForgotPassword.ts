import { useMutation } from '@tanstack/react-query';
import type { EmailValues } from '@/features/auth/schemas';
import { type ApiError, send } from '@/lib/http';
import { visit } from '@/lib/visit';

export function useForgotPassword() {
    return useMutation<void, ApiError, EmailValues>({
        mutationFn: (values) => send('/forgot-password', values),
        onSuccess: () => visit('/forgot-password/sent'),
    });
}
