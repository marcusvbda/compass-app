import { describe, expect, it } from 'vitest';
import { type PlacedName, placeNames } from '@/features/projects/list/placeNames';

const wide = { below: 600, above: 600 };
const overlap = (names: PlacedName[]) =>
    names.some((one, index) =>
        names
            .slice(index + 1)
            .some(
                (other) =>
                    one.side === other.side && one.left < other.left + other.width && other.left < one.left + one.width,
            ),
    );

describe('placeNames', () => {
    it('puts one below its mark and the next above', () => {
        const names = placeNames(
            [
                { name: 'Textos', x: 100 },
                { name: 'Fotos', x: 130 },
                { name: 'Revisão', x: 300 },
            ],
            wide,
        );

        expect(names.map(({ side }) => side)).toEqual(['below', 'above', 'below']);
        expect(names[0].left + names[0].width / 2).toBeCloseTo(100, 0);
        expect(overlap(names)).toBe(false);
    });

    it('keeps a name inside, next to its mark', () => {
        const [first] = placeNames([{ name: 'Tradução revisada', x: 12 }], wide);
        const [last] = placeNames([{ name: 'Tradução revisada', x: 590 }], wide);

        expect(first.left).toBe(0);
        expect(last.left + last.width).toBe(600);
    });

    it('names only the next one when they would touch', () => {
        const close = [10, 20, 30, 40].map((x) => ({ name: 'Páginas prontas', x }));

        expect(placeNames(close, wide)).toEqual([
            { name: 'Páginas prontas', side: 'below', left: 0, width: expect.any(Number) },
        ]);
    });

    it('never goes over the day of the delivery', () => {
        const names = placeNames(
            [
                { name: 'Textos', x: 60 },
                { name: 'Páginas prontas', x: 170 },
            ],
            { below: 600, above: 190 },
        );

        expect(names[1].left + names[1].width).toBeLessThanOrEqual(190);
    });

    it('cuts a name longer than the line', () => {
        expect(placeNames([{ name: 'x'.repeat(200), x: 50 }], { below: 300, above: 300 })).toEqual([
            { name: 'x'.repeat(200), side: 'below', left: 0, width: 300 },
        ]);
    });
});
