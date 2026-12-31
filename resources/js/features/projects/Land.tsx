import { type Ref, useRef } from 'react';
import type { LandVariant } from '@/features/projects/paintLand';
import { type LandHandle, useLand } from '@/features/projects/useLand';

interface LandProps {
    variant: LandVariant;
    /** The workspace's color: the drawing is made again when it changes. */
    accent: string;
    ref?: Ref<LandHandle>;
}

/** The ground, the light on the horizon, and the way to it. Only a picture: the words of the page say it all. */
export function Land({ variant, accent, ref }: LandProps) {
    const root = useRef<HTMLDivElement>(null);
    const ground = useRef<HTMLCanvasElement>(null);
    const above = useRef<HTMLCanvasElement>(null);
    useLand({ root, ground, above }, variant, accent, ref);

    return (
        <div ref={root} aria-hidden className="land" data-variant={variant}>
            <canvas ref={ground} />
            <canvas ref={above} />
        </div>
    );
}
