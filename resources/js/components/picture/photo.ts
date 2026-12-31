/**
 * A person's photo, prepared in the browser. The chosen file never leaves it:
 * what is sent is a small JPEG of the part that was cut.
 */

import type { Frame, Size } from '@/components/crop/cropFrame';

export const maxPhotoBytes = 5 * 1024 * 1024;

/** The side of what is sent. The server refuses anything larger. */
export const photoSide = 256;

/** The longest side of a chosen image while it is being cut, so that zooming in stays sharp. */
const sourceSide = 2048;

export type PhotoError = 'type' | 'size' | 'invalid';

/** A chosen photo waiting to be cut, and an address to show it by. */
export interface PhotoSource {
    image: CanvasImageSource;
    pixels: Size;
    preview: string;
}

function canvasOf(width: number, height: number) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');

    if (!context) {
        throw new Error('the canvas is unavailable');
    }
    context.imageSmoothingQuality = 'high';

    return { canvas, context };
}

/** The browser's part: decoding, cutting, and encoding the image. */
export const photoCanvas = {
    async read(file: Blob): Promise<PhotoSource> {
        const bitmap = await createImageBitmap(file);
        const scale = Math.min(1, sourceSide / Math.max(bitmap.width, bitmap.height));
        const width = Math.max(1, Math.round(bitmap.width * scale));
        const height = Math.max(1, Math.round(bitmap.height * scale));
        const { canvas, context } = canvasOf(width, height);
        context.drawImage(bitmap, 0, 0, width, height);
        bitmap.close();

        // WebP keeps transparency in less than PNG, which a browser without it writes instead.
        return { image: canvas, pixels: { width, height }, preview: canvas.toDataURL('image/webp', 0.9) };
    },
    /** What the frame shows, at the size that is sent, still transparent where the image is. */
    cut({ image }: PhotoSource, { left, top, side }: Frame): CanvasImageSource {
        const { canvas, context } = canvasOf(photoSide, photoSide);
        context.drawImage(image, left, top, side, side, 0, 0, photoSide, photoSide);

        return canvas;
    },
    /** The cut as a JPEG, over `background` where it is transparent. */
    paint(cut: CanvasImageSource, background: string): string {
        const { canvas, context } = canvasOf(photoSide, photoSide);
        context.fillStyle = background;
        context.fillRect(0, 0, photoSide, photoSide);
        context.drawImage(cut, 0, 0);

        return canvas.toDataURL('image/jpeg', 0.9);
    },
};

const startsWith = (bytes: Uint8Array, expected: readonly number[], at = 0) =>
    expected.every((byte, index) => bytes[at + index] === byte);

const ascii = (text: string) => Array.from(text, (character) => character.charCodeAt(0));

/** Whether the first bytes are of a JPEG, a PNG, or a WebP. */
const isPhoto = (bytes: Uint8Array) =>
    startsWith(bytes, [0xff, 0xd8, 0xff]) ||
    startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) ||
    (startsWith(bytes, ascii('RIFF')) && startsWith(bytes, ascii('WEBP'), 8));

/** Checks a chosen file and prepares it to be cut. */
export async function openPhoto(file: File, canvas = photoCanvas): Promise<PhotoSource | { error: PhotoError }> {
    if (file.size > maxPhotoBytes) {
        return { error: 'size' };
    }

    try {
        // By content: a file's name and type are whatever its sender says.
        if (!isPhoto(new Uint8Array(await file.slice(0, 12).arrayBuffer()))) {
            return { error: 'type' };
        }

        return await canvas.read(file);
    } catch {
        return { error: 'invalid' };
    }
}
