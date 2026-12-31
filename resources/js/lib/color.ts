/**
 * Color math in OKLCH, where a change of hue or lightness looks even. The values
 * are the approved prototype's.
 */

/** Lightness, chroma, and hue in radians. */
export type Lch = readonly [number, number, number];
export type Rgb = readonly [number, number, number];

const toLinear = (byte: number) => {
    const value = byte / 255;

    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};

const toByte = (value: number) =>
    Math.max(
        0,
        Math.min(255, Math.round(255 * (value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055))),
    );

/** The channels of a `#rrggbb` color. */
export function parseHex(hex: string): Rgb {
    const [red, green, blue] = [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));

    return [red, green, blue];
}

export function rgbToLch(rgb: Rgb): Lch {
    const [r, g, b] = rgb.map(toLinear);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
    const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;

    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(a, bb), Math.atan2(bb, a)];
}

export const toLch = (hex: string): Lch => rgbToLch(parseHex(hex));

export function lchToRgb([lightness, chroma, hue]: Lch): Rgb {
    const linear = (strength: number) => {
        const a = strength * Math.cos(hue);
        const b = strength * Math.sin(hue);
        const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
        const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
        const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;

        return [
            4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
            -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
            -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
        ];
    };
    const outside = (values: number[]) => values.some((value) => value < -0.0005 || value > 1.0005);
    let values = linear(chroma);

    if (outside(values)) {
        // The strongest chroma the screen can show, so that neighboring tones stay smooth.
        let low = 0;
        let high = chroma;
        for (let step = 0; step < 18; step++) {
            const middle = (low + high) / 2;
            if (outside(linear(middle))) {
                high = middle;
            } else {
                low = middle;
            }
        }
        values = linear(low);
    }
    const [red, green, blue] = values.map(toByte);

    return [red, green, blue];
}

/** The color as `#rrggbb`. */
export const hexColor = (color: Lch) =>
    `#${lchToRgb(color)
        .map((channel) => channel.toString(16).padStart(2, '0'))
        .join('')}`;

export const cssColor = (color: Lch) => `rgb(${lchToRgb(color).join(' ')})`;

const luminance = (rgb: Rgb) => {
    const [r, g, b] = rgb.map(toLinear);

    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** The WCAG contrast ratio between two colors. */
export function contrast(first: Rgb, second: Rgb) {
    const [lighter, darker] = [luminance(first), luminance(second)].sort((a, b) => b - a);

    return (lighter + 0.05) / (darker + 0.05);
}

/** A color's darkest tone, its shade, itself, and its highlight. */
export function tones(hex: string) {
    const [l, c, h] = toLch(hex);
    // Yellows would turn green in the shade without leaning further towards red.
    const warm = h > 0.7 && h < 2.1;

    return {
        lo: [l * 0.5, c * 0.82, h - (warm ? 0.42 : -0.06)] as Lch,
        shade: [l * 0.78, c * 0.98, h - (warm ? 0.24 : -0.03)] as Lch,
        mid: [l, c, h] as Lch,
        hi: [l + (1 - l) * 0.42, c * 0.72, h + (warm ? 0.06 : 0)] as Lch,
    };
}

/** 1024 colors, from the artwork's darkest tone to its lightest. */
export function ramp(hex: string): Rgb[] {
    const { lo, shade, mid, hi } = tones(hex);
    const stops: [number, Lch][] = [
        [0, lo],
        [0.36, shade],
        [0.66, mid],
        [1, hi],
    ];

    return Array.from({ length: 1024 }, (_, index) => {
        const position = index / 1023;
        const next = Math.max(
            1,
            stops.findIndex(([stop]) => stop >= position),
        );
        const [from, start] = stops[next - 1];
        const [to, end] = stops[next];
        const share = (position - from) / (to - from);

        return lchToRgb(start.map((value, channel) => value + (end[channel] - value) * share) as unknown as Lch);
    });
}
