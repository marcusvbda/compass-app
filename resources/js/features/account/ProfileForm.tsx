import { useTranslation } from 'react-i18next';
import { RequestError } from '@/components/form/RequestError';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { AvatarField } from '@/features/account/AvatarField';
import type { AccountData, ProfileFormState } from '@/features/account/useProfileForm';
import { limits } from '@/features/auth/schemas';

export function ProfileForm({ account, profile }: { account: AccountData; profile: ProfileFormState }) {
    const { t } = useTranslation();
    const { save } = profile;

    return (
        <form noValidate onSubmit={profile.submit} aria-labelledby="account-profile">
            <h2 id="account-profile" className="mb-4 text-base font-medium">
                {t('settings.account.profile')}
            </h2>
            <AvatarField profile={profile} email={account.email} />
            <FormField label={t('auth.fields.name')} error={profile.errors.name}>
                <Input
                    name="name"
                    autoComplete="name"
                    maxLength={limits.name}
                    readOnly={save.isPending}
                    value={profile.values.name}
                    onChange={(event) => profile.changeName(event.target.value)}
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
            <RequestError error={save.error} />
            {save.isSuccess && (
                <Alert variant="success" className="mt-4">
                    {t('settings.account.profileSaved')}
                </Alert>
            )}
            <div className="mt-5 flex justify-end">
                <Button type="submit" variant="secondary" loading={save.isPending} className="max-md:w-full">
                    {t('settings.account.saveProfile')}
                </Button>
            </div>
        </form>
    );
}
