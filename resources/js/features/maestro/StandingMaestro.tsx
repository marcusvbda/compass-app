import { type RefObject, useEffect, useRef, useState } from 'react';
import { MaestroCharacter } from '@/components/maestro/MaestroCharacter';
import type { Mood } from '@/components/maestro/maestroMotion';
import { MaestroThreads } from '@/components/maestro/MaestroThreads';
import { drawing } from '@/features/maestro/eyePlacement';
import { type MaestroAppearance, savedDrawingOf } from '@/features/maestro/savedMaestro';

/** Whether every picture inside the element is ready to be painted. */
function usePicturesReady(root: RefObject<HTMLElement | null>) {
    const [ready, setReady] = useState(false);

    useEffect(() => {
        let left = false;
        const pictures = [...(root.current?.querySelectorAll('img') ?? [])];
        // One that fails is shown as the browser shows it, rather than keeping the rest hidden.
        void Promise.allSettled(pictures.map((picture) => picture.decode())).then(() => {
            if (!left) {
                setReady(true);
            }
        });

        return () => {
            left = true;
        };
    }, [root]);

    return ready;
}

interface StandingMaestroProps {
    maestro: MaestroAppearance;
    accent: string;
    mood?: Mood;
}

/**
 * The workspace's maestro in its rings. Its code and pictures come after the
 * words of the screen, and it appears whole rather than piece by piece. It goes
 * inside a `maestro-stage`, which keeps its place meanwhile.
 */
export function StandingMaestro({ maestro, accent, mood = 'attentive' }: StandingMaestroProps) {
    const character = useRef<HTMLDivElement>(null);
    const ready = usePicturesReady(character);

    return (
        <>
            <MaestroThreads accent={accent} />
            <div ref={character} className="maestro-stage-character" data-arrives data-ready={ready || undefined}>
                <MaestroCharacter
                    conducts={false}
                    mood={mood}
                    eyeColor={maestro.eyeColor}
                    {...drawing(savedDrawingOf(maestro), maestro.shape)}
                />
            </div>
        </>
    );
}
