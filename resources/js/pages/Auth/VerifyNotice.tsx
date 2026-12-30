import { usePage } from '@inertiajs/react';
import { MailCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { RequestError } from '@/components/form/RequestError';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { TextLink } from '@/components/ui/TextLink';
import { EmailField } from '@/features/auth/EmailField';
import { emailSchema } from '@/features/auth/schemas';
import { useLogout } from '@/features/auth/useLogout';
import { useResendVerification } from '@/features/auth/useResendVerification';
import { useCountdown } from '@/lib/useCountdown';
import { useValidatedForm } from '@/lib/useValidatedForm';
import type { SharedProps } from '@/types/page';

interface VerifyNoticeProps {
    /** Masked, or empty when the session no longer knows the address. */
    email: string;
    retryAfter: number;
}

export default function VerifyNotice({ email, retryAfter }: VerifyNoticeProps) {
    const { t } = useTranslation();
    const { auth } = usePage<SharedProps & Record<string, unknown>>().props;
    const [wait, setWait] = useCountdown(retryAfter);
    const resend = useResendVerification(setWait);
    const logout = useLogout();
    const form = useValidatedForm(emailSchema, { email: '' });

    const button = (
        <Button
            type={email ? 'button' : 'submit'}
            className="auth-submit"
            loading={resend.isPending}
            disabled={wait > 0}
            onClick={email ? () => resend.mutate({}) : undefined}
        >
            {wait > 0 ? t('auth.verifyNotice.wait', { count: wait }) : t('auth.verifyNotice.resend')}
        </Button>
    );

    return (
        <Card
            headingLevel={1}
            eyebrow={
                <>
                    <MailCheck aria-hidden />
                    {t('auth.verifyNotice.eyebrow')}
                </>
            }
            title={t('auth.verifyNotice.title')}
            description={email ? t('auth.verifyNotice.sent', { email }) : t('auth.verifyNotice.unknown')}
        >
            <div className="auth-status">
                {resend.isSuccess && (
                    <Alert variant="success" className="mt-4">
                        {t('auth.verifyNotice.resent')}
                    </Alert>
                )}
                <RequestError error={resend.error ?? logout.error} />
                {email ? (
                    button
                ) : (
                    <form method="post" noValidate onSubmit={form.submit(resend)}>
                        <EmailField
                            value={form.values.email}
                            error={form.errors.email}
                            onChange={(value) => form.set('email', value)}
                            readOnly={resend.isPending}
                        />
                        {button}
                    </form>
                )}
                <p className="auth-alternative">
                    {auth.user ? (
                        <Button variant="ghost" loading={logout.isPending} onClick={() => logout.mutate()}>
                            {t('auth.logout')}
                        </Button>
                    ) : (
                        <TextLink href="/login">{t('auth.backToLogin')}</TextLink>
                    )}
                </p>
            </div>
        </Card>
    );
}
