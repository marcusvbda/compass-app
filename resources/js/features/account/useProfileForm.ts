import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { usePicture } from '@/components/picture/usePicture';
import { profileSchema, type ProfileValues } from '@/features/account/schemas';
import { reload } from '@/features/settings/useSettingsForm';
import { defaultAvatarColor } from '@/lib/avatar';
import { type ApiError, send } from '@/lib/http';
import { notify } from '@/lib/notify';
import { useValidatedForm } from '@/lib/useValidatedForm';

export interface AccountData {
    name: string;
    email: string;
    avatarColor: string | null;
    avatarUrl: string | null;
}

/** The name, color, and photo being edited, which are saved together. */
export function useProfileForm(account: AccountData) {
    const { t } = useTranslation();
    const initial: ProfileValues = { name: account.name, avatar_color: account.avatarColor, photo: undefined };
    const form = useValidatedForm(profileSchema, initial);
    const save = useMutation<void, ApiError, ProfileValues>({
        mutationFn: (values) => send('/settings/account', values, 'PUT'),
        onSuccess: async () => {
            // The draft stays on screen until the saved one is here.
            await reload();
            form.set('photo', undefined);
            void notify.success(t('settings.account.profileSaved'));
        },
    });

    const set = <Field extends keyof ProfileValues>(field: Field, value: ProfileValues[Field]) => {
        save.reset();
        form.set(field, value);
    };

    const color = form.values.avatar_color ?? defaultAvatarColor(account.email);
    const picture = usePicture(account.avatarUrl, form.values.photo, color, (photo) => set('photo', photo));

    return {
        values: form.values,
        errors: form.errors,
        submit: form.submit(save),
        save,
        picture,
        changeName: (name: string) => set('name', name),
        changeColor: (next: string) => {
            set('avatar_color', next);
            picture.repaint(next);
        },
    };
}

export type ProfileFormState = ReturnType<typeof useProfileForm>;
