import { useEffect, useState } from 'react';
import { useMediaQuery } from '@/lib/useMediaQuery';

const typingMilliseconds = 620;

/** A new line appears after a moment of typing, which restarts while it keeps changing. */
export function useSpokenLine(line: string) {
    const reduced = useMediaQuery('(prefers-reduced-motion: reduce)');
    const [spoken, setSpoken] = useState(line);

    useEffect(() => {
        if (reduced) {
            return;
        }
        const timer = setTimeout(() => setSpoken(line), typingMilliseconds);

        return () => clearTimeout(timer);
    }, [line, reduced]);

    return reduced ? { text: line, typing: false } : { text: spoken, typing: spoken !== line };
}
