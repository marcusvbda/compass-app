import { useTranslation } from 'react-i18next';
import type { EyePlacement } from '@/components/maestro/maestroRig';
import { Slider } from '@/components/ui/Slider';
import { eyeRange, movedEyes } from '@/features/onboarding/eyePlacement';

interface EyeControlsProps {
    eyes: EyePlacement;
    onChange: (eyes: EyePlacement) => void;
}

/** Where the eyes sit on the drawing. */
export function EyeControls({ eyes, onChange }: EyeControlsProps) {
    const { t } = useTranslation();
    const move = (change: Partial<EyePlacement>) => onChange(movedEyes(eyes, change));

    return (
        <div className="grid grid-cols-2 gap-x-6 gap-y-1">
            <Slider
                label={t('onboarding.maestro.eyes.horizontal')}
                min={eyeRange.x[0]}
                max={eyeRange.x[1]}
                step={5}
                value={eyes.x}
                onChange={(x) => move({ x })}
            />
            <Slider
                label={t('onboarding.maestro.eyes.vertical')}
                min={eyeRange.y[0]}
                max={eyeRange.y[1]}
                step={5}
                value={eyes.y}
                onChange={(y) => move({ y })}
            />
            <Slider
                label={t('onboarding.maestro.eyes.size')}
                min={eyeRange.scale[0] * 100}
                max={eyeRange.scale[1] * 100}
                step={5}
                value={Math.round(eyes.scale * 100)}
                onChange={(percent) => move({ scale: percent / 100 })}
            />
            <Slider
                label={t('onboarding.maestro.eyes.spacing')}
                min={eyeRange.spread[0]}
                max={eyeRange.spread[1]}
                step={5}
                value={eyes.spread}
                onChange={(spread) => move({ spread })}
            />
        </div>
    );
}
