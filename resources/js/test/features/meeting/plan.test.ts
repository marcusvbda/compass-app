import { describe, expect, it } from 'vitest';
import { branchPath, forkOf, onBranch } from '@/features/meeting/plan/branches';
import { placeLabels, placeOnBranch, stretchOf } from '@/features/meeting/plan/placeLabels';
import { line } from '../../support/meeting';

const [mark] = line().milestones;
const at = (place: number, path = '') => ({ ...mark!, key: `${place}${path}`, at: place, path });

describe('the labels of the line', () => {
    it('go below, then above, and then nowhere', () => {
        const label = 'Lista fechada';

        expect(
            placeLabels(
                [
                    { at: 0.5, label },
                    { at: 0.52, label },
                    { at: 0.54, label },
                    { at: 0.9, label },
                ],
                1200,
                [],
            ),
        ).toEqual(['below', 'above', null, 'below']);
    });

    it('leave the ends of the line to what is there', () => {
        const taken = [
            { ...stretchOf(0, 'Hoje', 1200), side: 'above' as const },
            { ...stretchOf(1, '26 de fevereiro', 1200), side: 'below' as const },
        ];

        expect(placeLabels([{ at: 0.99, label: 'No ar' }], 1200, taken)).toEqual(['above']);
        expect(placeLabels([{ at: 0.01, label: 'No ar' }], 1200, taken)).toEqual(['below']);
    });

    it('go to the side of a branch that has room', () => {
        expect(placeOnBranch(500, 'Pronta', 400, 900)).toBe('after');
        expect(placeOnBranch(850, 'Pronta', 400, 900)).toBe('before');
        expect(placeOnBranch(450, 'Pronta', 400, 500)).toBeNull();
    });
});

describe('a line that divides', () => {
    it('leaves from the last shared mark and comes back to the next', () => {
        const fork = forkOf([at(0.2), at(0.4), at(0.6, 'Loja'), at(0.7, 'Site'), at(0.9)]);

        expect(fork).toMatchObject({ from: 0.4, to: 0.9 });
        expect(fork?.branches.map(({ name, offset }) => [name, offset])).toEqual([
            ['Loja', -1],
            ['Site', 1],
        ]);
    });

    it('is a single one with fewer than two ways', () => {
        expect(forkOf([at(0.2), at(0.6, 'Loja')])).toBeNull();
    });

    it('keeps its marks off the curves', () => {
        expect(onBranch(10, 0, 300)).toBe(100);
        expect(onBranch(290, 0, 300)).toBe(200);
        expect(onBranch(150, 0, 300)).toBe(150);
        expect(branchPath(0, 300, 12, 44)).toMatch(/^M 0 44 .* 300 44$/);
    });
});
