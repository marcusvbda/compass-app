import { ArrowRight, Lock, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { RequestError } from '@/components/form/RequestError';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Checkbox } from '@/components/ui/Checkbox';
import { FormField } from '@/components/ui/FormField';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { TextLink } from '@/components/ui/TextLink';
import { EmailField } from '@/features/auth/EmailField';
import { loginSchema } from '@/features/auth/schemas';
import { useLogin } from '@/features/auth/useLogin';
import { useValidatedForm } from '@/lib/useValidatedForm';
import { AuthLayout } from '@/layouts/auth/AuthLayout';

export default function Login({ canRegister = false }: { canRegister?: boolean }) {
    const { t } = useTranslation();
    const login = useLogin();
    const form = useValidatedForm(loginSchema, { email: '', password: '', remember: false });

    return (
        <Card
            headingLevel={1}
            eyebrow={
                <>
                    <ShieldCheck aria-hidden />
                    {t('auth.login.eyebrow')}
                </>
            }
            title={t('auth.login.title')}
            description={t('auth.login.description')}
        >
            <form method="post" noValidate onSubmit={form.submit(login)}>
                <EmailField
                    autoFocus
                    value={form.values.email}
                    error={form.errors.email}
                    onChange={(value) => form.set('email', value)}
                    readOnly={login.isPending}
                />
                <FormField label={t('auth.fields.password')} error={form.errors.password}>
                    <PasswordInput
                        name="password"
                        autoComplete="current-password"
                        placeholder={t('auth.fields.passwordPlaceholder')}
                        showLabel={t('auth.fields.showPassword')}
                        hideLabel={t('auth.fields.hidePassword')}
                        value={form.values.password}
                        onChange={(event) => form.set('password', event.target.value)}
                        readOnly={login.isPending}
                    />
                </FormField>
                <div className="auth-options">
                    <Checkbox
                        label={t('auth.login.remember')}
                        checked={form.values.remember}
                        onCheckedChange={(checked) => form.set('remember', checked === true)}
                        disabled={login.isPending}
                    />
                    <TextLink href="/forgot-password">{t('auth.login.forgot')}</TextLink>
                </div>
                {login.error?.failure.kind === 'unverified' && (
                    <Alert variant="error" className="mt-4">
                        {t('auth.login.unverified')} <TextLink href="/email/verify">{t('auth.login.resend')}</TextLink>
                    </Alert>
                )}
                <RequestError error={login.error} />
                <Button type="submit" className="auth-submit" trailingIcon={<ArrowRight />} loading={login.isPending}>
                    {t('auth.login.submit')}
                </Button>
            </form>
            {canRegister && (
                <p className="auth-alternative">
                    <span>
                        {t('auth.login.noAccount')}{' '}
                        <TextLink href="/register">{t('auth.login.createAccount')}</TextLink>
                    </span>
                </p>
            )}
            <p className="auth-note">
                <Lock aria-hidden />
                {t('auth.login.note')}
            </p>
        </Card>
    );
}

Login.layout = [AuthLayout];
