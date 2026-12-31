import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { photoCanvas } from '@/features/account/photo';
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
    // The cut of a photo not saved yet, to paint it again over another color.
    const [cut, setCut] = useState<CanvasImageSource | null>(null);
    const save = useMutation<void, ApiError, ProfileValues>({
        mutationFn: (values) => send('/settings/account', values, 'PUT'),
        onSuccess: async () => {
            // The draft stays on screen until the saved one is here.
            await reload();
            setCut(null);
            form.set('photo', undefined);
            void notify.success(t('settings.account.profileSaved'));
        },
    });

    const color = form.values.avatar_color ?? defaultAvatarColor(account.email);
    const photo = form.values.photo === undefined ? account.avatarUrl : form.values.photo;

    const set = <Field extends keyof ProfileValues>(field: Field, value: ProfileValues[Field]) => {
        save.reset();
        form.set(field, value);
    };

    const changeColor = (next: string) => {
        set('avatar_color', next);
        if (cut) {
            form.set('photo', photoCanvas.paint(cut, next));
        }
    };

    const choosePhoto = (next: CanvasImageSource) => {
        setCut(next);
        set('photo', photoCanvas.paint(next, color));
    };

    const removePhoto = () => {
        setCut(null);
        // With none saved, there is only the draft to drop.
        set('photo', account.avatarUrl ? null : undefined);
    };

    return {
        values: form.values,
        errors: form.errors,
        submit: form.submit(save),
        save,
        color,
        photo,
        changeName: (name: string) => set('name', name),
        changeColor,
        choosePhoto,
        removePhoto,
    };
}

export type ProfileFormState = ReturnType<typeof useProfileForm>;
