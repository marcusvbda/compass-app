import { useEffect, useRef } from 'react';

/**
 * Gives the question the focus that the previous answer's button took with it. `follows` says that
 * the first one came after something else on the same page.
 */
export function useFocusOnArrival(turn: string | number, asking: boolean, follows = false) {
    const question = useRef<HTMLHeadingElement>(null);
    const arrived = useRef<string | number | null>(follows ? null : turn);

    useEffect(() => {
        if (asking && arrived.current !== turn) {
            arrived.current = turn;
            if (!document.activeElement || document.activeElement === document.body) {
                question.current?.focus({ preventScroll: true });
            }
        }
    }, [asking, turn]);

    return question;
}
