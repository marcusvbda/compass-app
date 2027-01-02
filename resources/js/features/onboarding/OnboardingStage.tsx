import * as m from 'motion/react-m';
import { useTranslation } from 'react-i18next';
import { MaestroCharacter } from '@/components/maestro/MaestroCharacter';
import type { Mood } from '@/components/maestro/maestroMotion';
import { MaestroThreads } from '@/components/maestro/MaestroThreads';
import { drawing } from '@/features/maestro/eyePlacement';
import type { MaestroValues } from '@/features/onboarding/schemas';
import { useEyeDrag } from '@/features/onboarding/useEyeDrag';
import { useSpokenLine } from '@/features/onboarding/useSpokenLine';

/** What the panel is about, which decides how the maestro listens. */
type StageStep = 'workspace' | 'maestro' | 'autonomy' | 'you' | 'team' | 'account' | 'usage';

const moods = {
    workspace: 'attentive',
    maestro: 'relaxed',
    autonomy: 'relaxed',
    you: 'attentive',
    team: 'cheerful',
    account: 'attentive',
    usage: 'relaxed',
} as const;

interface OnboardingStageProps {
    step: StageStep;
    /** In place of the step's own. */
    mood?: Mood;
    accent: string;
    maestro: MaestroValues;
    /** The eyes were dragged on the preview. */
    onEyes: (eyes: MaestroValues['eyes']) => void;
    name: string;
    line: string;
}

/** The preview: the maestro as configured, and an example of how it speaks. */
export function OnboardingStage({
    step,
    mood = moods[step],
    accent,
    maestro,
    onEyes,
    name,
    line,
}: OnboardingStageProps) {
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
        <div className="maestro-stage" data-step={step}>
            <MaestroThreads accent={accent} />
            {/* A new shape arrives with a small bounce. */}
            <m.div
                key={maestro.shape}
                aria-hidden
                className="maestro-stage-character"
                data-adjustable={adjustable ? true : undefined}
                {...drag}
                initial={{ scale: 0.88 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 320, damping: 14 }}
            >
                <MaestroCharacter
                    conducts={false}
                    mood={mood}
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
