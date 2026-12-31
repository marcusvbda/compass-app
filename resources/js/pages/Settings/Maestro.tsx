import { Head, usePage } from '@inertiajs/react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MaestroStep } from '@/features/onboarding/MaestroStep';
import { OnboardingStage } from '@/features/onboarding/OnboardingStage';
import { maestroBody, maestroFields } from '@/features/onboarding/requests';
import { type SavedMaestro, savedValues } from '@/features/onboarding/savedMaestro';
import { maestroSchema } from '@/features/onboarding/schemas';
import { SettingsFrame, SettingsPanel } from '@/features/settings/SettingsFrame';
import { useSettingsForm } from '@/features/settings/useSettingsForm';
import { defaultAccent, useAccent } from '@/lib/accent';
import type { SharedProps } from '@/types/page';
import { settingsFrame } from '@/layouts/settings/settingsFrame';

export default function Maestro({ maestro }: { maestro: SavedMaestro }) {
    const { workspace } = usePage<SharedProps & Record<string, unknown>>().props;
    const { t } = useTranslation();
    const formId = useId();
    const accent = workspace?.accentColor || defaultAccent;
    const [initial] = useState(() => savedValues(maestro));
    const form = useSettingsForm(maestroSchema, initial, {
        url: '/settings/maestro',
        body: maestroBody,
        names: maestroFields,
    });
    useAccent(accent);
    const name = form.values.name.trim() || t('onboarding.maestro.defaultName');

    return (
        <SettingsFrame
            save={{
                form: formId,
                dirty: form.dirty,
                saving: form.save.isPending,
                saved: form.save.isSuccess,
                error: form.save.error,
            }}
        >
            <Head title={t('settings.title')} />
            <SettingsPanel
                title={t('settings.maestro.title', { name })}
                description={t('settings.maestro.description')}
                aside={
                    <OnboardingStage
                        step="maestro"
                        accent={accent}
                        maestro={form.values}
                        onEyes={(eyes) => form.set('eyes', eyes)}
                        name={name}
                        line={t(`onboarding.maestro.tones.${form.values.tone}.say`)}
                    />
                }
            >
                <MaestroStep
                    id={formId}
                    values={form.values}
                    errors={form.errors}
                    onChange={form.set}
                    onBlur={form.validateField}
                    onSubmit={form.submit}
                />
            </SettingsPanel>
        </SettingsFrame>
    );
}

Maestro.layout = settingsFrame;
