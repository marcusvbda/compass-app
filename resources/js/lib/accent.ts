import { useLayoutEffect, useRef } from 'react';
import { contrast, cssColor, hexColor, lchToRgb, type Lch, type Rgb, toLch, tones } from '@/lib/color';

/** The theme's own accent: `--color-brand` in tokens.css. */
export const defaultAccent = '#ff7a1a';

/** The brown the eyes' artwork is painted in. Any other color is painted over it. */
export const artworkEyeColor = '#7a3b1e';
/** The maestro's eyes until a person chooses others. */
export const defaultEyeColor = '#17b765';

// `--color-ink` and `--color-panel-raised` in tokens.css, as channels.
export const ink: Rgb = [14, 14, 16];
export const panel: Rgb = [23, 23, 25];
export const white: Rgb = [255, 255, 255];

/** Which of the two text colors reads better on a color. */
export const readsBetterInInk = (color: Rgb) => contrast(color, ink) > contrast(color, white);

/**
 * The tokens an accent replaces, or none for the default, which the style sheet
 * already paints.
 */
export function accentTokens(accent: string): Record<string, string> {
    if (accent.toLowerCase() === defaultAccent) {
        return {};
    }

    const [l, c, h] = toLch(accent);
    const fill: Lch = [l, c, h];
    // As text and thin lines it must be readable on the dark panel, so a dark choice gets lighter there.
    let bright = l;
    while (bright < 0.95 && contrast(lchToRgb([bright, c, h]), panel) < 4.8) {
        bright += 0.01;
    }
    const tone = (lightness: number, strength = 1) => cssColor([lightness, c * strength, h]);
    const onFill = contrast(lchToRgb(fill), ink) >= contrast(lchToRgb(fill), white) ? 'ink' : 'light';

    return {
        '--color-brand': tone(bright),
        '--color-brand-strong': cssColor(fill),
        '--color-on-brand': `var(--color-${onFill})`,
        '--art-glow': tone(0.44, 0.85),
        '--art-glow-deep': tone(0.31, 0.7),
        '--art-highlight': tone(Math.max(0.76, bright), 0.85),
        '--art-thread': tone(Math.max(0.7, bright)),
        '--art-floor': tone(0.5, 0.95),
        '--art-floor-deep': tone(0.37, 0.8),
        '--art-shadow': tone(0.12, 0.3),
        '--art-shadow-edge': tone(0.18, 0.4),
    };
}

/** The accent as the four colors of a wave, from its back to its front: deep, vivid, light, and pale. */
export function accentWave(accent: string) {
    const { shade, mid, hi } = tones(accent);
    const pale: Lch = [0.95, mid[1] * 0.25, mid[2]];

    return [shade, mid, hi, pale].map(hexColor);
}

/** Who asked for an accent. A page's, which may be a preview, stands over the frame's. */
const asked: { frame?: string; page?: string } = {};
let painted: string[] = [];

function paint() {
    const root = document.documentElement;
    for (const name of painted) {
        root.style.removeProperty(name);
    }
    const tokens = Object.entries(accentTokens(asked.page ?? asked.frame ?? defaultAccent));
    for (const [name, value] of tokens) {
        root.style.setProperty(name, value);
    }
    painted = tokens.map(([name]) => name);
}

/** Themes the whole page with an accent while the caller is mounted. */
export function useAccent(accent: string | null | undefined, as: keyof typeof asked = 'page') {
    const mounted = useRef(false);

    // A layout effect: whatever paints from the tokens in a passive effect sees the new ones.
    useLayoutEffect(() => {
        const root = document.documentElement;
        // A page arriving must not fade in from the default orange: a chosen color may fade.
        const arriving = !mounted.current;
        mounted.current = true;
        root.toggleAttribute('data-accent-arriving', arriving);

        asked[as] = accent || defaultAccent;
        paint();
        if (arriving) {
            // Styles are computed now, while nothing may animate.
            // A call, which a minifier cannot drop as it does an unused property read.
            root.getBoundingClientRect();
            root.removeAttribute('data-accent-arriving');
        }

        return () => {
            delete asked[as];
            paint();
        };
    }, [accent, as]);
}
