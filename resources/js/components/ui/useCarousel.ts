import { type PointerEvent, type RefObject, useEffect, useRef, useState } from 'react';

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Moves the row, which stops by itself at its first and last item. */
function slide(row: Element, left: number) {
    row.scrollTo?.({ left, behavior: reducedMotion() ? 'auto' : 'smooth' });
}

/** Brings the whole of an item of a row into sight, with a little room beside it. */
export function revealInRow(item: Element | null | undefined) {
    const row = item?.closest('.carousel-track');
    if (!item || !row) {
        return;
    }
    const inner = item.getBoundingClientRect();
    const outer = row.getBoundingClientRect();
    const room = Math.min(56, (outer.width - inner.width) / 2);
    if (inner.left < outer.left + room) {
        slide(row, row.scrollLeft + inner.left - outer.left - room);
    } else if (inner.right > outer.right - room) {
        slide(row, row.scrollLeft + inner.right - outer.right + room);
    }
}

/** Whether there is more of the row to either side. */
function useMore(track: RefObject<HTMLDivElement | null>) {
    const [more, setMore] = useState({ before: false, after: false });

    useEffect(() => {
        const row = track.current;
        if (!row) {
            return undefined;
        }
        const measure = () => {
            const before = row.scrollLeft > 2;
            const after = row.scrollLeft < row.scrollWidth - row.clientWidth - 2;
            setMore((now) => (now.before === before && now.after === after ? now : { before, after }));
        };
        const watching = new ResizeObserver(measure);
        watching.observe(row);
        if (row.firstElementChild) {
            watching.observe(row.firstElementChild);
        }
        row.addEventListener('scroll', measure, { passive: true });

        return () => {
            watching.disconnect();
            row.removeEventListener('scroll', measure);
        };
    }, [track]);

    return more;
}

/** How far a mouse moves before it is dragging, and not clicking. */
const slack = 6;

/** A row that the arrows and the mouse move. A finger is left to the browser. */
export function useCarousel() {
    const track = useRef<HTMLDivElement>(null);
    const drag = useRef<{ id: number; from: number; left: number; x: number; time: number; speed: number } | null>(
        null,
    );
    const dragged = useRef(false);
    const [grabbing, setGrabbing] = useState(false);
    const more = useMore(track);

    const step = (direction: 1 | -1) => {
        const row = track.current;
        if (row) {
            slide(row, row.scrollLeft + direction * Math.max(218, row.clientWidth * 0.7));
        }
    };

    const release = (event: PointerEvent<HTMLDivElement>) => {
        const held = drag.current;
        drag.current = null;
        if (!held || !dragged.current) {
            return;
        }
        setGrabbing(false);
        // A little inertia, when it was let go still moving.
        if (event.timeStamp - held.time < 80) {
            slide(event.currentTarget, event.currentTarget.scrollLeft - held.speed * 220);
        }
        // The click that ends a drag arrives first, and is swallowed.
        setTimeout(() => {
            dragged.current = false;
        });
    };

    const handlers = {
        onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
            if (event.pointerType !== 'mouse' || event.button !== 0 || !(more.before || more.after)) {
                return;
            }
            dragged.current = false;
            drag.current = {
                id: event.pointerId,
                from: event.clientX,
                left: event.currentTarget.scrollLeft,
                x: event.clientX,
                time: event.timeStamp,
                speed: 0,
            };
        },
        onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
            const held = drag.current;
            if (!held) {
                return;
            }
            if (!dragged.current) {
                if (Math.abs(event.clientX - held.from) < slack) {
                    return;
                }
                dragged.current = true;
                event.currentTarget.setPointerCapture?.(held.id);
                setGrabbing(true);
            }
            event.currentTarget.scrollLeft = held.left - (event.clientX - held.from);
            const elapsed = Math.max(1, event.timeStamp - held.time);
            held.speed = held.speed * 0.6 + ((event.clientX - held.x) / elapsed) * 0.4;
            held.x = event.clientX;
            held.time = event.timeStamp;
        },
        onPointerUp: release,
        onPointerCancel: release,
        onClickCapture: (event: { preventDefault: () => void; stopPropagation: () => void }) => {
            if (dragged.current) {
                event.preventDefault();
                event.stopPropagation();
            }
        },
    };

    return { track, more, grabbing, step, handlers };
}
