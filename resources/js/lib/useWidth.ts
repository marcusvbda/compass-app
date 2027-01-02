import { type RefObject, useEffect, useState } from 'react';

/** The width of an element in pixels, kept up to date. `assumed` is what it has before it is measured. */
export function useWidth(ref: RefObject<HTMLElement | null>, assumed: number) {
    const [width, setWidth] = useState(assumed);

    useEffect(() => {
        const element = ref.current;
        if (!element) {
            return undefined;
        }
        const observer = new ResizeObserver(([entry]) => {
            if (entry && entry.contentRect.width > 0) {
                setWidth(entry.contentRect.width);
            }
        });
        observer.observe(element);

        return () => observer.disconnect();
    }, [ref]);

    return width;
}
