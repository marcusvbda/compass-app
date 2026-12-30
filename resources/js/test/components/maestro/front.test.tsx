import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Layer } from '@/components/maestro/Layer';
import { MaestroCharacter } from '@/components/maestro/MaestroCharacter';
import { recolor, recolorIris } from '@/components/maestro/tint';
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

    // From the Vite dev server, an image asked for without CORS taints the canvas.
    it('asks for the artwork to repaint in a way that lets its pixels be read', () => {
        const requested: (string | null)[] = [];
        vi.stubGlobal(
            'Image',
            class {
                crossOrigin: string | null = null;
                set src(_source: string) {
                    requested.push(this.crossOrigin);
                }
            },
        );

        render(<Layer source="/not-loaded-yet.webp" color="#2380f5" style={{}} width={1} height={1} />);

        expect(requested).toEqual(['anonymous']);
    });

    it('shows the artwork as drawn in its own orange', () => {
        render(<MaestroCharacter baton={false} color={defaultAccent} />);

        expect(screen.getByTestId('maestro').querySelector('canvas')).toBeNull();
    });

    it('moves the eyes apart by half the spread to each side', () => {
        const offsets = (spread: number) => {
            const view = render(
                <MaestroCharacter baton={false} own={{ source: 'data:,', eyes: { x: 0, y: 0, scale: 1, spread } }} />,
            );
            const read = ['leftEye', 'rightEye'].map((part) => {
                const joint = view.container.querySelector<HTMLElement>(`[data-part="${part}"]`)!;

                return Number.parseFloat(joint.style.transform.slice('translate('.length));
            });
            view.unmount();

            return read;
        };
        const [left, right] = offsets(0);
        const [apartLeft, apartRight] = offsets(128);

        // 64 of the canvas's 1280 pixels are 5% of it.
        expect(apartLeft).toBeCloseTo(left - 5);
        expect(apartRight).toBeCloseTo(right + 5);
    });

    it('stands an own drawing in for the body, with the eyes and without limbs', () => {
        const source = 'data:image/svg+xml,x';
        render(<MaestroCharacter baton={false} own={{ source, eyes: { x: 10, y: 20, scale: 0.5, spread: 0 } }} />);

        expect(images()).toContain(source);
        expect(uses('body')).toBe(false);
        expect(uses('arm-left')).toBe(false);
        expect(uses('foot')).toBe(false);
        expect(uses('pupil-right')).toBe(true);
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

describe('recolorIris', () => {
    const painted = (...rgb: [number, number, number]) => {
        const pixels = new Uint8ClampedArray([...rgb, 255]);
        recolorIris(pixels, '#2380f5');

        return Array.from(pixels.slice(0, 3));
    };

    it('turns the brown of the iris into the chosen color', () => {
        const [red, , blue] = painted(122, 59, 30);

        expect(blue).toBeGreaterThan(red + 100);
    });

    it('leaves the pupil dark and the glint white', () => {
        expect(Math.max(...painted(30, 8, 4))).toBeLessThan(45);
        expect(Math.min(...painted(248, 244, 242))).toBeGreaterThan(225);
    });

    it('leaves transparent pixels alone', () => {
        const pixels = new Uint8ClampedArray([122, 59, 30, 0]);

        recolorIris(pixels, '#2380f5');

        expect(Array.from(pixels)).toEqual([122, 59, 30, 0]);
    });
});
