import { afterEach, describe, expect, it, vi } from 'vitest';
import { maxPhotoBytes, openPhoto, photoCanvas, type PhotoSource, photoSide } from '@/components/picture/photo';

const file = (bytes: number[], name = 'photo.jpg', type = 'image/jpeg') =>
    new File([new Uint8Array(bytes)], name, { type });

const jpeg = [0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0];
const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0];
const webp = [0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50];

const source: PhotoSource = { image: {} as CanvasImageSource, pixels: { width: 8, height: 8 }, preview: '' };
const reading = () => ({ ...photoCanvas, read: vi.fn().mockResolvedValue(source) });

afterEach(() => vi.restoreAllMocks());

describe('openPhoto', () => {
    it.each([
        ['JPEG', jpeg],
        ['PNG', png],
        ['WebP', webp],
    ])('accepts a %s, whatever it is called', async (_, bytes) => {
        await expect(openPhoto(file(bytes, 'anything.txt', 'text/plain'), reading())).resolves.toBe(source);
    });

    it('refuses by what a file contains, not by its name or type', async () => {
        const canvas = reading();
        const gif = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0, 0, 0, 0, 0];
        const sound = [0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x41, 0x56, 0x45];

        for (const bytes of [gif, sound, [0xff, 0xd8], []]) {
            await expect(openPhoto(file(bytes), canvas)).resolves.toEqual({ error: 'type' });
        }
        expect(canvas.read).not.toHaveBeenCalled();
    });

    it('takes up to 5 MB', async () => {
        const sized = (length: number) => {
            const bytes = new Uint8Array(length);
            bytes.set(jpeg);

            return new File([bytes], 'large.jpg');
        };

        await expect(openPhoto(sized(maxPhotoBytes), reading())).resolves.toBe(source);
        await expect(openPhoto(sized(maxPhotoBytes + 1), reading())).resolves.toEqual({ error: 'size' });
    });

    it('reports an image the browser cannot decode', async () => {
        const canvas = { ...photoCanvas, read: vi.fn().mockRejectedValue(new Error('broken')) };

        await expect(openPhoto(file(jpeg), canvas)).resolves.toEqual({ error: 'invalid' });
    });
});

describe('photoCanvas', () => {
    afterEach(() => vi.unstubAllGlobals());

    function stubCanvas() {
        const context = { drawImage: vi.fn(), fillRect: vi.fn(), fillStyle: '', imageSmoothingQuality: 'low' };
        vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never);
        const toDataURL = vi
            .spyOn(HTMLCanvasElement.prototype, 'toDataURL')
            .mockReturnValue('data:image/jpeg;base64,x');

        return { context, toDataURL };
    }

    it('reads a large image at no more than 2048 px, and lets go of the decoded copy', async () => {
        stubCanvas();
        const bitmap = { width: 6000, height: 3000, close: vi.fn() };
        vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue(bitmap));

        const read = await photoCanvas.read(file(jpeg));

        expect(read.pixels).toEqual({ width: 2048, height: 1024 });
        expect(read.preview).toBe('data:image/jpeg;base64,x');
        expect(bitmap.close).toHaveBeenCalled();
    });

    it('fails when the browser gives no canvas', () => {
        vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

        expect(() => photoCanvas.paint({} as CanvasImageSource, '#047857')).toThrow('the canvas is unavailable');
    });

    it('cuts the square at the size that is sent', () => {
        const { context } = stubCanvas();

        const cut = photoCanvas.cut(source, { left: 2, top: 1, side: 6 }) as HTMLCanvasElement;

        expect([cut.width, cut.height]).toEqual([photoSide, photoSide]);
        expect(context.drawImage).toHaveBeenCalledWith(source.image, 2, 1, 6, 6, 0, 0, photoSide, photoSide);
    });

    it('sends a JPEG, over the color where the image is transparent', () => {
        const { context, toDataURL } = stubCanvas();
        const cut = {} as CanvasImageSource;

        photoCanvas.paint(cut, '#047857');

        expect(context.fillStyle).toBe('#047857');
        // The color first, or it would cover the image.
        expect(context.fillRect.mock.invocationCallOrder[0]).toBeLessThan(
            context.drawImage.mock.invocationCallOrder[0],
        );
        expect(toDataURL).toHaveBeenCalledWith('image/jpeg', 0.9);
    });
});
