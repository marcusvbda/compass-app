/** How long a spark takes to reach the light, in milliseconds. */
export const sparkTime = 1100;
/** Keys pressed closer together than this share a spark. */
const apart = 110;

/**
 * The sparks on their way, one for what was typed. Frames are asked for only
 * while there is one: it answers a person, and is never a loop.
 */
export function createSparks(paint: (gone: number[]) => void) {
    let born: number[] = [];
    let frame = 0;

    const draw = () => {
        const now = performance.now();
        born = born.filter((start) => now - start < sparkTime);
        paint(born.map((start) => (now - start) / sparkTime));
        frame = born.length > 0 ? requestAnimationFrame(draw) : 0;
    };

    return {
        add() {
            const now = performance.now();
            if (now - (born.at(-1) ?? -apart) < apart) {
                return;
            }
            born.push(now);
            frame ||= requestAnimationFrame(draw);
        },
        stop() {
            cancelAnimationFrame(frame);
            frame = 0;
            born = [];
        },
    };
}
