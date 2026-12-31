import { Bell, CircleCheck, Hand, Rocket, Shield, SlidersHorizontal, TriangleAlert, Zap } from 'lucide-react';
import { type SyntheticEvent, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Slider } from '@/components/ui/Slider';
import { type Autonomy, autonomyLevels } from '@/features/onboarding/schemas';

const icons = { lowest: Shield, low: Hand, medium: SlidersHorizontal, high: Zap, highest: Rocket };

const statements = ['charge', 'tasks', 'deadlines', 'critical'] as const;

interface AutonomyStepProps {
    id: string;
    value: Autonomy;
    /** The maestro's name, which the sentences use. */
    name: string;
    onChange: (value: Autonomy) => void;
    onSubmit: (event: SyntheticEvent<HTMLFormElement>) => void;
}

export function AutonomyStep({ id, value, name, onChange, onSubmit }: AutonomyStepProps) {
    const { t } = useTranslation();
    const labelId = useId();

    return (
        <form id={id} noValidate onSubmit={onSubmit} aria-labelledby={labelId}>
            <p id={labelId} className="mb-4 text-sm">
                {t('onboarding.autonomy.label')}
            </p>
            <Slider
                label={t('onboarding.autonomy.label')}
                value={autonomyLevels.indexOf(value)}
                stops={autonomyLevels.map((level) => {
                    const Icon = icons[level];

                    return { label: t(`onboarding.autonomy.levels.${level}.label`), icon: <Icon /> };
                })}
                onChange={(index) => onChange(autonomyLevels[index])}
            />
            {/* Announced when the level changes, which changes all of it. */}
            <div aria-live="polite">
                <p className="mt-4 min-h-[3em] font-[350] text-muted">
                    {t(`onboarding.autonomy.levels.${value}.description`, { name })}
                </p>
                <ul className="mt-4 grid gap-3">
                    {statements.map((statement) => (
                        <li key={statement} className="flex items-start gap-3">
                            <CircleCheck aria-hidden className="mt-0.5 size-4.5 shrink-0 text-brand" />
                            {t(`onboarding.autonomy.levels.${value}.${statement}`)}
                        </li>
                    ))}
                </ul>
            </div>
            <ul className="mt-7 grid gap-3 text-[0.8125rem] text-muted">
                <li className="flex items-start gap-3">
                    <Bell aria-hidden className="mt-0.5 size-4 shrink-0" />
                    {t('onboarding.autonomy.chargeNote')}
                </li>
                <li className="flex items-start gap-3">
                    <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
                    {t('onboarding.autonomy.lateNote')}
                </li>
            </ul>
        </form>
    );
}
