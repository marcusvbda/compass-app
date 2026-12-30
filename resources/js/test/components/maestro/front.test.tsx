import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MaestroCharacter } from '@/components/maestro/MaestroCharacter';
import { advance, computePose, initialState, moods, winkSeconds } from '@/components/maestro/maestroMotion';
import { recolor } from '@/components/maestro/tint';
import { defaultAccent } from '@/lib/accent';
import { stubBrowser } from '../../support/dom';

beforeEach(() => stubBrowser());

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

const images = () => [...screen.getByTestId('maestro').querySelectorAll('img')].map((img) => img.getAttribute('src'));
const uses = (name: string) => images().some((source) => source?.includes(name));

describe('the front view', () => {
    it('has no baton', () => {
        render(<MaestroCharacter baton={false} />);

        expect(uses('baton')).toBe(false);
        expect(uses('arm-right')).toBe(false);
    });

    it('keeps the baton where it is not asked to leave it', () => {
        render(<MaestroCharacter />);

        expect(uses('baton')).toBe(true);
    });

    // The painted rims would show beside the eyes, which the front view moves.
    it('takes the ball without the painted rims, and the sign-in keeps them', () => {
        const front = render(<MaestroCharacter baton={false} />);
        expect(uses('body-front')).toBe(true);
        front.unmount();

        render(<MaestroCharacter />);
        expect(uses('body-front')).toBe(false);
        expect(uses('body')).toBe(true);
    });

    it.each([
        ['triangle', 'body-triangle'],
        ['square', 'body-square'],
    ] as const)('draws the %s body', (shape, asset) => {
        render(<MaestroCharacter baton={false} shape={shape} />);

        expect(uses(asset)).toBe(true);
    });

    it('repaints the body, limbs and eyelids in another color, but not the eyes', () => {
        render(<MaestroCharacter baton={false} color="#2380f5" />);
        const root = screen.getByTestId('maestro');

        // Body, two arms, two feet, two eyelids.
        expect(root.querySelectorAll('canvas[data-color="#2380f5"]')).toHaveLength(7);
        expect(uses('pupil-left')).toBe(true);
    });

    it('shows the artwork as drawn in its own orange', () => {
        render(<MaestroCharacter baton={false} color={defaultAccent} />);

        expect(screen.getByTestId('maestro').querySelector('canvas')).toBeNull();
    });

    it('stands an own drawing in for the body, with the eyes and without limbs', () => {
        const source = 'data:image/svg+xml,x';
        render(<MaestroCharacter baton={false} own={{ source, eyes: { x: 10, y: 20, scale: 0.5 } }} />);

        expect(images()).toContain(source);
        expect(uses('body')).toBe(false);
        expect(uses('arm-left')).toBe(false);
        expect(uses('foot')).toBe(false);
        expect(uses('pupil-right')).toBe(true);
    });
});

describe('the tones of voice', () => {
    const pose = (mood: keyof typeof moods, state = initialState()) =>
        computePose(state, { expression: moods[mood], entering: false, still: false, baton: false });

    it('half closes the eyes when serious and opens them when light', () => {
        expect(pose('serious').eyes[0].lid).toBe('translateY(-70.00%)');
        expect(pose('light').eyes[0].lid).toBe('translateY(-100.00%)');
    });

    it('raises both hands when playful', () => {
        expect(pose('playful').leftArm).not.toBe(pose('light').leftArm);
        expect(pose('playful').rightArm).not.toBe(pose('light').rightArm);
    });

    it('winks only the right eye, and only for a moment', () => {
        const winking = { ...initialState(), wink: winkSeconds / 2 };

        expect(pose('light', winking).eyes.map((eye) => eye.lid)).toEqual([
            'translateY(-100.00%)',
            'translateY(0.00%)',
        ]);
        expect(advance(winking, winkSeconds, 1).wink).toBe(0);
    });
});

describe('recolor', () => {
    it('repaints opaque pixels and leaves transparent ones', () => {
        const pixels = new Uint8ClampedArray([255, 122, 26, 255, 255, 122, 26, 0]);

        recolor(pixels, '#2380f5', pixels, () => 0.5);

        expect(pixels[2]).toBeGreaterThan(pixels[0]);
        expect(Array.from(pixels.slice(4))).toEqual([255, 122, 26, 0]);
    });
});
