import { describe, expect, it } from 'vitest';
import { eyeRange, movedEyes, startingEyes } from '@/features/onboarding/eyePlacement';

describe('startingEyes', () => {
    it('puts them near the top of a tall drawing', () => {
        expect(startingEyes(900, 1000)).toEqual({ x: 0, y: 5, scale: 1, spread: 0 });
    });

    it('brings them down to a wide drawing, which stands short on the floor', () => {
        expect(startingEyes(1000, 660).y).toBeGreaterThan(150);
    });

    it('keeps them within what the sliders reach', () => {
        expect(startingEyes(1000, 100).y).toBe(eyeRange.y[1]);
    });
});

describe('movedEyes', () => {
    it('stops at the limits', () => {
        const moved = movedEyes({ x: 0, y: 0, scale: 1, spread: 0 }, { x: 9000, scale: 0 });

        expect(moved).toEqual({ x: eyeRange.x[1], y: 0, scale: eyeRange.scale[0], spread: 0 });
    });
});
