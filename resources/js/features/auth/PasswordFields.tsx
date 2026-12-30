import { useTranslation } from 'react-i18next';
import { FormField } from '@/components/ui/FormField';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { limits } from '@/features/auth/schemas';

type Field = 'password' | 'password_confirmation';

interface PasswordFieldsProps {
    values: Record<Field, string>;
    errors: Partial<Record<string, string>>;
    onChange: (field: Field, value: string) => void;
    readOnly: boolean;
}

/** A new password and its confirmation, as sign-up and reset ask for them. */
export function PasswordFields({ values, errors, onChange, readOnly }: PasswordFieldsProps) {
    const { t } = useTranslation();
    const shared = {
        autoComplete: 'new-password',
        readOnly,
        showLabel: t('auth.fields.showPassword'),
        hideLabel: t('auth.fields.hidePassword'),
    };

    return (
        <>
            <FormField
                label={t('auth.fields.password')}
                hint={t('auth.fields.passwordHint', { count: limits.passwordMin })}
                error={errors.password}
            >
                <PasswordInput
                    {...shared}
                    name="password"
                    value={values.password}
                    onChange={(event) => onChange('password', event.target.value)}
                />
            </FormField>
            <FormField label={t('auth.fields.passwordConfirmation')} error={errors.password_confirmation}>
                <PasswordInput
                    {...shared}
                    name="password_confirmation"
                    value={values.password_confirmation}
                    onChange={(event) => onChange('password_confirmation', event.target.value)}
                />
            </FormField>
        </>
    );
}
