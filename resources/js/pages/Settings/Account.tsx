import { Head } from '@inertiajs/react';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { RequestError } from '@/components/form/RequestError';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { PasswordFields } from '@/features/auth/PasswordFields';
import { ProfileForm } from '@/features/account/ProfileForm';
import { RoleBadge } from '@/features/account/RoleBadge';
import type { AccountData } from '@/features/account/useProfileForm';
import { type PasswordChangeValues, passwordChangeSchema } from '@/features/auth/schemas';
import { SettingsFrame, SettingsPanel } from '@/features/settings/SettingsFrame';
import { type ApiError, send } from '@/lib/http';
import { notify } from '@/lib/notify';
import { useValidatedForm } from '@/lib/useValidatedForm';
import { settingsFrame } from '@/layouts/settings/settingsFrame';

const noPassword = { current_password: '', password: '', password_confirmation: '' };

function PasswordForm({ email }: { email: string }) {
    const { t } = useTranslation();
    const change = useMutation<void, ApiError, PasswordChangeValues>({
        mutationFn: (values) => send('/settings/account/password', values, 'PUT'),
        onSuccess: () => void notify.success(t('settings.account.passwordSaved')),
    });
    const form = useValidatedForm(passwordChangeSchema, noPassword);

    return (
        <form
            noValidate
            aria-labelledby="account-password"
            className="mt-8 border-t border-line pt-6"
            onSubmit={form.submit({
                ...change,
                // The passwords leave the screen once they are saved.
                mutate: (values, options) =>
                    change.mutate(values, {
                        ...options,
                        onSuccess: () => form.reset(),
                    }),
            })}
        >
            <h2 id="account-password" className="mb-4 text-base font-medium">
                {t('settings.account.password')}
            </h2>
            <input type="email" autoComplete="username" value={email} readOnly hidden />
            <FormField label={t('settings.account.currentPassword')} error={form.errors.current_password}>
                <PasswordInput
                    name="current_password"
                    autoComplete="current-password"
                    showLabel={t('auth.fields.showPassword')}
                    hideLabel={t('auth.fields.hidePassword')}
                    readOnly={change.isPending}
                    value={form.values.current_password}
                    onChange={(event) => form.set('current_password', event.target.value)}
                />
            </FormField>
            <PasswordFields values={form.values} errors={form.errors} onChange={form.set} readOnly={change.isPending} />
            <RequestError error={change.error} />
            <div className="mt-5 flex justify-end">
                <Button type="submit" variant="secondary" loading={change.isPending} className="max-md:w-full">
                    {t('settings.account.savePassword')}
                </Button>
            </div>
        </form>
    );
}

export default function Account({ account }: { account: AccountData }) {
    const { t } = useTranslation();

    return (
        <SettingsFrame>
            <Head title={t('settings.title')} />
            <SettingsPanel
                column
                title={t('settings.account.title')}
                badge={<RoleBadge />}
                description={t('settings.account.description')}
            >
                <ProfileForm account={account} />
                <PasswordForm email={account.email} />
            </SettingsPanel>
        </SettingsFrame>
    );
}

Account.layout = settingsFrame;
