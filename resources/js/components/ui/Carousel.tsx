import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { useCarousel } from '@/components/ui/useCarousel';

interface CarouselProps {
    /** Names of the arrows, for assistive technology. */
    previousLabel: string;
    nextLabel: string;
    /** One row, wider than its container when it does not fit. */
    children: ReactNode;
}

/** A row that slides sideways inside itself, so that the page never does. */
export function Carousel({ previousLabel, nextLabel, children }: CarouselProps) {
    const { track, more, grabbing, step, handlers } = useCarousel();

    return (
        <div className="carousel" data-before={more.before || undefined} data-after={more.after || undefined}>
            <div ref={track} className="carousel-track" data-grabbing={grabbing || undefined} {...handlers}>
                {children}
            </div>
            <button
                type="button"
                className="carousel-edge"
                data-side="before"
                aria-label={previousLabel}
                disabled={!more.before}
                onClick={() => step(-1)}
            >
                <ChevronLeft aria-hidden />
            </button>
            <button
                type="button"
                className="carousel-edge"
                data-side="after"
                aria-label={nextLabel}
                disabled={!more.after}
                onClick={() => step(1)}
            >
                <ChevronRight aria-hidden />
            </button>
        </div>
    );
}
