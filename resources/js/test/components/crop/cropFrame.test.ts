import { describe, expect, it } from 'vitest';
import { centerAt, frameOf, maxZoom, movedCrop, travelled, wholeImage } from '@/components/crop/cropFrame';

const wide = { width: 800, height: 400 };

describe('the square over a chosen image', () => {
    it('starts holding the whole image, with room to spare on the short side', () => {
        expect(frameOf(wide, wholeImage(wide))).toEqual({ left: 0, top: -200, side: 800 });
    });

    it('stays over the image while it moves, and centered where the image does not fill it', () => {
        const start = wholeImage(wide);

        expect(movedCrop(wide, start, { x: 0, y: 0 })).toEqual(start);
        expect(movedCrop(wide, start, { zoom: 2, x: 0, y: 0 })).toEqual({ zoom: 2, x: 200, y: 200 });
        expect(movedCrop(wide, start, { zoom: 4, x: 9999, y: 9999 })).toEqual({ zoom: 4, x: 700, y: 300 });
    });

    it('zooms within its limits', () => {
        expect(movedCrop(wide, wholeImage(wide), { zoom: 99 }).zoom).toBe(maxZoom);
        expect(movedCrop(wide, wholeImage(wide), { zoom: 0 }).zoom).toBe(1);
    });

    it('says how far along it is, both ways', () => {
        expect(travelled(200, 800, 400)).toBe(0);
        expect(travelled(600, 800, 400)).toBe(100);
        expect(centerAt(50, 800, 400)).toBe(400);
        expect(travelled(400, 800, 800)).toBeNull();
    });
});

describe('a crop that fills a circle', () => {
    const wide = { width: 800, height: 600 };

    it('starts as the largest square the image covers, in its middle', () => {
        expect(frameOf(wide, wholeImage(wide), 'cover')).toEqual({ left: 100, top: 0, side: 600 });
    });

    it('never leaves the image, however it is moved or zoomed', () => {
        for (const change of [{ x: -5000, y: -5000 }, { x: 5000, y: 5000 }, { zoom: 0.1 }, { zoom: 99, x: 5000 }]) {
            const crop = movedCrop(wide, wholeImage(wide), change, 'cover');
            const { left, top, side } = frameOf(wide, crop, 'cover');

            expect(left).toBeGreaterThanOrEqual(0);
            expect(top).toBeGreaterThanOrEqual(0);
            expect(left + side).toBeLessThanOrEqual(wide.width);
            expect(top + side).toBeLessThanOrEqual(wide.height);
        }
    });
});
