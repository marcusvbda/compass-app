import { Head } from '@inertiajs/react';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { RequestError } from '@/components/form/RequestError';
import { Alert } from '@/components/ui/Alert';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { PasswordFields } from '@/features/auth/PasswordFields';
import {
    limits,
    nameSchema,
    type NameValues,
    type PasswordChangeValues,
    passwordChangeSchema,
} from '@/features/auth/schemas';
import { SettingsFrame, SettingsPanel } from '@/features/settings/SettingsFrame';
import { reload } from '@/features/settings/useSettingsForm';
import { type ApiError, send } from '@/lib/http';
import { useValidatedForm } from '@/lib/useValidatedForm';

interface AccountData {
    name: string;
    email: string;
}

function ProfileForm({ account }: { account: AccountData }) {
    const { t } = useTranslation();
    const rename = useMutation<void, ApiError, NameValues>({
        mutationFn: (values) => send('/settings/account', values, 'PUT'),
        onSuccess: () => reload(),
    });
    const form = useValidatedForm(nameSchema, { name: account.name });

    return (
        <form noValidate onSubmit={form.submit(rename)} aria-labelledby="account-profile">
            <h2 id="account-profile" className="mb-4 text-base font-medium">
                {t('settings.account.profile')}
            </h2>
            <FormField label={t('auth.fields.name')} error={form.errors.name}>
                <Input
                    name="name"
                    autoComplete="name"
                    maxLength={limits.name}
                    value={form.values.name}
                    onChange={(event) => {
                        rename.reset();
                        form.set('name', event.target.value);
                    }}
                />
            </FormField>
            <FormField label={t('auth.fields.email')} hint={t('settings.account.emailHint')}>
                <Input
                    type="email"
                    autoComplete="username"
                    value={account.email}
                    readOnly
                    // Set apart from the fields that can be edited.
                    className="border-dashed text-muted hover:border-control-border focus:border-control-border-hover focus:bg-field focus:shadow-none focus-visible:outline-2"
                />
            </FormField>
            <RequestError error={rename.error} />
            {rename.isSuccess && (
                <Alert variant="success" className="mt-4">
                    {t('settings.account.nameSaved')}
                </Alert>
            )}
            <div className="mt-5 flex justify-end">
                <Button type="submit" variant="secondary" loading={rename.isPending} className="max-md:w-full">
                    {t('settings.account.saveName')}
                </Button>
            </div>
        </form>
    );
}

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

    return (
        <SettingsFrame section="account">
            <Head title={t('settings.title')} />
            <SettingsPanel
                title={t('settings.account.title')}
                description={t('settings.account.description')}
                aside={
                    <div className="grid flex-1 content-center justify-items-center gap-4 py-10 text-center">
                        <Avatar name={account.name} seed={account.email} className="size-32 text-4xl shadow-2xl" />
                        <div className="grid gap-1">
                            <p className="text-xl font-medium text-light">{account.name}</p>
                            <p className="text-muted">{account.email}</p>
                        </div>
                    </div>
                }
            >
                <ProfileForm account={account} />
                <PasswordForm email={account.email} />
            </SettingsPanel>
        </SettingsFrame>
    );
}
