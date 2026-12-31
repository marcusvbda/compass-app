import { ArrowRight, CircleCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { Card } from '@/components/ui/Card';
import { AuthLayout } from '@/layouts/auth/AuthLayout';

export default function PasswordUpdated() {
    const { t } = useTranslation();

    return (
        <Card
            headingLevel={1}
            eyebrow={
                <>
                    <CircleCheck aria-hidden />
                    {t('auth.forgotPassword.eyebrow')}
                </>
            }
            title={t('auth.passwordUpdated.title')}
            description={t('auth.passwordUpdated.description')}
        >
            <div className="auth-status">
                <ButtonLink href="/login" className="auth-submit" trailingIcon={<ArrowRight />}>
                    {t('auth.login.submit')}
                </ButtonLink>
            </div>
        </Card>
    );
}

PasswordUpdated.layout = [AuthLayout];
