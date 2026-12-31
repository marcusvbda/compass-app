import { Head } from '@inertiajs/react';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { RequestError } from '@/components/form/RequestError';
import { Alert } from '@/components/ui/Alert';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { PasswordFields } from '@/features/auth/PasswordFields';
import { ProfileForm } from '@/features/account/ProfileForm';
import { type AccountData, useProfileForm } from '@/features/account/useProfileForm';
import { type PasswordChangeValues, passwordChangeSchema } from '@/features/auth/schemas';
import { SettingsFrame, SettingsPanel } from '@/features/settings/SettingsFrame';
import { type ApiError, send } from '@/lib/http';
import { useValidatedForm } from '@/lib/useValidatedForm';

const noPassword = { current_password: '', password: '', password_confirmation: '' };

function PasswordForm({ email }: { email: string }) {
    const { t } = useTranslation();
    const change = useMutation<void, ApiError, PasswordChangeValues>({
        mutationFn: (values) => send('/settings/account/password', values, 'PUT'),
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
            {change.isSuccess && (
                <Alert variant="success" className="mt-4">
                    {t('settings.account.passwordSaved')}
                </Alert>
            )}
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
    // Held here: the preview beside the form follows it before it is saved.
    const profile = useProfileForm(account);

    return (
        <SettingsFrame section="account">
            <Head title={t('settings.title')} />
            <SettingsPanel
                title={t('settings.account.title')}
                description={t('settings.account.description')}
                aside={
                    <div className="grid flex-1 content-center justify-items-center gap-4 py-10 text-center">
                        <Avatar
                            name={profile.values.name}
                            seed={account.email}
                            color={profile.color}
                            photo={profile.photo}
                            className="size-32 text-4xl shadow-2xl"
                        />
                        <div className="grid max-w-full gap-1">
                            <p className="text-xl font-medium break-words text-light">{profile.values.name}</p>
                            <p className="text-muted">{account.email}</p>
                        </div>
                    </div>
                }
            >
                <ProfileForm account={account} profile={profile} />
                <PasswordForm email={account.email} />
            </SettingsPanel>
        </SettingsFrame>
    );
}
