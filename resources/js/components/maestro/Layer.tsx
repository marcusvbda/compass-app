import { type CSSProperties, useEffect, useRef } from 'react';
import { paintTinted, type Surface } from '@/components/maestro/tint';

const loaded = new Map<string, Promise<HTMLImageElement>>();

function load(source: string) {
    let image = loaded.get(source);
    if (!image) {
        image = new Promise((resolve, reject) => {
            const element = new Image();
            element.onload = () => resolve(element);
            element.onerror = reject;
            // The Vite dev server is another origin. Without this the canvas is tainted, and its
            // pixels cannot be read back to repaint them.
            element.crossOrigin = 'anonymous';
            element.src = source;
        });
        loaded.set(source, image);
    }

    return image;
}

export interface LayerProps {
    source: string;
    style: CSSProperties;
    /** Another color than the artwork's orange. */
    color?: string;
    /** How many pixels the canvas of a repainted layer has. */
    width: number;
    height: number;
    surface?: Surface;
    part?: string;
}

/** One piece of the artwork: the image as drawn, or repainted on a canvas. */
export function Layer({ source, style, color, width, height, surface = 'piece', part }: LayerProps) {
    const canvas = useRef<HTMLCanvasElement>(null);

    // Draws on the canvas, which React does not manage.
    useEffect(() => {
        const element = canvas.current;

        if (!element || !color) {
            return;
        }

        let frame = 0;
        let stale = false;
        void load(source).then((image) => {
            if (!stale) {
                // One repaint per frame while a color is being dragged.
                frame = requestAnimationFrame(() => paintTinted(element, image, color, surface));
            }
        });

        return () => {
            stale = true;
            cancelAnimationFrame(frame);
        };
    }, [source, color, width, height, surface]);

    if (!color) {
        return <img src={source} alt="" draggable={false} data-part={part} style={style} />;
    }

    return <canvas ref={canvas} width={width} height={height} data-part={part} data-color={color} style={style} />;
}
