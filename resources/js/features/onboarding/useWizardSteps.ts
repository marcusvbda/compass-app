import { useEffect, useRef, useState } from 'react';
import { interceptHistory } from '@/lib/historyInterceptor';

/** What the person asked for that would lose the answers. */
export type Leaving = 'back' | 'signOut';

const stateKey = 'onboardingStep';

/**
 * The wizard's step, its browser history, and the warning before the answers are
 * lost. The answers live only in memory.
 *
 * Inertia remounts or reloads a page when the person goes back in history. The
 * wizard adds entries of its own and keeps them from Inertia.
 */
export function useWizardSteps(dirty: boolean) {
    const [step, setStep] = useState(0);
    const [leaving, setLeaving] = useState<Leaving | null>(null);
    /** Whether the entry that absorbs the first "back" is there. */
    const guarded = useRef(false);
    /** Set once the person agreed to lose the answers. */
    const released = useRef(false);
    const changed = useRef(dirty);

    const guard = () => {
        if (!guarded.current) {
            window.history.pushState({ [stateKey]: 0 }, '');
            guarded.current = true;
        }
    };

    useEffect(() => {
        changed.current = dirty;
        if (dirty) {
            released.current = false;
            guard();
        }
    }, [dirty]);

    useEffect(
        () =>
            interceptHistory((event) => {
                if (released.current || !guarded.current) {
                    return false;
                }
                const target = (event.state as Record<string, unknown> | null)?.[stateKey];

                if (typeof target === 'number') {
                    setStep(target);
                    setLeaving(null);
                } else if (changed.current) {
                    setLeaving('back');
                } else {
                    released.current = true;
                    window.history.back();
                }

                return true;
            }),
        [],
    );

    // A reload or a closed tab. The browser words this warning itself.
    useEffect(() => {
        if (!dirty) {
            return;
        }
        const warn = (event: BeforeUnloadEvent) => {
            if (!released.current) {
                event.preventDefault();
            }
        };
        window.addEventListener('beforeunload', warn);

        return () => window.removeEventListener('beforeunload', warn);
    }, [dirty]);

    const next = () => {
        guard();
        window.history.pushState({ [stateKey]: step + 1 }, '');
        setStep(step + 1);
    };

    const back = () => {
        setStep(step - 1);
        window.history.back();
    };

    /** Asks before an action that loses the answers. Returns whether it asked. */
    const ask = (reason: Leaving) => {
        if (dirty) {
            setLeaving(reason);
        }

        return dirty;
    };

    const stay = () => {
        // The browser already went back one entry.
        if (leaving === 'back') {
            window.history.forward();
        }
        setLeaving(null);
    };

    /**
     * Leaves by going back, after `discard` drops the answers. A tab with nothing
     * behind it stays here, so the dialog closes on an empty form either way.
     */
    const exit = (discard: () => void) => {
        released.current = true;
        guarded.current = false;
        setLeaving(null);
        discard();
        window.history.back();
    };

    /** Stops warning, because the person agreed to leave. */
    const release = () => {
        released.current = true;
    };

    /** Warns again, after leaving failed. */
    const rearm = () => {
        released.current = false;
    };

    return { step, leaving, next, back, ask, stay, exit, release, rearm };
}
