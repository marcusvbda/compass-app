import { lazy, Suspense, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { ColorPicker } from '@/components/ui/ColorPicker';
import { FieldGroup } from '@/components/ui/FieldGroup';
import { openPhoto, type PhotoError, type PhotoSource } from '@/features/account/photo';
import type { ProfileFormState } from '@/features/account/useProfileForm';
import { avatarColors } from '@/lib/avatar';

// Loaded when asked for: a photo is chosen once in a long while.
const PhotoDialog = lazy(() =>
    import('@/features/account/PhotoDialog').then((loaded) => ({ default: loaded.PhotoDialog })),
);

/** How the person appears: the photo or the initials, and the color behind them. */
export function AvatarField({ profile, email }: { profile: ProfileFormState; email: string }) {
    const { t } = useTranslation();
    const picker = useRef<HTMLInputElement>(null);
    const [cutting, setCutting] = useState<PhotoSource | null>(null);
    const [problem, setProblem] = useState<PhotoError | null>(null);
    const { values, errors, color, photo } = profile;
    const busy = profile.save.isPending;

    const choose = async (file: File) => {
        const source = await openPhoto(file);

        if ('error' in source) {
            setProblem(source.error);

            return;
        }
        setProblem(null);
        setCutting(source);
    };

    return (
        <>
            <FieldGroup
                label={t('settings.account.photo.label')}
                hint={t('settings.account.photo.limit')}
                error={problem ? t(`validation.photo.${problem}`) : errors.photo}
                className="mt-0"
            >
                {(aria) => (
                    <div role="group" {...aria} className="flex flex-wrap items-center gap-4">
                        <Avatar
                            name={values.name}
                            seed={email}
                            color={color}
                            photo={photo}
                            className="size-16 text-xl"
                        />
                        <div className="flex flex-wrap gap-2">
                            <Button variant="secondary" disabled={busy} onClick={() => picker.current?.click()}>
                                {t(photo ? 'settings.account.photo.replace' : 'settings.account.photo.upload')}
                            </Button>
                            {photo && (
                                <Button
                                    variant="ghost"
                                    disabled={busy}
                                    onClick={() => {
                                        setProblem(null);
                                        profile.removePhoto();
                                        // This button leaves with the photo.
                                        picker.current?.parentElement?.querySelector('button')?.focus();
                                    }}
                                >
                                    {t('settings.account.photo.remove')}
                                </Button>
                            )}
                            <input
                                ref={picker}
                                type="file"
                                hidden
                                accept="image/jpeg,image/png,image/webp"
                                onChange={(event) => {
                                    const file = event.target.files?.[0];
                                    // So that choosing the same file again is noticed.
                                    event.target.value = '';
                                    if (file) {
                                        void choose(file);
                                    }
                                }}
                            />
                        </div>
                    </div>
                )}
            </FieldGroup>
            <FieldGroup
                label={t('settings.account.color.label')}
                hint={photo ? t('settings.account.color.behindPhoto') : undefined}
                error={errors.avatar_color}
            >
                {(aria) => (
                    <fieldset disabled={busy} className="min-w-0">
                        <div className="account-colors">
                            <ColorPicker
                                {...aria}
                                options={avatarColors.map(({ id, value }) => ({
                                    value,
                                    label: t(`settings.account.color.names.${id}`),
                                }))}
                                customLabel={t('settings.account.color.custom')}
                                value={color}
                                onChange={profile.changeColor}
                            />
                        </div>
                    </fieldset>
                )}
            </FieldGroup>
            {cutting && (
                <Suspense fallback={null}>
                    <PhotoDialog
                        source={cutting}
                        color={color}
                        onClose={() => setCutting(null)}
                        onUse={(cut) => {
                            profile.choosePhoto(cut);
                            setCutting(null);
                        }}
                    />
                </Suspense>
            )}
        </>
    );
}
