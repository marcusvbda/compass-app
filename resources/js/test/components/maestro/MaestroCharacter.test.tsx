import { render, screen } from '@testing-library/react';
import { cancelFrame, frame } from 'motion';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MaestroCharacter } from '@/components/maestro/MaestroCharacter';

vi.mock('motion', async (importOriginal) => {
    const motion = await importOriginal<typeof import('motion')>();

    return { ...motion, cancelFrame: vi.fn(), frame: { ...motion.frame, update: vi.fn() } };
});

let reducedMotion = false;
let intersect: (visible: boolean) => void;
const disconnect = vi.fn();

beforeEach(() => {
    reducedMotion = false;
    vi.stubGlobal('matchMedia', (query: string) => ({
        matches: reducedMotion && query.includes('reduce'),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
    }));
    vi.stubGlobal(
        'IntersectionObserver',
        class {
            constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
                intersect = (isIntersecting) => callback([{ isIntersecting }]);
            }
            observe = vi.fn();
            disconnect = disconnect;
        },
    );
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.clearAllMocks();
});

describe('MaestroCharacter', () => {
    it('animates while on screen and stops off screen', () => {
        render(<MaestroCharacter />);
        expect(frame.update).toHaveBeenCalledTimes(1);

        vi.mocked(cancelFrame).mockClear();
        intersect(false);

        expect(cancelFrame).toHaveBeenCalled();
        expect(frame.update).toHaveBeenCalledTimes(1);

        intersect(true);
        expect(frame.update).toHaveBeenCalledTimes(2);
    });

    it('stops while the tab is hidden', () => {
        render(<MaestroCharacter />);
        vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);

        document.dispatchEvent(new Event('visibilitychange'));

        expect(frame.update).toHaveBeenCalledTimes(1);
    });

    it('releases everything it started', () => {
        const added: AbortSignal[] = [];
        vi.spyOn(window, 'addEventListener').mockImplementation((_type, _listener, options) => {
            if (typeof options === 'object' && options.signal) {
                added.push(options.signal);
            }
        });
        const { unmount } = render(<MaestroCharacter />);
        vi.mocked(cancelFrame).mockClear();

        unmount();

        expect(added.length).toBeGreaterThan(0);
        expect(added.every((signal) => signal.aborted)).toBe(true);
        expect(disconnect).toHaveBeenCalled();
        expect(cancelFrame).toHaveBeenCalled();
    });

    it('holds one still pose and listens to nothing with reduced motion', () => {
        reducedMotion = true;
        const listen = vi.spyOn(window, 'addEventListener');

        render(<MaestroCharacter />);

        expect(frame.update).not.toHaveBeenCalled();
        expect(listen.mock.calls.filter(([type]) => type.startsWith('pointer'))).toEqual([]);
    });

    it('turns its eyes to the pointer and back when the pointer leaves', () => {
        const { container } = render(<MaestroCharacter />);
        const tick = vi.mocked(frame.update).mock.calls[0][0];
        const pupil = () => container.querySelector<HTMLElement>('[data-part="pupil"]')?.style.transform;
        // Ten seconds of frames.
        const play = () => {
            for (let i = 0; i < 600; i++) {
                tick({ delta: 1000 / 60, timestamp: 0, isProcessing: true });
            }
        };
        const resting = 'translate(0%, 0%)'; // as the browser normalizes it

        window.dispatchEvent(new PointerEvent('pointermove', { clientX: 500, clientY: 500 }));
        play();
        const looking = pupil();

        document.documentElement.dispatchEvent(new PointerEvent('pointerleave'));
        play();

        expect(looking).not.toBe(resting);
        expect(pupil()).toBe(resting);
    });

    it('is hidden from assistive technology', () => {
        render(<MaestroCharacter />);

        expect(screen.getByTestId('maestro')).toHaveAttribute('aria-hidden', 'true');
        expect(screen.queryByRole('img')).not.toBeInTheDocument();
    });
});
