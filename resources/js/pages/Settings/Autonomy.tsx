import { Head, usePage } from '@inertiajs/react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import * as z from 'zod/mini';
import { AutonomyStep } from '@/features/onboarding/AutonomyStep';
import { OnboardingStage } from '@/features/onboarding/OnboardingStage';
import { type SavedMaestro, savedValues } from '@/features/onboarding/savedMaestro';
import { autonomyLevels } from '@/features/onboarding/schemas';
import { SettingsFrame, SettingsPanel } from '@/features/settings/SettingsFrame';
import { useSettingsForm } from '@/features/settings/useSettingsForm';
import { defaultAccent, useAccent } from '@/lib/accent';
import type { SharedProps } from '@/types/page';
import { settingsFrame } from '@/layouts/settings/settingsFrame';

const autonomySchema = z.object({ autonomy: z.enum(autonomyLevels) });

export default function Autonomy({ maestro }: { maestro: SavedMaestro }) {
    const { workspace } = usePage<SharedProps & Record<string, unknown>>().props;
    const { t } = useTranslation();
    const formId = useId();
    const accent = workspace?.accentColor || defaultAccent;
    const form = useSettingsForm(
        autonomySchema,
        { autonomy: maestro.autonomy },
        { url: '/settings/autonomy', body: (values) => values, names: { autonomy: 'autonomy' } },
    );
    const [character] = useState(() => savedValues(maestro));
    useAccent(accent);
    const level = form.values.autonomy;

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
                title={t('settings.autonomy.title', { name: maestro.name })}
                description={t('settings.autonomy.description')}
                aside={
                    <OnboardingStage
                        step="autonomy"
                        accent={accent}
                        maestro={character}
                        onEyes={() => undefined}
                        name={maestro.name}
                        line={t(`onboarding.autonomy.levels.${level}.say`)}
                    />
                }
            >
                <AutonomyStep
                    id={formId}
                    value={level}
                    name={maestro.name}
                    onChange={(value) => form.set('autonomy', value)}
                    onSubmit={form.submit}
                />
            </SettingsPanel>
        </SettingsFrame>
    );
}

Autonomy.layout = settingsFrame;
