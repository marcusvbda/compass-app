import { Head, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type SavedMaestro, savedValues } from '@/features/maestro/savedMaestro';
import { OnboardingStage } from '@/features/onboarding/OnboardingStage';
import { SettingsFrame, SettingsPanel } from '@/features/settings/SettingsFrame';
import type { Usage as MonthUsage } from '@/features/usage/usage';
import { UsageSummary } from '@/features/usage/UsageSummary';
import { settingsFrame } from '@/layouts/settings/settingsFrame';
import { defaultAccent, useAccent } from '@/lib/accent';
import { dayText } from '@/lib/day';
import type { SharedProps } from '@/types/page';

const moods = { within: 'relaxed', uncapped: 'relaxed', near: 'attentive', reached: 'downcast' } as const;

export default function Usage({ maestro, usage }: { maestro: SavedMaestro; usage: MonthUsage }) {
    const { workspace } = usePage<SharedProps & Record<string, unknown>>().props;
    const { t, i18n } = useTranslation();
    const accent = workspace?.accentColor || defaultAccent;
    const [character] = useState(() => savedValues(maestro));
    useAccent(accent);

    return (
        <SettingsFrame>
            <Head title={t('settings.title')} />
            <SettingsPanel
                title={t('settings.usage.title')}
                description={t('settings.usage.description', { name: maestro.name })}
                aside={
                    <OnboardingStage
                        step="usage"
                        mood={moods[usage.state]}
                        accent={accent}
                        maestro={character}
                        onEyes={() => undefined}
                        name={maestro.name}
                        line={t(`settings.usage.say.${usage.state}`, { day: dayText(usage.renews, i18n.language) })}
                    />
                }
            >
                <UsageSummary usage={usage} name={maestro.name} />
            </SettingsPanel>
        </SettingsFrame>
    );
}

Usage.layout = settingsFrame;
