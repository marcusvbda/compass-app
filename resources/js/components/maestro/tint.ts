/** Repainting the artwork in another color. */
import { defaultEyeColor } from '@/lib/accent';
import { lchToRgb, ramp, type Rgb, rgbToLch, toLch } from '@/lib/color';

const ramps = new Map<string, Rgb[]>();

function rampOf(color: string) {
    let table = ramps.get(color);
    if (!table) {
        table = ramp(color);
        // A person dragging in the palette goes through many colors.
        if (ramps.size > 16) {
            ramps.clear();
        }
        ramps.set(color, table);
    }

    return table;
}

/**
 * Replaces each pixel's color with the one as light as it in `color`'s ramp.
 * `tones` says how light each pixel is, when that is not the image itself.
 */
export function recolor(
    pixels: Uint8ClampedArray,
    color: string,
    tonesFrom: Uint8ClampedArray = pixels,
    random: () => number = Math.random,
) {
    const table = rampOf(color);

    for (let i = 0; i < pixels.length; i += 4) {
        if (!pixels[i + 3]) {
            continue;
        }
        const light = tonesFrom[i] * 0.3 + tonesFrom[i + 1] * 0.6 + tonesFrom[i + 2] * 0.1;
        // A little noise hides the steps an 8-bit source leaves in smooth areas.
        const step = Math.max(0, Math.min(1023, ((light - 48 + (random() - 0.5) * 2.4) * 6.5) | 0));
        [pixels[i], pixels[i + 1], pixels[i + 2]] = table[step];
    }
}

const share = (value: number) => Math.max(0, Math.min(1, value));

/**
 * Turns the brown of an iris into `color`. Each pixel keeps its own shading, and the
 * near-black pupil and the white glint keep their lightness.
 */
export function recolorIris(pixels: Uint8ClampedArray, color: string) {
    const [fromLight, fromChroma, fromHue] = toLch(defaultEyeColor);
    const [toLight, toChroma, toHue] = toLch(color);

    for (let i = 0; i < pixels.length; i += 4) {
        if (!pixels[i + 3]) {
            continue;
        }
        const [light, chroma, hue] = rgbToLch([pixels[i], pixels[i + 1], pixels[i + 2]]);
        const weight = share((light - 0.2) / (fromLight - 0.2)) * share((0.95 - light) / (0.95 - fromLight));
        [pixels[i], pixels[i + 1], pixels[i + 2]] = lchToRgb([
            light + (toLight - fromLight) * weight,
            chroma * (toChroma / fromChroma),
            hue + (toHue - fromHue),
        ]);
    }
}

/** The image's tones without the compression steps a new color would reveal. */
function smoothed(source: CanvasImageSource, width: number, height: number) {
    const small = document.createElement('canvas');
    small.width = Math.ceil(width / 9);
    small.height = Math.ceil(height / 9);
    const big = document.createElement('canvas');
    big.width = width;
    big.height = height;
    const shrink = small.getContext('2d');
    const grow = big.getContext('2d', { willReadFrequently: true });
    if (!shrink || !grow) {
        return undefined;
    }
    shrink.imageSmoothingQuality = 'high';
    grow.imageSmoothingQuality = 'high';
    shrink.drawImage(source, 0, 0, small.width, small.height);
    grow.drawImage(small, 0, 0, width, height);

    return grow.getImageData(0, 0, width, height).data;
}

/** What is being repainted. `smooth` suits large even areas. */
export type Surface = 'piece' | 'smooth' | 'iris';

/** Draws the image on the canvas in `color`. */
export function paintTinted(canvas: HTMLCanvasElement, image: HTMLImageElement, color: string, surface: Surface) {
    const context = canvas.getContext('2d', { willReadFrequently: true });

    if (!context) {
        return;
    }
    const { width, height } = canvas;
    context.imageSmoothingQuality = 'high';
    context.clearRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    const data = context.getImageData(0, 0, width, height);
    if (surface === 'iris') {
        recolorIris(data.data, color);
    } else {
        recolor(data.data, color, surface === 'smooth' ? smoothed(image, width, height) : undefined);
    }
    context.putImageData(data, 0, 0);
}
