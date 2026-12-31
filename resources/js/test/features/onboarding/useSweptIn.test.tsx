import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSweptIn } from '@/features/onboarding/useSweptIn';
import { accentWave } from '@/lib/accent';
import { stubBrowser } from '../../support/dom';

const { sweepPage, warmSweep } = vi.hoisted(() => ({
    sweepPage: vi.fn<(options: { change: () => void }) => boolean>(),
    warmSweep: vi.fn(() => () => undefined),
}));
vi.mock('@/components/liquid-glass/glass-sweep', () => ({ sweepPage, warmSweep }));

beforeEach(() => stubBrowser({ reducedMotion: false }));

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.clearAllMocks();
});

const render = (ready: boolean) =>
    renderHook((current: boolean) => useSweptIn(current, '#2380f5'), { initialProps: ready });

describe('useSweptIn', () => {
    it('changes the screen behind a wave of the accent, from the bottom', async () => {
        sweepPage.mockReturnValue(true);
        const { result, rerender } = render(false);
        await waitFor(() => expect(warmSweep).toHaveBeenCalled());
        expect(sweepPage).not.toHaveBeenCalled();

        rerender(true);
        await waitFor(() => expect(sweepPage).toHaveBeenCalledOnce());
        expect(sweepPage).toHaveBeenCalledWith(
            expect.objectContaining({ from: 'bottom', colors: accentWave('#2380f5') }),
        );
        // The screen waits for the wave to picture the one before.
        expect(result.current).toBe(false);

        act(() => sweepPage.mock.calls[0]?.[0].change());
        expect(result.current).toBe(true);

        // A later event does not bring the progress back.
        rerender(false);
        expect(result.current).toBe(true);
    });

    it('just changes the screen where the wave cannot play', async () => {
        sweepPage.mockReturnValue(false);
        const { result } = render(true);

        await waitFor(() => expect(result.current).toBe(true));
    });

    it('just changes the screen when the wave fails', async () => {
        sweepPage.mockImplementation(() => {
            throw new Error('no context');
        });
        const { result } = render(true);

        await waitFor(() => expect(result.current).toBe(true));
    });

    it('fetches and plays nothing for someone who asked for less motion', () => {
        stubBrowser({ reducedMotion: true });
        const { result } = render(true);

        expect(result.current).toBe(true);
        expect(warmSweep).not.toHaveBeenCalled();
        expect(sweepPage).not.toHaveBeenCalled();
    });
});
