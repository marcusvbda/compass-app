import * as m from 'motion/react-m';
import type { ReactNode } from 'react';

/** How far a step comes from, in pixels. */
const distance = 36;

interface StepArrivalProps {
    step: string;
    /** 1 when moving on, -1 when going back, and 0 for the first screen, which does not move. */
    direction: number;
    /** Seconds, so that the parts of a step arrive one after the other. */
    delay?: number;
    children: ReactNode;
}

/**
 * Content that changes with the step: the new one slides in from the side the
 * person is heading to. The old one leaves at once, so that nothing is on the
 * page twice and the focus and the buttons already belong to the new step.
 */
export function StepArrival({ step, direction, delay = 0, children }: StepArrivalProps) {
    return (
        <m.div
            key={step}
            initial={direction === 0 ? false : { opacity: 0, x: direction * distance }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.45, delay, ease: [0.22, 1, 0.36, 1] }}
        >
            {children}
        </m.div>
    );
}
