import { useEffect, useRef, useState } from 'react';
import { interceptHistory } from '@/lib/historyInterceptor';

/** What the person asked for that would lose the answers. */
export type Leaving = 'back' | 'signOut' | 'workspace';

const stateKey = 'onboardingStep';

/**
 * The wizard's step, its browser history, and the warning before the answers are
 * lost. The answers live only in memory.
 *
 * Inertia remounts or reloads a page when the person goes back in history. The
 * wizard adds entries of its own and keeps them from Inertia.
 */
export function useWizardSteps(dirty: boolean, locked = false) {
    const [{ step, direction }, setPosition] = useState({ step: 0, direction: 0 });
    const setStep = (target: number) =>
        setPosition((current) => ({ step: target, direction: Math.sign(target - current.step) }));
    const [leaving, setLeaving] = useState<Leaving | null>(null);
    /** Whether the entry that absorbs the first "back" is there. */
    const guarded = useRef(false);
    /** Set once the person agreed to lose the answers. */
    const released = useRef(false);
    const changed = useRef(dirty);
    /** Whether the answers are being saved, when the person stays where they are. */
    const busy = useRef(locked);
    /** The step shown, for the history listener. */
    const shown = useRef(step);
    /** Waits for the browser to go back past the wizard's entries. */
    const finishing = useRef<(() => void) | null>(null);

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

    useEffect(() => {
        busy.current = locked;
        shown.current = step;
    }, [locked, step]);

    useEffect(
        () =>
            interceptHistory((event) => {
                if (finishing.current) {
                    finishing.current();
                    finishing.current = null;

                    return true;
                }
                if (released.current || !guarded.current) {
                    return false;
                }
                const target = (event.state as Record<string, unknown> | null)?.[stateKey];

                if (busy.current) {
                    // Back to the entry of the step shown, which is where this started.
                    const distance = shown.current - (typeof target === 'number' ? target : -1);
                    if (distance !== 0) {
                        window.history.go(distance);
                    }
                } else if (typeof target === 'number') {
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

    /** Returns to a finished step, the previous one by default. */
    const back = (target = step - 1) => {
        // Ahead of the effect: the browser may answer before the next render.
        busy.current = false;
        shown.current = target;
        setStep(target);
        window.history.go(target - step);
    };

    /**
     * Drops the wizard's history entries once the answers are saved, so that the
     * next page takes the place of this one.
     */
    const finish = () =>
        new Promise<void>((resolve) => {
            released.current = true;
            if (!guarded.current) {
                resolve();

                return;
            }
            guarded.current = false;
            finishing.current = resolve;
            window.history.go(-(step + 1));
        });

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

    return { step, direction, leaving, next, back, ask, stay, exit, release, rearm, finish };
}
