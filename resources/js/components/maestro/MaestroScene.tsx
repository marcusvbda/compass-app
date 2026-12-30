import { useEffect, useRef } from 'react';
import { MaestroCharacter } from '@/components/maestro/MaestroCharacter';
import type { Mood } from '@/components/maestro/maestroMotion';
import { paintThreads, threadsSize } from '@/components/maestro/paintThreads';
import { useMediaQuery } from '@/lib/useMediaQuery';

function Threads() {
    const ref = useRef<HTMLCanvasElement>(null);

    // Draws on the canvas, which React does not manage.
    useEffect(() => {
        const element = ref.current;
        const context = element?.getContext('2d');

        if (element && context) {
            context.clearRect(0, 0, threadsSize, threadsSize);
            paintThreads(context, getComputedStyle(element).color);
        }
    }, []);

    return <canvas ref={ref} className="maestro-threads" width={threadsSize} height={threadsSize} />;
}

/** The character with its light, rings, and floor. */
export function MaestroScene({ mood }: { mood?: Mood }) {
    // Phones hide the scene, so they do not download it either.
    const visible = useMediaQuery('(min-width: 768px)');

    if (!visible) {
        return null;
    }

    return (
        <div className="maestro-scene" aria-hidden>
            <div className="maestro-halo" />
            <Threads />
            <svg className="maestro-rings" viewBox="168 428 600 600" fill="none">
                <circle cx="468" cy="728" r="165" strokeOpacity=".55" />
                <circle cx="468" cy="728" r="213" strokeOpacity=".26" />
                <g className="maestro-sparks">
                    <path
                        className="maestro-spark-bright"
                        d="M531 625.500q1.800 8.700 10.500 10.500-8.700 1.800-10.500 10.500-1.800-8.700-10.500-10.500 8.700-1.800 10.500-10.500z"
                    />
                    <circle className="maestro-spark-mid" cx="485.500" cy="627" r="2.600" />
                    <path
                        className="maestro-spark-deep"
                        d="M572 695.500q.6 2.900 3.500 3.500-2.900.6-3.500 3.500-.6-2.900-3.500-3.500 2.900-.6 3.500-3.500z"
                    />
                </g>
            </svg>
            <div className="maestro-floor" />
            <MaestroCharacter mood={mood} />
        </div>
    );
}
