import { render } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Land } from '@/features/projects/Land';
import { createSparks, sparkTime } from '@/features/projects/sparks';
import type { LandHandle } from '@/features/projects/useLand';
import { stubBrowser } from '../../support/dom';

beforeEach(() => vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] }));

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('the sparks of what is typed', () => {
    it('asks for frames only while one is on its way', () => {
        const paint = vi.fn<(gone: number[]) => void>();
        const sparks = createSparks(paint);
        expect(vi.getTimerCount()).toBe(0);

        sparks.add();
        vi.advanceTimersByTime(sparkTime / 2);
        expect(paint.mock.lastCall?.[0]).toHaveLength(1);
        expect(paint.mock.lastCall?.[0][0]).toBeCloseTo(0.5, 1);

        vi.advanceTimersByTime(sparkTime);
        // The last frame clears the way, and then nothing moves.
        expect(paint.mock.lastCall?.[0]).toEqual([]);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('gives keys pressed together one spark', () => {
        const paint = vi.fn<(gone: number[]) => void>();
        const sparks = createSparks(paint);

        sparks.add();
        vi.advanceTimersByTime(32);
        sparks.add();
        vi.advanceTimersByTime(160);
        sparks.add();
        vi.advanceTimersByTime(32);

        expect(paint.mock.lastCall?.[0]).toHaveLength(2);
        sparks.stop();
        expect(vi.getTimerCount()).toBe(0);
    });

    it('stays still for who asked for less motion', () => {
        stubBrowser({ reducedMotion: true });
        // Enough of a canvas for the drawing to start.
        vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as never);
        const land = createRef<LandHandle>();
        render(<Land ref={land} variant="ask" accent="#ff7a1a" />);

        land.current?.spark();

        expect(vi.getTimerCount()).toBe(0);
    });

    it('answers a key for everyone else', () => {
        stubBrowser({ reducedMotion: false });
        vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as never);
        const land = createRef<LandHandle>();
        const { unmount } = render(<Land ref={land} variant="ask" accent="#ff7a1a" />);

        land.current?.spark();
        expect(vi.getTimerCount()).toBe(1);

        unmount();
        expect(vi.getTimerCount()).toBe(0);
    });
});
