import { useEffect, useRef } from 'react';
import { orbitsSize, paintOrbits } from '@/components/maestro/paintOrbits';
import { accentTokens } from '@/lib/accent';

function Orbits({ color }: { color: string | undefined }) {
    const ref = useRef<HTMLCanvasElement>(null);

    // Draws on the canvas, which React does not manage.
    useEffect(() => {
        const element = ref.current;
        const context = element?.getContext('2d');

        if (element && context) {
            context.clearRect(0, 0, orbitsSize, orbitsSize);
            paintOrbits(context, color ?? getComputedStyle(element).color);
        }
    }, [color]);

    return <canvas ref={ref} className="maestro-stage-orbits" width={orbitsSize} height={orbitsSize} />;
}

/** The light and the rings around the maestro. Place it inside `.maestro-stage`. */
export function MaestroThreads({ accent }: { accent: string }) {
    return (
        <>
            <div aria-hidden className="maestro-stage-glow" />
            <div aria-hidden className="maestro-stage-space">
                <Orbits color={accentTokens(accent)['--art-thread']} />
            </div>
        </>
    );
}
