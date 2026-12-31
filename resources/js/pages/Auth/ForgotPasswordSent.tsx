import { ArrowRight, MailCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { Card } from '@/components/ui/Card';
import { TextLink } from '@/components/ui/TextLink';
import { AuthLayout } from '@/layouts/auth/AuthLayout';

export default function ForgotPasswordSent() {
    const { t } = useTranslation();

    return (
        <Card
            headingLevel={1}
            eyebrow={
                <>
                    <MailCheck aria-hidden />
                    {t('auth.forgotPassword.eyebrow')}
                </>
            }
            title={t('auth.forgotPasswordSent.title')}
            description={t('auth.forgotPasswordSent.description')}
        >
            <div className="auth-status">
                <ButtonLink href="/login" className="auth-submit" trailingIcon={<ArrowRight />}>
                    {t('auth.backToLogin')}
                </ButtonLink>
                <p className="auth-alternative">
                    <TextLink href="/forgot-password">{t('auth.forgotPasswordSent.again')}</TextLink>
                </p>
            </div>
        </Card>
    );
}

ForgotPasswordSent.layout = [AuthLayout];
