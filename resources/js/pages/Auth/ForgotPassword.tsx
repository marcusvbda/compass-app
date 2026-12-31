import { ArrowRight, KeyRound } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { RequestError } from '@/components/form/RequestError';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { TextLink } from '@/components/ui/TextLink';
import { EmailField } from '@/features/auth/EmailField';
import { emailSchema } from '@/features/auth/schemas';
import { useForgotPassword } from '@/features/auth/useForgotPassword';
import { useValidatedForm } from '@/lib/useValidatedForm';
import { AuthLayout } from '@/layouts/auth/AuthLayout';

export default function ForgotPassword() {
    const { t } = useTranslation();
    const forgot = useForgotPassword();
    const form = useValidatedForm(emailSchema, { email: '' });

    return (
        <Card
            headingLevel={1}
            eyebrow={
                <>
                    <KeyRound aria-hidden />
                    {t('auth.forgotPassword.eyebrow')}
                </>
            }
            title={t('auth.forgotPassword.title')}
            description={t('auth.forgotPassword.description')}
        >
            <form method="post" noValidate onSubmit={form.submit(forgot)}>
                <EmailField
                    autoFocus
                    value={form.values.email}
                    error={form.errors.email}
                    onChange={(value) => form.set('email', value)}
                    readOnly={forgot.isPending}
                />
                <RequestError error={forgot.error} />
                <Button type="submit" className="auth-submit" trailingIcon={<ArrowRight />} loading={forgot.isPending}>
                    {t('auth.forgotPassword.submit')}
                </Button>
            </form>
            <p className="auth-alternative">
                <TextLink href="/login">{t('auth.backToLogin')}</TextLink>
            </p>
        </Card>
    );
}

ForgotPassword.layout = [AuthLayout];
