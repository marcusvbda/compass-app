import { useSyncExternalStore } from 'react';

/** Whether the media query matches now, kept up to date. */
export function useMediaQuery(query: string) {
    return useSyncExternalStore(
        (onChange) => {
            const media = window.matchMedia(query);
            media.addEventListener('change', onChange);

            return () => media.removeEventListener('change', onChange);
        },
        () => window.matchMedia(query).matches,
    );
}
