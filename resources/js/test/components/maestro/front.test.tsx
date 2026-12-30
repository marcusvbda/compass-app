import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Layer } from '@/components/maestro/Layer';
import { MaestroCharacter } from '@/components/maestro/MaestroCharacter';
import { recolor, recolorIris } from '@/components/maestro/tint';
import { artworkEyeColor, defaultEyeColor } from '@/lib/accent';
import { stubBrowser } from '../../support/dom';

beforeEach(() => stubBrowser());

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

const images = () => [...screen.getByTestId('maestro').querySelectorAll('img')].map((img) => img.getAttribute('src'));
const uses = (name: string) => images().some((source) => source?.includes(name));

describe('the character', () => {
    it('draws the ball with its hands and feet as layers of their own', () => {
        render(<MaestroCharacter />);

        for (const layer of ['body', 'arm-left', 'arm-right', 'foot-left', 'foot-right']) {
            expect(uses(layer)).toBe(true);
        }
    });

    it.each([
        ['fox', 'mascot-fox'],
        ['chameleon', 'mascot-chameleon'],
    ] as const)('draws the %s as one piece, with the eyes and lids in its color', (shape, asset) => {
        render(<MaestroCharacter conducts={false} shape={shape} />);

        expect(uses(asset)).toBe(true);
        expect(uses('body')).toBe(false);
        expect(uses('arm-left')).toBe(false);
        expect(uses('foot')).toBe(false);
        expect(document.querySelectorAll('[data-part="pupil"]')).toHaveLength(2);
        expect(document.querySelectorAll('canvas[data-part="lid"]')).toHaveLength(2);
    });

    it('keeps the artwork as drawn, and repaints only the irises in another eye color', () => {
        render(<MaestroCharacter conducts={false} eyeColor="#2380f5" />);
        const root = screen.getByTestId('maestro');

        expect(root.querySelectorAll('canvas')).toHaveLength(2);
        expect(root.querySelectorAll('canvas[data-part="pupil"][data-color="#2380f5"]')).toHaveLength(2);
        // The ball's lids are cut from its own fur, so they need no paint.
        expect(uses('ball-eyelid-left')).toBe(true);
        expect(uses('ball-eyelid-right')).toBe(true);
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

    it('shows the eyes as drawn in their own brown', () => {
        render(<MaestroCharacter conducts={false} eyeColor={artworkEyeColor} />);

        expect(screen.getByTestId('maestro').querySelector('canvas')).toBeNull();
    });

    it.each([
        ['ball', undefined],
        ['fox', { x: 0, y: 0, scale: 1, spread: 0 }],
    ] as const)('puts the eyes of the %s where it is told to', (shape, eyes) => {
        const moved = () =>
            document.querySelector<HTMLElement>('[data-part="leftEye"]')!.parentElement!.style.transform;
        const view = render(<MaestroCharacter conducts={false} shape={shape} />);
        const drawn = moved();
        view.unmount();

        render(
            <MaestroCharacter conducts={false} shape={shape} eyes={eyes ?? { x: 128, y: 0, scale: 1, spread: 0 }} />,
        );

        expect(moved()).not.toBe(drawn);
    });

    it('has green eyes unless told otherwise, on the sign-in too', () => {
        render(<MaestroCharacter />);
        const pupils = [...screen.getByTestId('maestro').querySelectorAll('canvas[data-part="pupil"]')];

        expect(pupils.map((pupil) => pupil.getAttribute('data-color'))).toEqual([defaultEyeColor, defaultEyeColor]);
    });

    it('moves the eyes apart by half the spread to each side', () => {
        const offsets = (spread: number) => {
            const view = render(
                <MaestroCharacter
                    conducts={false}
                    own={{ source: 'data:,', skin: '#00a040', eyes: { x: 0, y: 0, scale: 1, spread } }}
                />,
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
        const source = 'data:image/png;base64,x';
        const eyes = { x: 10, y: 20, scale: 0.5, spread: 0 };
        render(<MaestroCharacter conducts={false} own={{ source, skin: '#00a040', eyes }} />);

        expect(images()).toContain(source);
        expect(uses('body')).toBe(false);
        expect(uses('arm-left')).toBe(false);
        expect(uses('foot')).toBe(false);
        expect(document.querySelectorAll('[data-part="pupil"]')).toHaveLength(2);
        const lids = [...document.querySelectorAll('[data-part="lid"]')];
        expect(lids.map((lid) => lid.getAttribute('data-color'))).toEqual(['#00a040', '#00a040']);
    });
});

describe('recolor', () => {
    it('repaints opaque pixels and leaves transparent ones', () => {
        const pixels = new Uint8ClampedArray([255, 122, 26, 255, 255, 122, 26, 0]);

        recolor(pixels, '#2380f5', () => 0.5);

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
