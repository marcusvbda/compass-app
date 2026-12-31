import { router } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';

/** Asks before a visit, a closed tab, or another action throws away what was not saved. */
export function useLeaveGuard(dirty: boolean) {
    /** What was asked for, until the person answers. */
    const [leaving, setLeaving] = useState<{ proceed: () => void } | null>(null);
    const allowed = useRef(false);

    useEffect(() => {
        if (!dirty) {
            return undefined;
        }
        const unload = (event: BeforeUnloadEvent) => event.preventDefault();
        window.addEventListener('beforeunload', unload);
        const stop = router.on('before', (event) => {
            const { url, method } = event.detail.visit;
            // A reload of this page keeps the form as it is.
            if (allowed.current || method !== 'get' || url.pathname === window.location.pathname) {
                return undefined;
            }
            setLeaving({ proceed: () => router.visit(url.href) });

            return false;
        });

        return () => {
            window.removeEventListener('beforeunload', unload);
            stop();
        };
    }, [dirty]);

    return {
        leaving: leaving !== null,
        stay: () => setLeaving(null),
        leave: () => {
            if (leaving) {
                allowed.current = true;
                setLeaving(null);
                leaving.proceed();
            }
        },
        /** Runs an action that ends in leaving, once there is nothing to lose. */
        confirm: (proceed: () => void) => {
            if (dirty) {
                setLeaving({ proceed });
            } else {
                proceed();
            }
        },
        /** Asks again, after leaving failed. */
        rearm: () => {
            allowed.current = false;
        },
    };
}
