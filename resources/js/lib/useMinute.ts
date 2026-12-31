import { useSyncExternalStore } from 'react';

const minute = 60_000;

const current = () => Math.floor(Date.now() / minute) * minute;

function subscribe(onChange: () => void) {
    let timer: ReturnType<typeof setTimeout>;
    const wait = () => {
        timer = setTimeout(
            () => {
                onChange();
                wait();
            },
            minute - (Date.now() % minute),
        );
    };
    wait();
    // Browsers hold the timers of a hidden tab back.
    document.addEventListener('visibilitychange', onChange);

    return () => {
        clearTimeout(timer);
        document.removeEventListener('visibilitychange', onChange);
    };
}

/** The device's clock to the minute, in milliseconds. It only moves what is on the screen: it never fetches. */
export const useMinute = () => useSyncExternalStore(subscribe, current);
