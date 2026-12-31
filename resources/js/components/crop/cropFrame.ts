/** A square over an image, in its pixels. */
export interface Frame {
    left: number;
    top: number;
    side: number;
}

/**
 * Whether the square may hold the whole image, reaching past its edges, or
 * never leaves it.
 */
export type Fit = 'contain' | 'cover';

/** How the square sits on a chosen image: how close, and around which point of it. */
export interface Crop {
    zoom: number;
    x: number;
    y: number;
}

export const maxZoom = 4;

/** An image's dimensions. */
export type Size = Pick<ImageData, 'width' | 'height'>;

/**
 * The square's side. At a zoom of 1 it holds the whole image, so that nothing
 * has to be lost, or is the largest square the image covers.
 */
const sideOf = ({ width, height }: Size, zoom: number, fit: Fit) =>
    (fit === 'cover' ? Math.min(width, height) : Math.max(width, height)) / zoom;

/** Keeps the square over the image, and centers it on a direction the image does not fill. */
const within = (center: number, length: number, side: number) =>
    side >= length ? length / 2 : Math.min(length - side / 2, Math.max(side / 2, center));

export function movedCrop(size: Size, crop: Crop, change: Partial<Crop>, fit: Fit = 'contain'): Crop {
    const { zoom, x, y } = { ...crop, ...change };
    const close = Math.min(maxZoom, Math.max(1, zoom));
    const side = sideOf(size, close, fit);

    return { zoom: close, x: within(x, size.width, side), y: within(y, size.height, side) };
}

export const wholeImage = ({ width, height }: Size): Crop => ({ zoom: 1, x: width / 2, y: height / 2 });

export function frameOf(size: Size, { zoom, x, y }: Crop, fit: Fit = 'contain'): Frame {
    const side = sideOf(size, zoom, fit);

    return { left: x - side / 2, top: y - side / 2, side };
}

/** How far along its travel the square is, from 0 to 100, or null where it cannot move. */
export function travelled(center: number, length: number, side: number) {
    return length - side < 1 ? null : ((center - side / 2) / (length - side)) * 100;
}

/** The center that is `share` of the way along the travel. */
export const centerAt = (share: number, length: number, side: number) => side / 2 + (share / 100) * (length - side);
