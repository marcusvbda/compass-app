import type { SyntheticEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ColorPicker } from '@/components/ui/ColorPicker';
import { FieldGroup } from '@/components/ui/FieldGroup';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { workspaceColors } from '@/features/onboarding/palette';
import type { WorkspaceValues } from '@/features/onboarding/schemas';
import { useMediaQuery } from '@/lib/useMediaQuery';

interface WorkspaceStepProps {
    id: string;
    values: WorkspaceValues;
    errors: Partial<Record<string, string>>;
    onChange: (field: keyof WorkspaceValues, value: string) => void;
    onBlur: (field: keyof WorkspaceValues) => void;
    onSubmit: (event: SyntheticEvent<HTMLFormElement>) => void;
}

export function WorkspaceStep({ id, values, errors, onChange, onBlur, onSubmit }: WorkspaceStepProps) {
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
                    <ColorPicker
                        {...aria}
                        options={workspaceColors.map(({ id: color, value }) => ({
                            value,
                            label: t(`onboarding.colors.${color}`),
                        }))}
                        customLabel={t('onboarding.colors.custom')}
                        value={values.color}
                        onChange={(value) => onChange('color', value)}
                    />
                )}
            </FieldGroup>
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
