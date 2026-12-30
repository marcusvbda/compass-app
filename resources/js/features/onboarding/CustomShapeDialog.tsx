import { Download } from 'lucide-react';
import { type PointerEvent, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MaestroCharacter } from '@/components/maestro/MaestroCharacter';
import { canvas, type EyePlacement, ownShape } from '@/components/maestro/maestroRig';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { FileDrop } from '@/components/ui/FileDrop';
import { Slider } from '@/components/ui/Slider';
import { type CustomShapeError, customShapeUrl, readCustomShape } from '@/features/onboarding/customShape';
import type { OwnShape } from '@/features/onboarding/schemas';

/** How far the eyes may go from the middle, in the artwork's pixels. */
export const eyeRange = { x: [-260, 260], y: [-240, 360], scale: [0.4, 1.6], spread: [-90, 180] } as const;

const clamp = (value: number, [min, max]: readonly [number, number]) => Math.min(max, Math.max(min, value));

/** The template that shows the rules, and that any tool can start from. */
export const templateUrl = '/maestro-template-star.svg';

interface CustomShapeDialogProps {
    initial: OwnShape | null;
    color: string;
    eyeColor: string;
    onClose: () => void;
    onUse: (own: OwnShape) => void;
}

/** Choosing an own drawing and putting the system's eyes on it. Mounted while open. */
export function CustomShapeDialog({ initial, color, eyeColor, onClose, onUse }: CustomShapeDialogProps) {
    const { t } = useTranslation();
    const errorId = useId();
    const [draft, setDraft] = useState(initial);
    const [error, setError] = useState<CustomShapeError | null>(null);
    const drag = useRef<{ x: number; y: number } | null>(null);

    const choose = async (file: File) => {
        const result = await readCustomShape(file);

        if ('error' in result) {
            setError(result.error);

            return;
        }
        setError(null);
        setDraft((current) => ({ markup: result.markup, eyes: current?.eyes ?? ownShape.eyes }));
    };

    const place = (change: (eyes: EyePlacement) => Partial<EyePlacement>) => {
        setDraft((current) => {
            if (!current) {
                return current;
            }
            const next = { ...current.eyes, ...change(current.eyes) };

            return {
                ...current,
                eyes: {
                    x: clamp(next.x, eyeRange.x),
                    y: clamp(next.y, eyeRange.y),
                    scale: clamp(next.scale, eyeRange.scale),
                    spread: clamp(next.spread, eyeRange.spread),
                },
            };
        });
    };

    const move = (event: PointerEvent<HTMLDivElement>) => {
        const from = drag.current;
        const width = event.currentTarget.getBoundingClientRect().width;

        if (!from || !width) {
            return;
        }
        const unit = canvas.width / width;
        const x = (event.clientX - from.x) * unit;
        const y = (event.clientY - from.y) * unit;
        drag.current = { x: event.clientX, y: event.clientY };
        place((eyes) => ({ x: eyes.x + x, y: eyes.y + y }));
    };

    const release = () => {
        drag.current = null;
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
                    <Button disabled={!draft} onClick={() => draft && onUse(draft)}>
                        {t('onboarding.maestro.own.use')}
                    </Button>
                </>
            }
        >
            <FileDrop
                accept=".svg,image/svg+xml"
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
            <p className="mt-3 text-sm text-muted">
                <a
                    href={templateUrl}
                    download={t('onboarding.maestro.own.templateFile')}
                    className="inline-flex min-h-11 items-center gap-1.5 text-brand underline-offset-4 hover:underline"
                >
                    <Download aria-hidden className="size-4" />
                    {t('onboarding.maestro.own.template')}
                </a>
                <br />
                {t('onboarding.maestro.own.suggestion')}
            </p>
            {draft && (
                <div className="mt-4">
                    {/* Dragging is a shortcut: the sliders do the same with a keyboard. */}
                    <div
                        data-testid="eye-stage"
                        className="onboarding-eye-stage"
                        onPointerDown={(event) => {
                            event.currentTarget.setPointerCapture?.(event.pointerId);
                            drag.current = { x: event.clientX, y: event.clientY };
                        }}
                        onPointerMove={move}
                        onPointerUp={release}
                        onPointerCancel={release}
                    >
                        <MaestroCharacter
                            baton={false}
                            mood="relaxed"
                            color={color}
                            eyeColor={eyeColor}
                            own={{ source: customShapeUrl(draft.markup, color), eyes: draft.eyes }}
                        />
                    </div>
                    <p className="mt-3 text-xs text-muted">{t('onboarding.maestro.own.eyesHint')}</p>
                    <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1">
                        <Slider
                            label={t('onboarding.maestro.own.horizontal')}
                            min={eyeRange.x[0]}
                            max={eyeRange.x[1]}
                            step={5}
                            value={draft.eyes.x}
                            onChange={(x) => place(() => ({ x }))}
                        />
                        <Slider
                            label={t('onboarding.maestro.own.vertical')}
                            min={eyeRange.y[0]}
                            max={eyeRange.y[1]}
                            step={5}
                            value={draft.eyes.y}
                            onChange={(y) => place(() => ({ y }))}
                        />
                        <Slider
                            label={t('onboarding.maestro.own.size')}
                            min={eyeRange.scale[0] * 100}
                            max={eyeRange.scale[1] * 100}
                            step={5}
                            value={Math.round(draft.eyes.scale * 100)}
                            onChange={(percent) => place(() => ({ scale: percent / 100 }))}
                        />
                        <Slider
                            label={t('onboarding.maestro.own.spacing')}
                            min={eyeRange.spread[0]}
                            max={eyeRange.spread[1]}
                            step={5}
                            value={draft.eyes.spread}
                            onChange={(spread) => place(() => ({ spread }))}
                        />
                    </div>
                </div>
            )}
        </Dialog>
    );
}
