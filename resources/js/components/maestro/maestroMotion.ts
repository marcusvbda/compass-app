/**
 * The character's movement as pure functions: time and gaze in, styles out.
 * The math and its constants are the approved prototype's.
 */
import { canvas, eyes } from '@/components/maestro/maestroRig';

export type Energy = 'idle' | 'conducting';

const energies: Record<Energy, number> = { idle: 0.3, conducting: 1 };

export interface Point {
    x: number;
    y: number;
}

export interface MotionState {
    /** Seconds since the character appeared, not counting pauses. */
    time: number;
    /** Where the eyes look (x, y) and how much (w), with the values they ease towards. */
    gaze: Point & { w: number; tx: number; ty: number; tw: number };
    lean: Point;
    /** 0 open, 1 closed. */
    lid: number;
    nextBlinkAt: number;
    /** Seconds into the current blink, or null between blinks. */
    blink: number | null;
}

export function initialState(): MotionState {
    return {
        time: 0,
        gaze: { x: 0, y: 0, w: 0, tx: 0, ty: 0, tw: 0 },
        lean: { x: 0, y: 0 },
        lid: 0,
        nextBlinkAt: 1.8,
        blink: null,
    };
}

function blink(state: MotionState, dt: number, random: () => number) {
    const { time, lid, nextBlinkAt } = state;

    if (state.blink === null && time < nextBlinkAt) {
        return { blink: null, lid, nextBlinkAt };
    }

    const t = (state.blink ?? 0) + dt;

    if (t > 0.26) {
        // One blink in about five is followed at once by another.
        const wait = random() < 0.18 ? 0.12 : 2 + random() * 4.2;

        return { blink: null, lid: 0, nextBlinkAt: time + wait };
    }

    const closed = t < 0.08 ? t / 0.08 : t < 0.12 ? 1 : Math.max(0, 1 - (t - 0.12) / 0.14);

    return { blink: t, lid: closed, nextBlinkAt };
}

/** The state `dt` seconds later. */
export function advance(state: MotionState, dt: number, random: () => number = Math.random): MotionState {
    const time = state.time + dt;
    const ease = (rate: number) => 1 - Math.exp(-dt * rate);
    const { gaze, lean } = state;
    const x = gaze.x + (gaze.tx - gaze.x) * ease(11);
    const y = gaze.y + (gaze.ty - gaze.y) * ease(11);
    const w = gaze.w + (gaze.tw - gaze.w) * ease(gaze.tw ? 9 : 2.6);

    return {
        time,
        gaze: { ...gaze, x, y, w },
        lean: { x: lean.x + (x * w - lean.x) * ease(4), y: lean.y + (y * w - lean.y) * ease(4) },
        ...blink({ ...state, time }, dt, random),
    };
}

/** The direction from the character's face to a pointer, at most one unit long. */
export function gazeTowards(pointer: Point, character: { left: number; top: number; width: number; height: number }) {
    const dx = pointer.x - (character.left + character.width * 0.42);
    const dy = pointer.y - (character.top + character.height * 0.43);
    const distance = Math.hypot(dx, dy) || 1;
    const pull = Math.min(1, distance / (character.width * 0.45));

    return { x: (dx / distance) * pull, y: (dy / distance) * pull };
}

/** Where each pupil is, in canvas pixels from the middle of its eye. */
export function pupilOffsets(gaze: Point, weight: number) {
    return eyes.map(({ rest, reach }) => [
        rest[0] * (1 - weight) + gaze.x * reach[0] * weight,
        rest[1] * (1 - weight) + gaze.y * reach[1] * weight,
    ]);
}

interface PoseOptions {
    energy: Energy;
    /** Whether the character is still arriving. */
    entering: boolean;
    /** Reduced motion: one pose, eyes forward. */
    still: boolean;
}

const move = (x: number, y: number) =>
    `translate(${((x / canvas.width) * 100).toFixed(3)}%,${((y / canvas.height) * 100).toFixed(3)}%)`;

const turn = (degrees: number) => `rotate(${degrees.toFixed(3)}deg)`;

/** The forearm's path: the second harmonic makes the beat feel conducted. */
const swing = (beat: number) => 0.72 * Math.sin(beat) + 0.34 * Math.sin(2 * beat + 0.7);

/** The styles of every part at the given state. */
export function computePose(state: MotionState, { energy, entering, still }: PoseOptions) {
    const t = still ? 0 : state.time;

    // A damped spring from 1 to 0, evaluated directly so it plays exactly once.
    let enter = 0;
    let opacity = 1;
    if (entering && t < 2.6) {
        enter = Math.exp(-4.6 * t) * (Math.cos(6.2 * t) + 0.74 * Math.sin(6.2 * t));
        opacity = Math.min(1, t / 0.3);
    }

    const live = still ? 0 : entering ? Math.min(1, Math.max(0, (t - 0.45) / 0.9)) : 1;
    const strength = energies[energy] * live;
    const beat = (t * 2 * Math.PI) / 2.3; // one two-beat bar every 2.3 s
    const bob = Math.sin(beat - 0.5) * strength;
    const breath = Math.sin(t * 1.9) * live;
    const lean = still ? { x: 0, y: 0 } : state.lean;
    const weight = still ? 0 : state.gaze.w;

    const rigTurn = -9 * enter + 1.1 * Math.sin(beat * 0.5) * strength + 3.6 * lean.x;
    const offsets = pupilOffsets(state.gaze, weight);

    return {
        opacity: String(opacity),
        rig: `${move(-330 * enter, 250 * enter - 9 * bob)} ${turn(rigTurn)} scale(${(1 - 0.2 * enter).toFixed(4)})`,
        torso: `${move(20 * lean.x, 13 * lean.y)} scale(${(1 - 0.006 * breath).toFixed(4)},${(1 + 0.011 * breath + 0.006 * bob).toFixed(4)})`,
        shadow: `${move((-330 * enter) / 0.59, 0)} scale(${(1 - 0.05 * bob - 0.3 * Math.abs(enter)).toFixed(4)})`,
        // The forearm leads and the baton follows: that lag is what reads as conducting.
        rightArm: turn(swing(beat) * 10 * strength),
        baton: turn(swing(beat - 0.55) * 13 * strength),
        tipOpacity: (0.62 + 0.38 * Math.abs(Math.cos(beat - 0.4)) * strength).toFixed(3),
        leftArm: turn(4.5 * Math.sin(beat - 0.9) * strength),
        leftFoot: turn(1.6 * Math.sin(beat - 1.3) * strength),
        rightFoot: turn(-1.6 * Math.sin(beat - 1.1) * strength),
        eyes: eyes.map(({ rest, size }, index) => ({
            pupil: `translate(${(((offsets[index][0] - rest[0]) / size[0]) * 100).toFixed(2)}%,${(((offsets[index][1] - rest[1]) / size[1]) * 100).toFixed(2)}%)`,
            lid: `translateY(${(((still ? 0 : state.lid) - 1) * 100).toFixed(2)}%)`,
        })),
    };
}

export type Pose = ReturnType<typeof computePose>;
