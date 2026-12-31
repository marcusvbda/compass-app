import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppLayout } from '@/layouts/app/AppLayout';
import { accentTokens, accentWave, defaultAccent, ink, panel, white } from '@/lib/accent';
import { contrast, parseHex, type Rgb, tones } from '@/lib/color';
import { renderPage } from '../support/app';
import { shared } from '../support/inertia';

vi.mock('@inertiajs/react', async () => (await import('../support/inertia')).inertia);

const stylesheet = readFileSync('resources/css/tokens.css', 'utf8');
const token = (name: string) => parseHex(new RegExp(`--color-${name}: (#[0-9a-f]{6});`).exec(stylesheet)![1]);
const channels = (css: string) => css.match(/\d+/g)!.map(Number) as unknown as Rgb;
const brand = () => document.documentElement.style.getPropertyValue('--color-brand');

afterEach(() => {
    shared.workspace = null;
});

describe('the accent', () => {
    it('computes with the same colors as the style sheet', () => {
        expect(ink).toEqual(token('ink'));
        expect(panel).toEqual(token('panel-raised'));
        expect(parseHex(defaultAccent)).toEqual(token('brand'));
        expect(parseHex(defaultAccent)).toEqual(token('mark'));
    });

    it('leaves the theme alone by default', () => {
        expect(accentTokens(defaultAccent)).toEqual({});
        expect(accentTokens(defaultAccent.toUpperCase())).toEqual({});
    });

    it.each(['#000000', '#ffffff', '#1a237e', '#8a3df0', '#2380f5', '#17b765', '#ffc21a', '#f0479b', '#808080'])(
        'stays readable with %s',
        (accent) => {
            const tokens = accentTokens(accent);
            const fill = channels(tokens['--color-brand-strong']);
            const onFill = tokens['--color-on-brand'] === 'var(--color-ink)' ? ink : white;

            // Text and lines on the panel, and text on a filled button.
            expect(contrast(channels(tokens['--color-brand']), panel)).toBeGreaterThanOrEqual(4.5);
            expect(contrast(fill, onFill)).toBeGreaterThanOrEqual(4.5);
        },
    );

    it('colors a wave from a deep tone to a pale one, with the accent itself in it', () => {
        const wave = accentWave('#2380f5');
        const light = wave.map((color) => contrast(parseHex(color), [0, 0, 0]));

        expect(wave).toHaveLength(4);
        expect(wave[1]).toBe('#2380f5');
        expect(light).toEqual([...light].sort((a, b) => a - b));
    });

    it('never replaces the color of the product mark', () => {
        expect(Object.keys(accentTokens('#8a3df0'))).not.toContain('--color-mark');
    });

    it('gives a color a darker shade and a lighter highlight', () => {
        const { lo, shade, mid, hi } = tones('#2380f5');

        expect([lo[0], shade[0], mid[0], hi[0]]).toEqual([lo[0], shade[0], mid[0], hi[0]].sort((a, b) => a - b));
    });
});

describe('AppLayout', () => {
    it('keeps the orange theme for a workspace without an accent', () => {
        renderPage(<AppLayout>{null}</AppLayout>);

        expect(brand()).toBe('');
    });

    it('paints the application with the workspace accent, and undoes it on leaving', () => {
        shared.workspace = { id: 1, name: 'One', role: 'owner', accentColor: '#8a3df0' };
        const { unmount } = renderPage(<AppLayout>{null}</AppLayout>);

        expect(brand()).toMatch(/^rgb\(/);
        unmount();
        expect(brand()).toBe('');
    });
});
