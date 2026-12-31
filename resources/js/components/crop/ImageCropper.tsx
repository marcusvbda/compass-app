import { type PointerEvent, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Slider } from '@/components/ui/Slider';
import { type Crop, centerAt, frameOf, maxZoom, movedCrop, type Size, travelled } from '@/components/crop/cropFrame';

interface ImageCropperProps {
    /** The image's dimensions, and an address to show it by. */
    source: { pixels: Size; preview: string };
    crop: Crop;
    onChange: (crop: Crop) => void;
    /** For a round result: the square stays on the image, and the frame shows the circle kept. */
    circle?: boolean;
    /** What shows where the image is transparent. */
    background?: string;
}

/** Choosing the square of an image to keep: drag it, or use the sliders. */
export function ImageCropper({ source, crop, onChange, circle = false, background }: ImageCropperProps) {
    const { t } = useTranslation();
    const drag = useRef<{ x: number; y: number } | null>(null);
    const { width, height } = source.pixels;
    const fit = circle ? 'cover' : 'contain';
    const { left, top, side } = frameOf(source.pixels, crop, fit);
    const move = (change: Partial<Crop>) => onChange(movedCrop(source.pixels, crop, change, fit));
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
                className="ui-cropper"
                data-testid="cropper"
                data-circle={circle || undefined}
                style={{ backgroundColor: background }}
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
                        label={t('crop.zoom')}
                        min={100}
                        max={maxZoom * 100}
                        step={5}
                        value={Math.round(crop.zoom * 100)}
                        onChange={(percent) => move({ zoom: percent / 100 })}
                    />
                </div>
                <Slider
                    label={t('crop.horizontal')}
                    min={0}
                    max={100}
                    disabled={across === null}
                    value={Math.round(across ?? 50)}
                    onChange={(share) => move({ x: centerAt(share, width, side) })}
                />
                <Slider
                    label={t('crop.vertical')}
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
