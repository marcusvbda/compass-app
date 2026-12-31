import { ArrowRight, UserPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { RequestError } from '@/components/form/RequestError';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { TextLink } from '@/components/ui/TextLink';
import { EmailField } from '@/features/auth/EmailField';
import { PasswordFields } from '@/features/auth/PasswordFields';
import { registerSchema } from '@/features/auth/schemas';
import { useRegister } from '@/features/auth/useRegister';
import { useValidatedForm } from '@/lib/useValidatedForm';
import { AuthLayout } from '@/layouts/auth/AuthLayout';

export default function Register() {
    const { t } = useTranslation();
    const register = useRegister();
    const form = useValidatedForm(registerSchema, { name: '', email: '', password: '', password_confirmation: '' });

    return (
        <Card
            headingLevel={1}
            eyebrow={
                <>
                    <UserPlus aria-hidden />
                    {t('auth.register.eyebrow')}
                </>
            }
            title={t('auth.register.title')}
            description={t('auth.register.description')}
        >
            <form method="post" noValidate onSubmit={form.submit(register)}>
                <FormField label={t('auth.fields.name')} error={form.errors.name}>
                    <Input
                        name="name"
                        autoComplete="name"
                        value={form.values.name}
                        onChange={(event) => form.set('name', event.target.value)}
                        readOnly={register.isPending}
                    />
                </FormField>
                <EmailField
                    value={form.values.email}
                    error={form.errors.email}
                    onChange={(value) => form.set('email', value)}
                    readOnly={register.isPending}
                />
                <PasswordFields
                    values={form.values}
                    errors={form.errors}
                    onChange={form.set}
                    readOnly={register.isPending}
                />
                <RequestError error={register.error} />
                <Button
                    type="submit"
                    className="auth-submit"
                    trailingIcon={<ArrowRight />}
                    loading={register.isPending}
                >
                    {t('auth.register.submit')}
                </Button>
            </form>
            <p className="auth-alternative">
                <span>
                    {t('auth.register.hasAccount')} <TextLink href="/login">{t('auth.register.signIn')}</TextLink>
                </span>
            </p>
        </Card>
    );
}

Register.layout = [AuthLayout];
