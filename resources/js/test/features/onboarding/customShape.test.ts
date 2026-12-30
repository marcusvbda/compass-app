import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { browserCanvas, inspect, maxBytes, readCustomShape } from '@/features/onboarding/customShape';

const colors: Record<string, number[]> = {
    '.': [0, 0, 0, 0],
    // Left over around a cut-out.
    ',': [255, 0, 0, 6],
    g: [0, 160, 64, 255],
    w: [255, 255, 255, 255],
};

/** An image from rows of letters, one per pixel. */
const image = (...rows: string[]) =>
    ({
        width: rows[0].length,
        height: rows.length,
        data: new Uint8ClampedArray(Array.from(rows.join(''), (letter) => colors[letter]).flat()),
    }) as ImageData;

const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

const file = (bytes: number[] = signature, name = 'mascot.png', type = 'image/png') =>
    new File([new Uint8Array(bytes)], name, { type });

const canvas = (pixels: ImageData) => ({
    read: vi.fn<typeof browserCanvas.read>().mockResolvedValue(pixels),
    write: vi.fn<typeof browserCanvas.write>().mockReturnValue('data:image/png;base64,bWluZQ=='),
});

describe('inspecting a drawing', () => {
    it('leaves the empty margins out and takes the color there is most of', () => {
        expect(inspect(image(',....', '.gg..', '.gw..', '.....'))).toEqual({
            area: [1, 1, 2, 2],
            skin: '#00a040',
        });
    });

    it('accepts a drawing that reaches some of the corners', () => {
        expect(inspect(image('gg', 'g.'))).toHaveProperty('area', [0, 0, 2, 2]);
    });

    it('refuses a painted background and an image with nothing to show', () => {
        expect(inspect(image('www', 'wgw', 'www'))).toEqual({ error: 'background' });
        expect(inspect(image('..', ',.'))).toEqual({ error: 'empty' });
    });
});

describe('an own mascot', () => {
    it('offers an example the upload takes: a PNG with transparency, within the limit', () => {
        const example = readFileSync('public/maestro-template-cat.png');

        expect(Array.from(example.subarray(0, 8))).toEqual(signature);
        // The header's color type: 6 is red, green, blue, and alpha.
        expect(example[25]).toBe(6);
        expect(example.length).toBeLessThanOrEqual(maxBytes);
    });

    it('keeps a new image of only what shows', async () => {
        const fake = canvas(image('...', '.g.', '...'));

        expect(await readCustomShape(file(), fake)).toEqual({
            image: 'data:image/png;base64,bWluZQ==',
            skin: '#00a040',
            width: 1,
            height: 1,
        });
        expect(fake.write).toHaveBeenCalledWith(expect.anything(), [1, 1, 1, 1]);
    });

    it('knows a PNG by its content, not by its name', async () => {
        const fake = canvas(image('.g', 'gg'));
        const jpeg = file([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
        const svg = file(Array.from('<svg></svg>', (letter) => letter.charCodeAt(0)));

        expect(await readCustomShape(jpeg, fake)).toEqual({ error: 'type' });
        expect(await readCustomShape(svg, fake)).toEqual({ error: 'type' });
        expect(fake.read).not.toHaveBeenCalled();
        expect(await readCustomShape(file(signature, 'mascot', ''), fake)).toHaveProperty('image');
    });

    it('refuses a large file before reading it, and one that cannot be decoded', async () => {
        const fake = canvas(image('.g', 'gg'));
        const large = file([...signature, ...Array.from({ length: maxBytes }, () => 0)]);

        expect(await readCustomShape(large, fake)).toEqual({ error: 'size' });
        expect(fake.read).not.toHaveBeenCalled();

        fake.read.mockRejectedValue(new Error('broken'));
        expect(await readCustomShape(file(), fake)).toEqual({ error: 'invalid' });
    });
});
