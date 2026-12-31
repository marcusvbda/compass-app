import { type RefObject, useEffect, useRef, useState } from 'react';
import { MaestroCharacter } from '@/components/maestro/MaestroCharacter';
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

/**
 * The workspace's maestro in its rings. Its code and pictures come after the
 * words of the screen, and it appears whole rather than piece by piece.
 */
export function HomeMaestro({ maestro, accent }: { maestro: MaestroAppearance; accent: string }) {
    const character = useRef<HTMLDivElement>(null);
    const ready = usePicturesReady(character);

    return (
        <>
            <MaestroThreads accent={accent} />
            <div ref={character} className="maestro-stage-character" data-ready={ready || undefined}>
                <MaestroCharacter
                    conducts={false}
                    mood="attentive"
                    eyeColor={maestro.eyeColor}
                    {...drawing(savedDrawingOf(maestro), maestro.shape)}
                />
            </div>
        </>
    );
}
