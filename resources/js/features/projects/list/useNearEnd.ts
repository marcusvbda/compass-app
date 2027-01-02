import { type RefObject, useEffect, useEffectEvent } from 'react';

/** Calls `onNear` when the element is about to be scrolled into view, while `active`. */
export function useNearEnd(ref: RefObject<HTMLElement | null>, active: boolean, onNear: VoidFunction) {
    const near = useEffectEvent(onNear);

    useEffect(() => {
        const element = ref.current;
        if (!element || !active) {
            return undefined;
        }
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries.some((entry) => entry.isIntersecting)) {
                    near();
                }
            },
            { rootMargin: '0px 0px 600px' },
        );
        observer.observe(element);

        return () => observer.disconnect();
    }, [ref, active]);
}
