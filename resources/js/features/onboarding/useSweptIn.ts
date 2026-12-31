import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { accentWave } from '@/lib/accent';
import { useMediaQuery } from '@/lib/useMediaQuery';

const loadSweep = () => import('@/components/liquid-glass/glass-sweep');

/**
 * Turns the screen behind a wave of the accent, from the bottom, once `ready`.
 * Returns whether the next screen is the one to show. Where the wave cannot
 * play, the screen just changes.
 */
export function useSweptIn(ready: boolean, accent: string) {
    const still = useMediaQuery('(prefers-reduced-motion: reduce)');
    const [turned, setTurned] = useState(false);

    // Its shaders compile while the person waits, and not during the wave.
    useEffect(() => {
        if (still) {
            return undefined;
        }
        let left = false;
        let stop: (() => void) | undefined;
        loadSweep().then(
            ({ warmSweep }) => {
                stop = left ? undefined : warmSweep();
            },
            // Asked for again when it is time to play.
            () => undefined,
        );

        return () => {
            left = true;
            stop?.();
        };
    }, [still]);

    useEffect(() => {
        if (still || !ready) {
            return undefined;
        }
        let left = false;
        const turn = () => setTurned(true);
        const play = async () => {
            const { sweepPage } = await loadSweep();
            if (left) {
                return;
            }
            const played = sweepPage({
                from: 'bottom',
                at: { x: window.innerWidth / 2, y: window.innerHeight },
                colors: accentWave(accent),
                work: Promise.resolve(),
                // The browser pictures the new screen as soon as this returns.
                change: () => flushSync(turn),
            });
            if (!played) {
                turn();
            }
        };
        play().catch(turn);

        return () => {
            left = true;
        };
    }, [still, ready, accent]);

    return still ? ready : turned;
}
