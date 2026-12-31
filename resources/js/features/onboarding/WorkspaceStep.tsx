import type { SyntheticEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { PictureField } from '@/components/picture/PictureField';
import type { Picture } from '@/components/picture/usePicture';
import { ColorPicker } from '@/components/ui/ColorPicker';
import { FieldGroup } from '@/components/ui/FieldGroup';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import type { WorkspaceValues } from '@/features/onboarding/schemas';
import type { WorkspaceField } from '@/features/onboarding/useWorkspaceLogo';
import { useMediaQuery } from '@/lib/useMediaQuery';
import { readyColors } from '@/lib/readyColors';

interface WorkspaceStepProps {
    id: string;
    values: WorkspaceValues;
    errors: Partial<Record<string, string>>;
    logo: Picture;
    /** Saving: the image cannot change meanwhile. */
    busy?: boolean;
    onChange: (field: WorkspaceField, value: string) => void;
    onBlur: (field: keyof WorkspaceValues) => void;
    onSubmit: (event: SyntheticEvent<HTMLFormElement>) => void;
}

export function WorkspaceStep({ id, values, errors, logo, busy, onChange, onBlur, onSubmit }: WorkspaceStepProps) {
    const { t } = useTranslation();
    // A device with a mouse has no keyboard that would cover the page.
    const pointer = useMediaQuery('(hover: hover) and (pointer: fine)');

    return (
        <form id={id} noValidate onSubmit={onSubmit}>
            <FormField label={t('onboarding.workspace.name')} error={errors.name}>
                <Input
                    name="name"
                    autoComplete="organization"
                    autoFocus={pointer}
                    placeholder={t('onboarding.workspace.namePlaceholder')}
                    value={values.name}
                    onChange={(event) => onChange('name', event.target.value)}
                    onBlur={() => values.name && onBlur('name')}
                />
            </FormField>
            <FieldGroup
                label={t('onboarding.workspace.color')}
                hint={t('onboarding.workspace.colorHint')}
                error={errors.color}
            >
                {(aria) => (
                    <div className="color-row">
                        <ColorPicker
                            {...aria}
                            options={readyColors.map(({ id: color, value }) => ({
                                value,
                                label: t(`onboarding.colors.${color}`),
                            }))}
                            customLabel={t('onboarding.colors.custom')}
                            value={values.color}
                            onChange={(value) => onChange('color', value)}
                        />
                    </div>
                )}
            </FieldGroup>
            <PictureField
                name={values.name}
                picture={logo}
                disabled={busy}
                error={errors.logo}
                colorError={errors.logoColor}
                onColor={(color) => onChange('logoColor', color)}
                text={{
                    label: t('onboarding.workspace.logo.label'),
                    limit: t('onboarding.workspace.logo.limit'),
                    upload: t('onboarding.workspace.logo.upload'),
                    replace: t('onboarding.workspace.logo.replace'),
                    remove: t('onboarding.workspace.logo.remove'),
                    color: t('onboarding.workspace.logo.color'),
                    behindImage: t('onboarding.workspace.logo.behindImage'),
                    customColor: t('onboarding.workspace.logo.customColor'),
                    crop: {
                        title: t('onboarding.workspace.logo.crop.title'),
                        hint: t('onboarding.workspace.logo.crop.hint'),
                        confirm: t('onboarding.workspace.logo.crop.confirm'),
                        cancel: t('onboarding.workspace.logo.crop.cancel'),
                    },
                }}
            />
            <FormField
                label={
                    <>
                        {t('onboarding.workspace.about')}{' '}
                        <span className="text-subtle">{t('onboarding.optional')}</span>
                    </>
                }
                hint={t('onboarding.workspace.aboutHint')}
                error={errors.about}
            >
                <Textarea
                    name="about"
                    rows={5}
                    placeholder={t('onboarding.workspace.aboutPlaceholder')}
                    value={values.about}
                    onChange={(event) => onChange('about', event.target.value)}
                    onBlur={() => onBlur('about')}
                />
            </FormField>
        </form>
    );
}
