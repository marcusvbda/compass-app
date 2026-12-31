import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { type ApiError, send } from '@/lib/http';
import { notify } from '@/lib/notify';

interface Resent {
    retry_after: number;
}

/** The email is only read by the server when its session no longer knows the address. */
export function useResendVerification(onSent: (retryAfter: number) => void) {
    const { t } = useTranslation();

    return useMutation<Resent, ApiError, { email?: string }>({
        mutationFn: (values) => send<Resent>('/email/verification-notification', values),
        onSuccess: ({ retry_after: retryAfter }) => {
            onSent(retryAfter);
            void notify.success(t('auth.verifyNotice.resent'));
        },
    });
}
