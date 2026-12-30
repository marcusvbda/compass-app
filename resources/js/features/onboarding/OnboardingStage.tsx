import * as m from 'motion/react-m';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { MaestroCharacter } from '@/components/maestro/MaestroCharacter';
import { orbitsSize, paintOrbits } from '@/components/maestro/paintOrbits';
import { customShapeUrl } from '@/features/onboarding/customShape';
import type { MaestroValues } from '@/features/onboarding/schemas';
import { useSpokenLine } from '@/features/onboarding/useSpokenLine';
import { accentTokens } from '@/lib/accent';

function Orbits({ color }: { color: string | undefined }) {
    const ref = useRef<HTMLCanvasElement>(null);

    // Draws on the canvas, which React does not manage.
    useEffect(() => {
        const element = ref.current;
        const context = element?.getContext('2d');

        if (element && context) {
            context.clearRect(0, 0, orbitsSize, orbitsSize);
            paintOrbits(context, color ?? getComputedStyle(element).color);
        }
    }, [color]);

    return <canvas ref={ref} className="onboarding-orbits" width={orbitsSize} height={orbitsSize} />;
}

interface OnboardingStageProps {
    step: 'workspace' | 'maestro';
    accent: string;
    maestro: MaestroValues;
    name: string;
    line: string;
}

/** The preview: the maestro as configured, and an example of how it speaks. */
export function OnboardingStage({ step, accent, maestro, name, line }: OnboardingStageProps) {
    const { t } = useTranslation();
    const spoken = useSpokenLine(line);
    const own = maestro.shape === 'own' && maestro.own;

    return (
        <div className="onboarding-stage" data-step={step}>
            <div aria-hidden className="onboarding-glow" />
            <div aria-hidden className="onboarding-space">
                <Orbits color={accentTokens(accent)['--art-thread']} />
            </div>
            {/* A new shape arrives with a small bounce. */}
            <m.div
                key={maestro.shape}
                aria-hidden
                className="onboarding-character"
                initial={{ scale: 0.88 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 320, damping: 14 }}
            >
                <MaestroCharacter
                    baton={false}
                    mood={step === 'workspace' ? 'attentive' : 'relaxed'}
                    shape={maestro.shape === 'own' ? 'ball' : maestro.shape}
                    color={maestro.color}
                    eyeColor={maestro.eyeColor}
                    own={own ? { source: customShapeUrl(own.markup, maestro.color), eyes: own.eyes } : undefined}
                />
            </m.div>
            <div className="onboarding-bubble">
                <p className="flex items-baseline justify-between gap-3 text-xs text-subtle">
                    <b className="truncate text-[0.8125rem] font-semibold text-brand">{name}</b>
                    <span className="max-[389px]:hidden">{t('onboarding.preview.label')}</span>
                </p>
                <div className="mt-1.5 grid text-sm leading-normal">
                    <p aria-live="polite" className={spoken.typing ? 'invisible' : undefined}>
                        {spoken.text}
                    </p>
                    {spoken.typing && (
                        <span aria-hidden className="onboarding-dots">
                            <i />
                            <i />
                            <i />
                        </span>
                    )}
                </div>
            </div>
        </div>
    );
}
