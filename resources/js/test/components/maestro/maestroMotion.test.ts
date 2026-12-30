import { describe, expect, it } from 'vitest';
import { advance, computePose, gazeTowards, initialState, pupilOffsets } from '@/components/maestro/maestroMotion';
import { eyes } from '@/components/maestro/maestroRig';
// The strings the approved prototype (docs/design/login-reference.html) writes
// to each part's style, captured from it in a browser.
import prototypePoses from './prototypePoses.json';

const noBlinkRandom = () => 0.5;

/** Runs the state forward in 60 fps steps. */
function run(state = initialState(), seconds: number, random = noBlinkRandom) {
    const lids: number[] = [];
    for (let elapsed = 0; elapsed < seconds; elapsed += 1 / 60) {
        state = advance(state, 1 / 60, random);
        lids.push(state.lid);
    }

    return { state, lids };
}

describe('computePose', () => {
    it.each(prototypePoses)('matches the prototype at %j', ({ input, written }) => {
        const state = {
            ...initialState(),
            time: input.time,
            lean: input.lean ?? { x: 0, y: 0 },
            gaze: { x: 0, y: 0, w: 0, tx: 0, ty: 0, tw: 0, ...input.gaze },
            lid: input.lid ?? 0,
        };

        const pose = computePose(state, { energy: 'conducting', entering: !input.still, still: Boolean(input.still) });

        expect({
            'rig.transform': pose.rig,
            'rig.opacity': pose.opacity,
            'shadow.opacity': pose.opacity,
            'torso.transform': pose.torso,
            'shadow.transform': pose.shadow,
            'rightArm.transform': pose.rightArm,
            'baton.transform': pose.baton,
            'tip.opacity': pose.tipOpacity,
            'leftArm.transform': pose.leftArm,
            'leftFoot.transform': pose.leftFoot,
            'rightFoot.transform': pose.rightFoot,
            'pupil0.transform': pose.eyes[0].pupil,
            'lid0.transform': pose.eyes[0].lid,
            'pupil1.transform': pose.eyes[1].pupil,
            'lid1.transform': pose.eyes[1].lid,
        }).toEqual(written);
    });

    it('moves less when idle than when conducting', () => {
        const state = { ...initialState(), time: 4 };
        const angle = (energy: 'idle' | 'conducting') =>
            Math.abs(
                Number.parseFloat(
                    computePose(state, { energy, entering: false, still: false }).rightArm.slice('rotate('.length),
                ),
            );

        expect(angle('idle')).toBeGreaterThan(0);
        expect(angle('idle')).toBeLessThan(angle('conducting'));
    });
});

describe('eyes', () => {
    it('never push a pupil past the white, whatever the direction', () => {
        for (let step = 0; step < 16; step++) {
            const angle = (step / 16) * 2 * Math.PI;
            const offsets = pupilOffsets({ x: Math.cos(angle), y: Math.sin(angle) }, 1);

            offsets.forEach(([x, y], index) => {
                const [reachX, reachY] = eyes[index].reach;
                expect(Math.hypot(x / reachX, y / reachY)).toBeLessThanOrEqual(1 + Number.EPSILON * 4);
            });
        }
    });

    it('look towards the pointer, at full reach only when it is away from the face', () => {
        const character = { left: 0, top: 0, width: 100, height: 100 };

        expect(gazeTowards({ x: 1000, y: 43 }, character)).toEqual({ x: 1, y: 0 });
        expect(gazeTowards({ x: 42, y: 43 }, character)).toEqual({ x: 0, y: 0 });
    });
});

describe('advance', () => {
    it('does not change the state it is given', () => {
        const state = initialState();

        advance(state, 0.05);

        expect(state).toEqual(initialState());
    });

    it('blinks after 1.8 seconds, closing fully and opening again', () => {
        const before = run(initialState(), 1.75);
        expect(Math.max(...before.lids)).toBe(0);

        const during = run(before.state, 0.4);

        expect(Math.max(...during.lids)).toBe(1);
        expect(during.state.lid).toBe(0);
        expect(during.state.blink).toBeNull();
    });

    it('waits 2 to 6.2 seconds for the next blink, or follows at once', () => {
        const nextWait = (value: number) => {
            const { state } = run(initialState(), 2.2, () => value);

            return state.nextBlinkAt - 1.8;
        };

        expect(nextWait(0.18)).toBeGreaterThan(2);
        expect(nextWait(0.999)).toBeLessThan(6.6);
        expect(nextWait(0.1)).toBeLessThan(0.5);
    });

    it('eases the eyes and the body towards the pointer', () => {
        const state = initialState();
        state.gaze = { ...state.gaze, tx: 1, tw: 1 };

        const soon = run(state, 0.1).state;
        const later = run(state, 3).state;

        expect(soon.gaze.x).toBeGreaterThan(0);
        expect(soon.gaze.x).toBeLessThan(1);
        expect(later.gaze.x).toBeCloseTo(1, 3);
        expect(later.lean.x).toBeCloseTo(1, 3);
    });
});
