/**
 * Reading a person's own PNG mascot. The file never leaves the browser: it is checked by
 * its content, drawn on a canvas, and kept as a new image holding only its pixels.
 */

export const maxBytes = 5 * 1024 * 1024;

/** The longest side of the kept image, enough for the largest preview on a dense screen. */
const maxSide = 768;

/** The longest side of a chosen image while it is being cut, so that zooming in stays sharp. */
const sourceSide = 2048;

export type CustomShapeError = 'type' | 'size' | 'invalid' | 'background' | 'empty';

/** What is kept of a chosen image. The size is of what shows. */
type Cut = { image: string; skin: string; width: number; height: number };

/** A chosen image waiting to be cut, and an address to show it by. */
export interface Source {
    pixels: ImageData;
    preview: string;
}

/** A square over an image, in its pixels. It may reach past the edges. */
export interface Frame {
    left: number;
    top: number;
    side: number;
}

/** The part of an image that shows: left, top, width, and height. */
type Area = readonly [number, number, number, number];

const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Alpha up to this is noise around a cut-out, not part of the drawing. */
const faint = 8;

/** Whether something is painted behind the drawing: it may reach one or two corners, not all four. */
export function hasBackground({ data, width, height }: ImageData) {
    const alpha = (x: number, y: number) => data[(y * width + x) * 4 + 3];
    const corners = [alpha(0, 0), alpha(width - 1, 0), alpha(0, height - 1), alpha(width - 1, height - 1)];

    return corners.every((value) => value > faint);
}

/**
 * Where the drawing is within `region`, without its empty margins, and the color there is
 * most of, which the eyelids take. Null where nothing shows.
 */
export function inspect(
    { data, width, height }: ImageData,
    [x0, y0, across, down]: Area = [0, 0, width, height],
): { area: Area; skin: string } | null {
    const alpha = (x: number, y: number) => data[(y * width + x) * 4 + 3];

    let [left, top, right, bottom] = [width, height, -1, -1];
    /** How many pixels of each family of colors, and the sum of their channels. */
    const families = new Map<number, number[]>();

    for (let y = y0; y < y0 + down; y++) {
        for (let x = x0; x < x0 + across; x++) {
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
        return null;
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
        const scale = Math.min(1, sourceSide / Math.max(bitmap.width, bitmap.height));
        const width = Math.max(1, Math.round(bitmap.width * scale));
        const height = Math.max(1, Math.round(bitmap.height * scale));
        const { context } = canvasOf(width, height);
        context.imageSmoothingQuality = 'high';
        context.drawImage(bitmap, 0, 0, width, height);
        bitmap.close();

        return context.getImageData(0, 0, width, height);
    },
    /** That part of the image as a PNG, shrunk if a side is longer than `limit`. */
    write(pixels: ImageData, [left, top, width, height]: Area, limit: number) {
        const cut = canvasOf(width, height);
        cut.context.putImageData(pixels, -left, -top);
        const scale = limit / Math.max(width, height);

        if (scale >= 1) {
            return cut.canvas.toDataURL('image/png');
        }
        const small = canvasOf(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
        small.context.imageSmoothingQuality = 'high';
        small.context.drawImage(cut.canvas, 0, 0, small.canvas.width, small.canvas.height);

        return small.canvas.toDataURL('image/png');
    },
};

/** Checks a chosen file and prepares it to be cut. */
export async function openDrawing(file: File, canvas = browserCanvas): Promise<Source | { error: CustomShapeError }> {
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
        if (hasBackground(pixels)) {
            return { error: 'background' };
        }
        if (!inspect(pixels)) {
            return { error: 'empty' };
        }

        return { pixels, preview: canvas.write(pixels, [0, 0, pixels.width, pixels.height], sourceSide) };
    } catch {
        return { error: 'invalid' };
    }
}

/** Keeps what the frame shows, without its empty margins, ready to stand in for the maestro's body. */
export function cutDrawing(
    { pixels }: Source,
    { left, top, side }: Frame,
    canvas = browserCanvas,
): Cut | { error: 'empty' } {
    const x = Math.max(0, Math.round(left));
    const y = Math.max(0, Math.round(top));
    const across = Math.min(pixels.width, Math.round(left + side)) - x;
    const down = Math.min(pixels.height, Math.round(top + side)) - y;
    const found = inspect(pixels, [x, y, across, down]);

    if (!found) {
        return { error: 'empty' };
    }
    const [, , width, height] = found.area;

    return { image: canvas.write(pixels, found.area, maxSide), skin: found.skin, width, height };
}
