/**
 * Reading a person's own PNG mascot. The file never leaves the browser: it is checked by
 * its content, drawn on a canvas, and kept as a new image holding only its pixels.
 */

export const maxBytes = 5 * 1024 * 1024;

/** The longest side of the kept image, enough for the largest preview on a dense screen. */
const maxSide = 768;

export type CustomShapeError = 'type' | 'size' | 'invalid' | 'background' | 'empty';

type CustomShapeResult = { image: string; skin: string; width: number; height: number } | { error: CustomShapeError };

/** The part of an image that shows: left, top, width, and height. */
type Area = readonly [number, number, number, number];

const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Alpha up to this is noise around a cut-out, not part of the drawing. */
const faint = 8;

/**
 * Where the drawing is, without its empty margins, and the color there is most of,
 * which the eyelids take.
 */
export function inspect({
    data,
    width,
    height,
}: ImageData): { area: Area; skin: string } | { error: 'background' | 'empty' } {
    const alpha = (x: number, y: number) => data[(y * width + x) * 4 + 3];
    const corners = [alpha(0, 0), alpha(width - 1, 0), alpha(0, height - 1), alpha(width - 1, height - 1)];

    // A drawing may reach one or two corners, but not be opaque in all four.
    if (corners.every((value) => value > faint)) {
        return { error: 'background' };
    }

    let [left, top, right, bottom] = [width, height, -1, -1];
    /** How many pixels of each family of colors, and the sum of their channels. */
    const families = new Map<number, number[]>();

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (alpha(x, y) <= faint) {
                continue;
            }
            [left, top] = [Math.min(left, x), Math.min(top, y)];
            [right, bottom] = [Math.max(right, x), Math.max(bottom, y)];

            const [red, green, blue] = data.subarray((y * width + x) * 4);
            const key = ((red >> 4) << 8) | ((green >> 4) << 4) | (blue >> 4);
            const family = families.get(key) ?? [0, 0, 0, 0];
            families.set(key, [family[0] + 1, family[1] + red, family[2] + green, family[3] + blue]);
        }
    }

    if (right < 0) {
        return { error: 'empty' };
    }

    const [count, ...sums] = [...families.values()].reduce((most, family) => (family[0] > most[0] ? family : most));
    const skin = `#${sums
        .map((sum) =>
            Math.round(sum / count)
                .toString(16)
                .padStart(2, '0'),
        )
        .join('')}`;

    return { area: [left, top, right - left + 1, bottom - top + 1], skin };
}

function canvasOf(width: number, height: number) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });

    if (!context) {
        throw new Error('the canvas is unavailable');
    }

    return { canvas, context };
}

/** The browser's part: decoding and encoding the image. */
export const browserCanvas = {
    async read(file: Blob): Promise<ImageData> {
        const bitmap = await createImageBitmap(file);
        const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
        const width = Math.max(1, Math.round(bitmap.width * scale));
        const height = Math.max(1, Math.round(bitmap.height * scale));
        const { context } = canvasOf(width, height);
        context.imageSmoothingQuality = 'high';
        context.drawImage(bitmap, 0, 0, width, height);
        bitmap.close();

        return context.getImageData(0, 0, width, height);
    },
    write(pixels: ImageData, [left, top, width, height]: Area) {
        const { canvas, context } = canvasOf(width, height);
        context.putImageData(pixels, -left, -top);

        return canvas.toDataURL('image/png');
    },
};

/** Checks a chosen file and prepares it to stand in for the maestro's body. The size is of what shows. */
export async function readCustomShape(file: File, canvas = browserCanvas): Promise<CustomShapeResult> {
    if (file.size > maxBytes) {
        return { error: 'size' };
    }

    try {
        // By content: a file's name and type are whatever its sender says.
        const start = new Uint8Array(await file.slice(0, signature.length).arrayBuffer());
        if (!signature.every((byte, index) => start[index] === byte)) {
            return { error: 'type' };
        }

        const pixels = await canvas.read(file);
        const found = inspect(pixels);
        if ('error' in found) {
            return found;
        }

        const [, , width, height] = found.area;

        return { image: canvas.write(pixels, found.area), skin: found.skin, width, height };
    } catch {
        return { error: 'invalid' };
    }
}
