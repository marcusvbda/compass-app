import { router } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';

/** Asks before a visit, or a closed tab, throws away what was not saved. */
export function useLeaveGuard(dirty: boolean) {
    const [leaving, setLeaving] = useState<string | null>(null);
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
            setLeaving(url.href);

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
                router.visit(leaving);
            }
        },
    };
}
