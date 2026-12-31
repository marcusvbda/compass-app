import { lazy, Suspense, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CropText } from '@/components/picture/PhotoDialog';
import { openPhoto, type PhotoError, type PhotoSource } from '@/components/picture/photo';
import type { Picture } from '@/components/picture/usePicture';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { ColorPicker } from '@/components/ui/ColorPicker';
import { FieldGroup } from '@/components/ui/FieldGroup';
import { readyColors } from '@/lib/readyColors';

// Loaded when asked for: an image is chosen once in a long while.
const PhotoDialog = lazy(() =>
    import('@/components/picture/PhotoDialog').then((loaded) => ({ default: loaded.PhotoDialog })),
);

export interface PictureText {
    label: string;
    limit: string;
    upload: string;
    replace: string;
    remove: string;
    color: string;
    /** Said of the color while an image covers it. */
    behindImage: string;
    customColor: string;
    crop: CropText;
}

interface PictureFieldProps {
    /** Whose initials stand in without an image. */
    name: string;
    picture: Picture;
    text: PictureText;
    disabled?: boolean;
    error?: string;
    colorError?: string;
    onColor: (color: string) => void;
    className?: string;
}

/** How someone, or a workspace, appears in a circle: an image or initials, and the color behind them. */
export function PictureField({
    name,
    picture,
    text,
    disabled = false,
    error,
    colorError,
    onColor,
    className,
}: PictureFieldProps) {
    const { t } = useTranslation();
    const picker = useRef<HTMLInputElement>(null);
    const [cutting, setCutting] = useState<PhotoSource | null>(null);
    const [problem, setProblem] = useState<PhotoError | null>(null);
    const { url, color } = picture;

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
                label={text.label}
                hint={text.limit}
                error={problem ? t(`validation.photo.${problem}`) : error}
                className={className}
            >
                {(aria) => (
                    <div role="group" {...aria} className="flex flex-wrap items-center gap-4">
                        <Avatar name={name} seed={name} color={color} photo={url} className="size-16 text-xl" />
                        <div className="flex flex-wrap gap-2">
                            <Button variant="secondary" disabled={disabled} onClick={() => picker.current?.click()}>
                                {url ? text.replace : text.upload}
                            </Button>
                            {url && (
                                <Button
                                    variant="ghost"
                                    disabled={disabled}
                                    onClick={() => {
                                        setProblem(null);
                                        picture.remove();
                                        // This button leaves with the image.
                                        picker.current?.parentElement?.querySelector('button')?.focus();
                                    }}
                                >
                                    {text.remove}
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
            <FieldGroup label={text.color} hint={url ? text.behindImage : undefined} error={colorError}>
                {(aria) => (
                    <fieldset disabled={disabled} className="min-w-0">
                        <div className="color-row">
                            <ColorPicker
                                {...aria}
                                options={readyColors.map(({ id, value }) => ({
                                    value,
                                    label: t(`onboarding.colors.${id}`),
                                }))}
                                customLabel={text.customColor}
                                value={color}
                                onChange={onColor}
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
                        text={text.crop}
                        onClose={() => setCutting(null)}
                        onUse={(cut) => {
                            picture.choose(cut);
                            setCutting(null);
                        }}
                    />
                </Suspense>
            )}
        </>
    );
}
