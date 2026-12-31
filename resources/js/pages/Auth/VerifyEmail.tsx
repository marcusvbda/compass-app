import { ArrowRight, MailCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { RequestError } from '@/components/form/RequestError';
import { Button } from '@/components/ui/Button';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { Card } from '@/components/ui/Card';
import { type LinkState, useConfirmEmail } from '@/features/auth/useConfirmEmail';
import { AuthLayout } from '@/layouts/auth/AuthLayout';

interface VerifyEmailProps {
    state: LinkState;
    /** Present only while the link can still be used. */
    token?: string;
}

export default function VerifyEmail({ state: opened, token = '' }: VerifyEmailProps) {
    const { t } = useTranslation();
    const confirm = useConfirmEmail(token);
    const state = confirm.data?.state ?? opened;

    return (
        <Card
            headingLevel={1}
            eyebrow={
                <>
                    <MailCheck aria-hidden />
                    {t('auth.verifyEmail.eyebrow')}
                </>
            }
            title={t(`auth.verifyEmail.${state}.title`)}
            description={t(`auth.verifyEmail.${state}.description`)}
        >
            {/* Announces the result of the button, which disappears with it. */}
            <p role="status" className="sr-only">
                {confirm.isSuccess ? t(`auth.verifyEmail.${state}.title`) : ''}
            </p>
            <div className="auth-status">
                <RequestError error={confirm.error} />
                {state === 'valid' && (
                    <Button className="auth-submit" loading={confirm.isPending} onClick={() => confirm.mutate()}>
                        {t('auth.verifyEmail.confirm')}
                    </Button>
                )}
                {state === 'confirmed' && (
                    <ButtonLink href="/login" className="auth-submit" trailingIcon={<ArrowRight />}>
                        {t('auth.login.submit')}
                    </ButtonLink>
                )}
                {(state === 'expired' || state === 'invalid') && (
                    <ButtonLink href="/email/verify" className="auth-submit" trailingIcon={<ArrowRight />}>
                        {t('auth.verifyEmail.requestNew')}
                    </ButtonLink>
                )}
            </div>
        </Card>
    );
}

VerifyEmail.layout = [AuthLayout];
