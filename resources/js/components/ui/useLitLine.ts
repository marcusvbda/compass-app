import { type RefObject, useLayoutEffect } from 'react';

/**
 * Keeps the list's lit line on the item marked as current, or that `selector` finds: its place and size go
 * to `--lit-at` and `--lit-size`, and the style sheet slides the line there.
 */
export function useLitLine(
    list: RefObject<HTMLElement | null>,
    axis: 'x' | 'y',
    current: string | undefined,
    selector = '[aria-current="page"]',
) {
    useLayoutEffect(() => {
        const element = list.current;
        if (!element) {
            return undefined;
        }
        const place = () => {
            const item = element.querySelector<HTMLElement>(selector);
            if (!item) {
                element.style.setProperty('--lit-size', '0px');

                return;
            }
            const outer = element.getBoundingClientRect();
            const inner = item.getBoundingClientRect();
            const [at, size] =
                axis === 'x' ? [inner.left - outer.left, inner.width] : [inner.top - outer.top, inner.height];
            element.style.setProperty('--lit-at', `${at}px`);
            element.style.setProperty('--lit-size', `${size}px`);
            // A strip that scrolls brings the current place into sight, without moving the page.
            if (element.scrollWidth > element.clientWidth) {
                element.scrollLeft = item.offsetLeft - (element.clientWidth - item.offsetWidth) / 2;
            }
        };
        place();
        const watching = new ResizeObserver(place);
        watching.observe(element);

        return () => watching.disconnect();
    }, [list, axis, current, selector]);
}
