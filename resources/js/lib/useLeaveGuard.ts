import { router } from '@inertiajs/react';
import { createContext, use, useEffect, useRef, useState } from 'react';
import { interceptHistory } from '@/lib/historyInterceptor';

export interface LeaveGuard {
    /** Whether the person is being asked. */
    leaving: boolean;
    stay: () => void;
    leave: () => void;
    /** Runs an action that ends in leaving, once there is nothing to lose. */
    confirm: (proceed: () => void) => void;
    /** Asks again, after leaving failed. */
    rearm: () => void;
    /** Whether the page on screen holds something not saved. */
    report: (dirty: boolean) => void;
}

/**
 * Asks before anything throws away what was not saved: a link, the back button,
 * a closed tab, or an action of the frame. Once, in the frame.
 */
export function useLeaveGuard(): LeaveGuard {
    /** What was asked for, until the person answers. */
    const [asked, setAsked] = useState<{ proceed: () => void } | null>(null);
    const dirty = useRef(false);
    const allowed = useRef(false);

    useEffect(() => {
        const unload = (event: BeforeUnloadEvent) => {
            if (dirty.current) {
                event.preventDefault();
            }
        };
        window.addEventListener('beforeunload', unload);
        const stopVisits = router.on('before', (event) => {
            const { url, method } = event.detail.visit;
            // A reload of this page keeps the form as it is.
            if (!dirty.current || allowed.current || method !== 'get' || url.pathname === window.location.pathname) {
                return undefined;
            }
            setAsked({
                proceed: () => {
                    allowed.current = true;
                    router.visit(url.href);
                },
            });

            return false;
        });
        /** Set while the browser is being sent back to the entry it left. */
        let returning = false;
        const stopHistory = interceptHistory((_, distance) => {
            if (returning) {
                returning = false;

                return true;
            }
            if (!dirty.current || allowed.current || distance === 0) {
                return false;
            }
            returning = true;
            window.history.go(-distance);
            setAsked({
                proceed: () => {
                    allowed.current = true;
                    window.history.go(distance);
                },
            });

            return true;
        });

        return () => {
            window.removeEventListener('beforeunload', unload);
            stopVisits();
            stopHistory();
        };
    }, []);

    return {
        leaving: asked !== null,
        stay: () => setAsked(null),
        leave: () => {
            setAsked(null);
            asked?.proceed();
        },
        confirm: (proceed) => {
            const run = () => {
                allowed.current = true;
                proceed();
            };
            if (dirty.current) {
                setAsked({ proceed: run });
            } else {
                run();
            }
        },
        rearm: () => {
            allowed.current = false;
        },
        report: (value) => {
            dirty.current = value;
            // Whatever was agreed to is over: there is something to lose again, or nothing.
            allowed.current = false;
        },
    };
}

export const LeaveGuardContext = createContext<LeaveGuard | null>(null);

/** Says that the page holds something not saved, so that the frame asks before losing it. */
export function useUnsavedChanges(dirty: boolean) {
    const guard = use(LeaveGuardContext);
    const report = useRef(guard?.report);

    useEffect(() => {
        report.current = guard?.report;
    });

    useEffect(() => {
        report.current?.(dirty);

        return () => report.current?.(false);
    }, [dirty]);
}
