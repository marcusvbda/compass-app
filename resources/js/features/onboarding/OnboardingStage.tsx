import * as m from 'motion/react-m';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { MaestroCharacter } from '@/components/maestro/MaestroCharacter';
import { orbitsSize, paintOrbits } from '@/components/maestro/paintOrbits';
import { drawing } from '@/features/onboarding/eyePlacement';
import type { MaestroValues } from '@/features/onboarding/schemas';
import { useEyeDrag } from '@/features/onboarding/useEyeDrag';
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

/** What the panel is about, which decides how the maestro listens. */
export type StageStep = 'workspace' | 'maestro' | 'autonomy' | 'team' | 'account';

const moods = {
    workspace: 'attentive',
    maestro: 'relaxed',
    autonomy: 'relaxed',
    team: 'cheerful',
    account: 'attentive',
} as const;

function Glow() {
    return <div aria-hidden className="onboarding-glow" />;
}

/** The threads around the maestro. Place it inside `.onboarding-stage`. */
export function Threads({ accent }: { accent: string }) {
    return (
        <>
            <Glow />
            <div aria-hidden className="onboarding-space">
                <Orbits color={accentTokens(accent)['--art-thread']} />
            </div>
        </>
    );
}

interface OnboardingStageProps {
    step: StageStep;
    accent: string;
    maestro: MaestroValues;
    /** The eyes were dragged on the preview. */
    onEyes: (eyes: MaestroValues['eyes']) => void;
    name: string;
    line: string;
}

/** The preview: the maestro as configured, and an example of how it speaks. */
export function OnboardingStage({ step, accent, maestro, onEyes, name, line }: OnboardingStageProps) {
    const { t } = useTranslation();
    const spoken = useSpokenLine(line);
    // Only on the maestro's own step, and never the default ball's.
    const adjustable = step === 'maestro' && maestro.shape !== 'ball' ? maestro.shape : null;

    // A finger here scrolls the page.
    const drag = useEyeDrag(adjustable && maestro.eyes[adjustable], (eyes) => {
        if (adjustable) {
            onEyes({ ...maestro.eyes, [adjustable]: eyes });
        }
    });

    return (
        <div className="onboarding-stage" data-step={step}>
            <Threads accent={accent} />
            {/* A new shape arrives with a small bounce. */}
            <m.div
                key={maestro.shape}
                aria-hidden
                className="onboarding-character"
                data-adjustable={adjustable ? true : undefined}
                {...drag}
                initial={{ scale: 0.88 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 320, damping: 14 }}
            >
                <MaestroCharacter
                    conducts={false}
                    mood={moods[step]}
                    eyeColor={maestro.eyeColor}
                    {...drawing(maestro, maestro.shape)}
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
