import { type PointerEvent, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Slider } from '@/components/ui/Slider';
import { type Crop, centerAt, frameOf, maxZoom, movedCrop, travelled } from '@/features/onboarding/cropFrame';
import type { Source } from '@/features/onboarding/customShape';

interface DrawingCropperProps {
    source: Source;
    crop: Crop;
    onChange: (crop: Crop) => void;
}

/** Choosing the square of an image to keep: drag it, or use the sliders. */
export function DrawingCropper({ source, crop, onChange }: DrawingCropperProps) {
    const { t } = useTranslation();
    const drag = useRef<{ x: number; y: number } | null>(null);
    const { width, height } = source.pixels;
    const { left, top, side } = frameOf(source.pixels, crop);
    const move = (change: Partial<Crop>) => onChange(movedCrop(source.pixels, crop, change));
    const across = travelled(crop.x, width, side);
    const down = travelled(crop.y, height, side);
    const release = () => {
        drag.current = null;
    };

    const follow = (event: PointerEvent<HTMLDivElement>) => {
        const from = drag.current;
        const shown = event.currentTarget.clientWidth;

        if (!from || !shown) {
            return;
        }
        const unit = side / shown;
        drag.current = { x: event.clientX, y: event.clientY };
        // The image goes with the pointer, so the square goes the other way over it.
        move({ x: crop.x - (event.clientX - from.x) * unit, y: crop.y - (event.clientY - from.y) * unit });
    };

    return (
        <>
            <div
                className="onboarding-cropper"
                data-testid="cropper"
                onPointerDown={(event) => {
                    event.currentTarget.setPointerCapture?.(event.pointerId);
                    drag.current = { x: event.clientX, y: event.clientY };
                }}
                onPointerMove={follow}
                onPointerUp={release}
                onPointerCancel={release}
            >
                <img
                    src={source.preview}
                    alt=""
                    draggable={false}
                    style={{
                        width: `${(width / side) * 100}%`,
                        left: `${(-left / side) * 100}%`,
                        top: `${(-top / side) * 100}%`,
                    }}
                />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1">
                <div className="col-span-2">
                    <Slider
                        label={t('onboarding.maestro.own.crop.zoom')}
                        min={100}
                        max={maxZoom * 100}
                        step={5}
                        value={Math.round(crop.zoom * 100)}
                        onChange={(percent) => move({ zoom: percent / 100 })}
                    />
                </div>
                <Slider
                    label={t('onboarding.maestro.own.crop.horizontal')}
                    min={0}
                    max={100}
                    disabled={across === null}
                    value={Math.round(across ?? 50)}
                    onChange={(share) => move({ x: centerAt(share, width, side) })}
                />
                <Slider
                    label={t('onboarding.maestro.own.crop.vertical')}
                    min={0}
                    max={100}
                    disabled={down === null}
                    value={Math.round(down ?? 50)}
                    onChange={(share) => move({ y: centerAt(share, height, side) })}
                />
            </div>
        </>
    );
}
