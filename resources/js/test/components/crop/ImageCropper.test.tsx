import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Crop, frameOf, wholeImage } from '@/components/crop/cropFrame';
import { ImageCropper } from '@/components/crop/ImageCropper';
import { stubBrowser } from '../../support/dom';

const pixels = { width: 800, height: 600 };

beforeEach(() => stubBrowser());
afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

/** A circle cropper that keeps its own crop, and tells the frame it shows. */
function Harness({ onFrame }: { onFrame: (frame: ReturnType<typeof frameOf>) => void }) {
    const [crop, setCrop] = useState<Crop>(() => wholeImage(pixels));

    return (
        <ImageCropper
            circle
            source={{ pixels, preview: 'data:image/png;base64,x' }}
            crop={crop}
            onChange={(next) => {
                setCrop(next);
                onFrame(frameOf(pixels, next, 'cover'));
            }}
        />
    );
}

describe('ImageCropper', () => {
    it('moves the image with the pointer, never past its edge', () => {
        vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300);
        // jsdom refuses to capture a pointer it never saw.
        vi.spyOn(HTMLElement.prototype, 'setPointerCapture').mockImplementation(() => {});
        const onFrame = vi.fn();
        render(<Harness onFrame={onFrame} />);
        const frame = screen.getByTestId('cropper');

        // Without a press, the pointer only passes over.
        fireEvent.pointerMove(frame, { clientX: 10, clientY: 10 });
        expect(onFrame).not.toHaveBeenCalled();

        // 300 px show 600 of the image: dragging it right by 25 takes the square 50 to the left.
        fireEvent.pointerDown(frame, { clientX: 100, clientY: 100 });
        fireEvent.pointerMove(frame, { clientX: 125, clientY: 100 });
        expect(onFrame).toHaveBeenLastCalledWith({ left: 50, top: 0, side: 600 });

        fireEvent.pointerMove(frame, { clientX: 900, clientY: 900 });
        expect(onFrame).toHaveBeenLastCalledWith({ left: 0, top: 0, side: 600 });

        fireEvent.pointerUp(frame);
        onFrame.mockClear();
        fireEvent.pointerMove(frame, { clientX: 0, clientY: 0 });
        expect(onFrame).not.toHaveBeenCalled();
    });

    it('does all of it with the keyboard', async () => {
        const onFrame = vi.fn();
        const user = userEvent.setup();
        render(<Harness onFrame={onFrame} />);

        screen.getByRole('slider', { name: 'Zoom' }).focus();
        await user.keyboard('{ArrowRight}');
        expect(onFrame.mock.lastCall?.[0].side).toBeLessThan(600);

        screen.getByRole('slider', { name: 'Horizontal' }).focus();
        await user.keyboard('{Home}');
        expect(onFrame.mock.lastCall?.[0].left).toBe(0);

        // Zoomed in, the other direction has room too.
        screen.getByRole('slider', { name: 'Vertical' }).focus();
        await user.keyboard('{Home}');
        expect(onFrame.mock.lastCall?.[0].top).toBe(0);
    });
});
