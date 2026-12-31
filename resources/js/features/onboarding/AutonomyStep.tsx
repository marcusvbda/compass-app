import { Bell, Circle, CircleCheck, Hand, Rocket, Shield, SlidersHorizontal, TriangleAlert, Zap } from 'lucide-react';
import { type SyntheticEvent, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Slider } from '@/components/ui/Slider';
import { type Autonomy, autonomyLevels } from '@/features/onboarding/schemas';
import { cn } from '@/lib/cn';

const icons = { lowest: Shield, low: Hand, medium: SlidersHorizontal, high: Zap, highest: Rocket };

// From the least to the most delicate: each level adds the next one to what the
// maestro does on its own.
const abilities = ['charge', 'tasks', 'deadlines', 'archive', 'critical'] as const;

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
    const headingId = useId();
    const level = autonomyLevels.indexOf(value);

    return (
        <form id={id} noValidate onSubmit={onSubmit} aria-labelledby={labelId}>
            <p id={labelId} className="mb-4 text-sm">
                {t('onboarding.autonomy.label')}
            </p>
            <Slider
                label={t('onboarding.autonomy.label')}
                value={level}
                stops={autonomyLevels.map((stop) => {
                    const Icon = icons[stop];

                    return { label: t(`onboarding.autonomy.levels.${stop}.label`), icon: <Icon /> };
                })}
                onChange={(index) => onChange(autonomyLevels[index])}
            />
            {/* Announced when the level changes, which changes all of it. */}
            <div aria-live="polite">
                <p className="mt-4 min-h-[3em] font-[350] text-muted">
                    {t(`onboarding.autonomy.levels.${value}.description`, { name })}
                </p>
                <p id={headingId} className="mt-4 text-[0.8125rem] text-muted">
                    {t('onboarding.autonomy.heading', { name })}
                </p>
                {/* Always the same list, so that what a level adds can be seen. */}
                <ul aria-labelledby={headingId} className="mt-3 grid gap-3">
                    {abilities.map((ability, index) => {
                        const allowed = index <= level;
                        const Mark = allowed ? CircleCheck : Circle;

                        return (
                            <li
                                key={ability}
                                aria-disabled={!allowed || undefined}
                                className={cn('flex items-start gap-3 transition-opacity', !allowed && 'opacity-45')}
                            >
                                <Mark aria-hidden className={cn('mt-0.5 size-4.5 shrink-0', allowed && 'text-brand')} />
                                <span>
                                    {t(`onboarding.autonomy.abilities.${ability}`)}
                                    <span className="sr-only">
                                        {' '}
                                        {t(
                                            allowed
                                                ? 'onboarding.autonomy.allowed'
                                                : 'onboarding.autonomy.needsApproval',
                                        )}
                                    </span>
                                </span>
                            </li>
                        );
                    })}
                </ul>
            </div>
            <ul className="mt-7 grid gap-3 text-[0.8125rem] text-muted">
                <li className="flex items-start gap-3">
                    <Bell aria-hidden className="mt-0.5 size-4 shrink-0" />
                    {t('onboarding.autonomy.approvalNote')}
                </li>
                <li className="flex items-start gap-3">
                    <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
                    {t('onboarding.autonomy.lateNote')}
                </li>
            </ul>
        </form>
    );
}
