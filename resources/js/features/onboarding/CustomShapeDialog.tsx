import { Download } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MaestroCharacter } from '@/components/maestro/MaestroCharacter';
import type { EyePlacement } from '@/components/maestro/maestroRig';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { FileDrop } from '@/components/ui/FileDrop';
import { type CustomShapeError, readCustomShape } from '@/features/onboarding/customShape';
import { EyeControls } from '@/features/onboarding/EyeControls';
import { startingEyes } from '@/features/onboarding/eyePlacement';
import type { OwnShape } from '@/features/onboarding/schemas';
import { useEyeDrag } from '@/features/onboarding/useEyeDrag';

/** An example that the upload accepts, to see what to send. */
const templateUrl = '/maestro-template-cat.png';

interface CustomShapeDialogProps {
    initial: OwnShape | null;
    /** Where the eyes are on the drawing already in use. */
    eyes: EyePlacement;
    eyeColor: string;
    onClose: () => void;
    onUse: (own: OwnShape, eyes: EyePlacement) => void;
}

/** Choosing an own drawing and putting the system's eyes on it. Mounted while open. */
export function CustomShapeDialog({ initial, eyes, eyeColor, onClose, onUse }: CustomShapeDialogProps) {
    const { t } = useTranslation();
    const errorId = useId();
    const [draft, setDraft] = useState(initial);
    const [placement, setPlacement] = useState(eyes);
    const drag = useEyeDrag(draft ? placement : null, setPlacement, { touch: true });
    const [error, setError] = useState<CustomShapeError | null>(null);

    const choose = async (file: File) => {
        const result = await readCustomShape(file);

        if ('error' in result) {
            setError(result.error);

            return;
        }
        const { image, skin, width, height } = result;
        setError(null);
        setDraft({ image, skin });
        setPlacement(image === initial?.image ? eyes : startingEyes(width, height));
    };

    return (
        <Dialog
            open
            onClose={onClose}
            title={t('onboarding.maestro.own.title')}
            description={t('onboarding.maestro.own.rules')}
            closeLabel={t('onboarding.maestro.own.close')}
            footer={
                <>
                    <Button variant="secondary" onClick={onClose}>
                        {t('onboarding.maestro.own.cancel')}
                    </Button>
                    <Button disabled={!draft} onClick={() => draft && onUse(draft, placement)}>
                        {t('onboarding.maestro.own.use')}
                    </Button>
                </>
            }
        >
            <FileDrop
                accept=".png,image/png"
                label={t(draft ? 'onboarding.maestro.own.replace' : 'onboarding.maestro.own.choose')}
                title={t('onboarding.maestro.own.drop')}
                hint={t('onboarding.maestro.own.limit')}
                invalid={error !== null}
                aria-describedby={error ? errorId : undefined}
                onFile={(file) => void choose(file)}
            />
            {error && (
                <p id={errorId} role="alert" className="mt-2 text-[0.8125rem] leading-snug text-danger">
                    {t(`validation.customShape.${error}`)}
                </p>
            )}
            <a
                href={templateUrl}
                download={t('onboarding.maestro.own.templateFile')}
                className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm text-brand underline-offset-4 hover:underline"
            >
                <Download aria-hidden className="size-4" />
                {t('onboarding.maestro.own.template')}
            </a>
            {draft && (
                <div className="mt-4">
                    <div data-testid="own-preview" className="onboarding-own-preview" {...drag}>
                        <MaestroCharacter
                            conducts={false}
                            mood="relaxed"
                            eyeColor={eyeColor}
                            own={{ source: draft.image, skin: draft.skin, eyes: placement }}
                        />
                    </div>
                    <p className="mt-3 mb-2 text-xs text-muted">{t('onboarding.maestro.eyes.hint')}</p>
                    <EyeControls eyes={placement} onChange={setPlacement} />
                </div>
            )}
        </Dialog>
    );
}
