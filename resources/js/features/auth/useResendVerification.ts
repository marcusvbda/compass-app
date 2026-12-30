import { useMutation } from '@tanstack/react-query';
import { type ApiError, send } from '@/lib/http';

interface Resent {
    retry_after: number;
}

/** The email is only read by the server when its session no longer knows the address. */
export function useResendVerification(onSent: (retryAfter: number) => void) {
    return useMutation<Resent, ApiError, { email?: string }>({
        mutationFn: (values) => send<Resent>('/email/verification-notification', values),
        onSuccess: ({ retry_after: retryAfter }) => onSent(retryAfter),
    });
}
