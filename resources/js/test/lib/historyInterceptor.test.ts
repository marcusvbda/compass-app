import { afterEach, describe, expect, it, vi } from 'vitest';
import { interceptHistory } from '@/lib/historyInterceptor';

const later = vi.fn();
let stop = () => {};

afterEach(() => {
    stop();
    window.removeEventListener('popstate', later);
    later.mockClear();
});

describe('interceptHistory', () => {
    it('keeps a handled navigation from the listeners added afterwards', () => {
        window.addEventListener('popstate', later);
        const handle = vi.fn(() => true);
        stop = interceptHistory(handle);

        window.dispatchEvent(new PopStateEvent('popstate'));

        expect(handle).toHaveBeenCalledOnce();
        expect(later).not.toHaveBeenCalled();
    });

    it('lets through what it did not handle, and everything once stopped', () => {
        window.addEventListener('popstate', later);
        const handle = vi.fn(() => false);
        stop = interceptHistory(handle);

        window.dispatchEvent(new PopStateEvent('popstate'));
        stop();
        window.dispatchEvent(new PopStateEvent('popstate'));

        expect(handle).toHaveBeenCalledOnce();
        expect(later).toHaveBeenCalledTimes(2);
    });
});
