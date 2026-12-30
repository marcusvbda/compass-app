import { type PointerEvent, useRef } from 'react';
import { canvas, type EyePlacement } from '@/components/maestro/maestroRig';
import { movedEyes } from '@/features/onboarding/eyePlacement';

/**
 * Drags the eyes over a character: a shortcut for what the sliders do with a keyboard.
 * Spread the result on the element around the character. Nothing moves while `eyes` is null.
 *
 * A finger drags only with `touch`, where the element does not also have to scroll the page.
 */
export function useEyeDrag(
    eyes: EyePlacement | null,
    onChange: (eyes: EyePlacement) => void,
    { touch = false }: { touch?: boolean } = {},
) {
    const drag = useRef<{ x: number; y: number } | null>(null);

    const release = () => {
        drag.current = null;
    };

    return {
        onPointerDown: (event: PointerEvent<HTMLElement>) => {
            if (eyes && (touch || event.pointerType !== 'touch')) {
                event.currentTarget.setPointerCapture?.(event.pointerId);
                drag.current = { x: event.clientX, y: event.clientY };
            }
        },
        onPointerMove: (event: PointerEvent<HTMLElement>) => {
            const from = drag.current;
            // The character's own width, without any scaling it may be in.
            const width = event.currentTarget.querySelector<HTMLElement>('.maestro')?.offsetWidth;

            if (!eyes || !from || !width) {
                return;
            }
            const unit = canvas.width / width;
            drag.current = { x: event.clientX, y: event.clientY };
            onChange(
                movedEyes(eyes, {
                    x: eyes.x + (event.clientX - from.x) * unit,
                    y: eyes.y + (event.clientY - from.y) * unit,
                }),
            );
        },
        onPointerUp: release,
        onPointerCancel: release,
    };
}
