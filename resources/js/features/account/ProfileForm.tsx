import { useTranslation } from 'react-i18next';
import { RequestError } from '@/components/form/RequestError';
import { PictureField } from '@/components/picture/PictureField';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { type AccountData, useProfileForm } from '@/features/account/useProfileForm';
import { limits } from '@/features/auth/schemas';

export function ProfileForm({ account }: { account: AccountData }) {
    const { t } = useTranslation();
    const profile = useProfileForm(account);
    const { save } = profile;

    return (
        <form noValidate onSubmit={profile.submit} aria-labelledby="account-profile">
            <h2 id="account-profile" className="mb-4 text-base font-medium">
                {t('settings.account.profile')}
            </h2>
            <PictureField
                name={profile.values.name}
                picture={profile.picture}
                disabled={save.isPending}
                error={profile.errors.photo}
                colorError={profile.errors.avatar_color}
                onColor={profile.changeColor}
                className="mt-0"
                text={{
                    label: t('settings.account.photo.label'),
                    limit: t('settings.account.photo.limit'),
                    upload: t('settings.account.photo.upload'),
                    replace: t('settings.account.photo.replace'),
                    remove: t('settings.account.photo.remove'),
                    color: t('settings.account.color.label'),
                    behindImage: t('settings.account.color.behindPhoto'),
                    customColor: t('settings.account.color.custom'),
                    crop: {
                        title: t('settings.account.photo.crop.title'),
                        hint: t('settings.account.photo.crop.hint'),
                        confirm: t('settings.account.photo.crop.confirm'),
                        cancel: t('settings.account.photo.crop.cancel'),
                    },
                }}
            />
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
            <div className="mt-5 flex justify-end">
                <Button type="submit" variant="secondary" loading={save.isPending} className="max-md:w-full">
                    {t('settings.account.saveProfile')}
                </Button>
            </div>
        </form>
    );
}
