import { type Ref, type RefObject, useEffect, useImperativeHandle, useRef } from 'react';
import {
    type LandVariant,
    paintLand,
    paintSparks,
    readColors,
    shapeOf,
    sparkStamp,
} from '@/features/projects/paintLand';
import { createSparks } from '@/features/projects/sparks';

export interface LandHandle {
    /** Sends a spark up the way, unless the person asked for less motion. */
    spark: () => void;
}

interface LandElements {
    root: RefObject<HTMLDivElement | null>;
    ground: RefObject<HTMLCanvasElement | null>;
    above: RefObject<HTMLCanvasElement | null>;
}

/**
 * Draws on the two canvases, which React does not manage: the ground once for
 * each size and accent, and the sparks above it, frame by frame.
 */
export function useLand(
    { root, ground, above }: LandElements,
    variant: LandVariant,
    accent: string,
    ref?: Ref<LandHandle>,
) {
    const sparks = useRef<ReturnType<typeof createSparks> | null>(null);

    useImperativeHandle(ref, () => ({
        spark: () => {
            if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
                sparks.current?.add();
            }
        },
    }));

    useEffect(() => {
        const element = root.current;
        const base = ground.current;
        const over = above.current;
        const context = base?.getContext('2d');
        const overContext = over?.getContext('2d');
        if (!element || !base || !over || !context || !overContext) {
            return;
        }

        let drawn: { shape: ReturnType<typeof shapeOf>; stamp: HTMLCanvasElement; scale: number } | null = null;
        const draw = () => {
            const { width, height } = element.getBoundingClientRect();
            if (width === 0 || height === 0) {
                return;
            }
            const scale = Math.min(window.devicePixelRatio || 1, 2);
            for (const canvas of [base, over]) {
                canvas.width = Math.round(width * scale);
                canvas.height = Math.round(height * scale);
            }
            // The page's accent is already on it: see useAccent.
            const colors = readColors(context, element);
            drawn = { shape: shapeOf(width, height), stamp: sparkStamp(colors), scale };
            paintLand(context, drawn.shape, variant, colors, scale);
        };

        // Called once as it starts to observe, and then on each change of size.
        const observer = new ResizeObserver(draw);
        observer.observe(element);
        sparks.current = createSparks((gone) => {
            if (drawn) {
                paintSparks(overContext, drawn.shape, drawn.stamp, gone, drawn.scale);
            }
        });

        return () => {
            observer.disconnect();
            sparks.current?.stop();
            sparks.current = null;
        };
    }, [root, ground, above, variant, accent]);
}
