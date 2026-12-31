import { ArrowRight, KeyRound } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { RequestError } from '@/components/form/RequestError';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { Card } from '@/components/ui/Card';
import { TextLink } from '@/components/ui/TextLink';
import { PasswordFields } from '@/features/auth/PasswordFields';
import { newPasswordSchema } from '@/features/auth/schemas';
import { useResetPassword } from '@/features/auth/useResetPassword';
import { useValidatedForm } from '@/lib/useValidatedForm';
import { AuthLayout } from '@/layouts/auth/AuthLayout';

interface ResetPasswordProps {
    valid: boolean;
    token?: string;
    email?: string;
}

export default function ResetPassword({ valid, token = '', email = '' }: ResetPasswordProps) {
    const { t } = useTranslation();
    const reset = useResetPassword(token, email);
    const form = useValidatedForm(newPasswordSchema, { password: '', password_confirmation: '' });
    const eyebrow = (
        <>
            <KeyRound aria-hidden />
            {t('auth.forgotPassword.eyebrow')}
        </>
    );

    if (!valid) {
        return (
            <Card
                headingLevel={1}
                eyebrow={eyebrow}
                title={t('auth.resetPassword.invalid.title')}
                description={t('auth.resetPassword.invalid.description')}
            >
                <div className="auth-status">
                    <ButtonLink href="/forgot-password" className="auth-submit" trailingIcon={<ArrowRight />}>
                        {t('auth.resetPassword.invalid.requestNew')}
                    </ButtonLink>
                </div>
            </Card>
        );
    }

    return (
        <Card
            headingLevel={1}
            eyebrow={eyebrow}
            title={t('auth.resetPassword.title')}
            description={t('auth.resetPassword.description', { email })}
        >
            <form method="post" noValidate onSubmit={form.submit(reset)}>
                {/* Tells a password manager which account the new password belongs to. */}
                <input type="email" autoComplete="username" value={email} readOnly hidden />
                <PasswordFields
                    values={form.values}
                    errors={form.errors}
                    onChange={form.set}
                    readOnly={reset.isPending}
                />
                {/* The link can expire while the form is open, which the server reports on the address. */}
                {form.errors.email && (
                    <Alert variant="error" className="mt-4">
                        {form.errors.email}{' '}
                        <TextLink href="/forgot-password">{t('auth.resetPassword.invalid.requestNew')}</TextLink>
                    </Alert>
                )}
                <RequestError error={reset.error} />
                <Button type="submit" className="auth-submit" trailingIcon={<ArrowRight />} loading={reset.isPending}>
                    {t('auth.resetPassword.submit')}
                </Button>
            </form>
        </Card>
    );
}

ResetPassword.layout = [AuthLayout];
