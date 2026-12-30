import { useEffect, useState } from 'react';

/** Seconds left, counted on this device only. */
export function useCountdown(initial: number) {
    const [seconds, setSeconds] = useState(initial);
    const running = seconds > 0;

    useEffect(() => {
        if (!running) {
            return;
        }
        const timer = setInterval(() => setSeconds((left) => Math.max(0, left - 1)), 1000);

        return () => clearInterval(timer);
    }, [running]);

    return [seconds, setSeconds] as const;
}
