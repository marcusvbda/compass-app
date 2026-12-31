import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Carousel } from '@/components/ui/Carousel';
import { revealInRow } from '@/components/ui/useCarousel';
import { stubBrowser } from '../support/dom';

const scrollTo = vi.fn();
const choose = vi.fn();

beforeEach(() => {
    stubBrowser({ reducedMotion: false });
    HTMLElement.prototype.scrollTo = scrollTo;
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
});

/** A row 600 wide in a track 300 wide, scrolled to `left`. */
function show(left: number) {
    const view = render(
        <Carousel previousLabel="Antes" nextLabel="Depois">
            <ul>
                <li>
                    <button type="button" onClick={choose}>
                        Coluna
                    </button>
                </li>
            </ul>
        </Carousel>,
    );
    const track = view.container.querySelector<HTMLDivElement>('.carousel-track')!;
    Object.defineProperties(track, {
        clientWidth: { value: 300, configurable: true },
        scrollWidth: { value: 600, configurable: true },
    });
    track.scrollLeft = left;
    act(() => void fireEvent.scroll(track));

    return track;
}

const previous = () => screen.getByRole('button', { name: 'Antes' });
const next = () => screen.getByRole('button', { name: 'Depois' });

describe('Carousel', () => {
    it.each([
        [0, false, true],
        [150, true, true],
        [300, true, false],
    ])('offers only the way there is more of, scrolled to %i', (left, before, after) => {
        show(left);

        expect(previous().hasAttribute('disabled')).toBe(!before);
        expect(next().hasAttribute('disabled')).toBe(!after);
    });

    it('moves the row when an arrow is pressed', () => {
        show(0);

        fireEvent.click(next());

        expect(scrollTo).toHaveBeenCalledWith({ left: 218, behavior: 'smooth' });
    });

    it('drags with the mouse without choosing what it was dragged over', () => {
        vi.useFakeTimers();
        const track = show(100);
        const item = screen.getByRole('button', { name: 'Coluna' });

        fireEvent.pointerDown(item, { pointerType: 'mouse', button: 0, clientX: 200, pointerId: 1 });
        fireEvent.pointerMove(track, { clientX: 140, pointerId: 1 });
        expect(track.scrollLeft).toBe(160);
        expect(track).toHaveAttribute('data-grabbing');
        fireEvent.pointerUp(track, { pointerId: 1 });
        fireEvent.click(item);
        expect(choose).not.toHaveBeenCalled();

        // The next click is a click.
        act(() => void vi.runAllTimers());
        fireEvent.click(item);
        expect(choose).toHaveBeenCalledOnce();
        vi.useRealTimers();
    });

    it('moves at once for whoever asked for less motion', () => {
        stubBrowser();
        show(0);

        fireEvent.click(next());

        expect(scrollTo).toHaveBeenCalledWith({ left: 218, behavior: 'auto' });
    });

    it('takes a small movement for a click, and leaves a finger to the browser', () => {
        const track = show(100);
        const item = screen.getByRole('button', { name: 'Coluna' });

        fireEvent.pointerDown(item, { pointerType: 'mouse', button: 0, clientX: 200, pointerId: 1 });
        fireEvent.pointerMove(track, { clientX: 197, pointerId: 1 });
        fireEvent.pointerUp(track, { pointerId: 1 });
        fireEvent.click(item);
        fireEvent.pointerDown(item, { pointerType: 'touch', button: 0, clientX: 200, pointerId: 2 });
        fireEvent.pointerMove(track, { clientX: 100, pointerId: 2 });

        expect(choose).toHaveBeenCalledOnce();
        expect(track.scrollLeft).toBe(100);
    });

    it('slides an item that is cut off fully into sight', () => {
        const track = show(0);
        const item = screen.getByRole('button', { name: 'Coluna' });
        track.getBoundingClientRect = () => ({ left: 0, right: 300, width: 300 }) as DOMRect;
        item.getBoundingClientRect = () => ({ left: 250, right: 458, width: 208 }) as DOMRect;

        revealInRow(item);

        // Its end, plus the room beside it, which is all that a narrow track leaves.
        expect(scrollTo).toHaveBeenCalledWith({ left: 204, behavior: 'smooth' });
    });
});
