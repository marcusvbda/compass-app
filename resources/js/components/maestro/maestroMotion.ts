/**
 * The character's movement as pure functions: time and gaze in, styles out.
 * The math and its constants are the approved prototype's.
 */
import { canvas, eyes } from '@/components/maestro/maestroRig';

/** How the character holds itself. Angles are degrees, added to the movement. */
export interface Expression {
    /** How wide the conducting is, and how fast. 1 is the prototype's. */
    energy: number;
    tempo: number;
    /** How far the eyes stay closed: 0 open, 1 closed. */
    lid: number;
    /** Where the eyes rest (x, y), and how much (w), while there is no pointer to follow. */
    lookX: number;
    lookY: number;
    lookW: number;
    tilt: number;
    rightArm: number;
    baton: number;
    leftArm: number;
}

const conducting: Expression = {
    energy: 1,
    tempo: 1,
    lid: 0,
    lookX: 0,
    lookY: 0,
    lookW: 0,
    tilt: 0,
    rightArm: 0,
    baton: 0,
    leftArm: 0,
};

const expression = (changes: Partial<Expression>): Expression => ({ ...conducting, ...changes });

export const moods = {
    conducting,
    /** Glad to start: faster, wider, looking at the form. */
    eager: expression({ energy: 1.35, tempo: 1.35, lookX: 0.9, lookW: 1, tilt: -5, leftArm: -28 }),
    /** Head to one side, eyes up, baton down. */
    pensive: expression({
        energy: 0.25,
        tempo: 0.7,
        lid: 0.2,
        lookX: -0.55,
        lookY: -0.9,
        lookW: 1,
        tilt: -9,
        rightArm: 14,
        baton: 32,
    }),
    /** Still and watching the form. */
    attentive: expression({ energy: 0.35, lookX: 1, lookY: 0.1, lookW: 1, tilt: 6, baton: 12 }),
    /** Baton and hand up, bouncing. */
    cheerful: expression({ energy: 1.7, tempo: 1.6, lookY: -0.6, lookW: 1, rightArm: -16, baton: -10, leftArm: -42 }),
    /** Heavy eyelids, eyes down, baton dropped. */
    downcast: expression({
        energy: 0.15,
        tempo: 0.5,
        lid: 0.18,
        lookY: 1,
        lookW: 1,
        tilt: 10,
        rightArm: 22,
        baton: 34,
        leftArm: 14,
    }),
    // The tones of voice of the onboarding. They have no baton.
    /** Heavy eyelids, little movement. */
    serious: expression({ energy: 0.18, tempo: 0.6, lid: 0.3, leftArm: -6, rightArm: 6 }),
    light: expression({ energy: 0.8, leftArm: 8, rightArm: -8 }),
    /** Both hands up, bouncing, with a wink. */
    playful: expression({ energy: 1.7, tempo: 1.6, leftArm: 46, rightArm: -46 }),
} satisfies Record<string, Expression>;

/** How long a wink takes, in seconds. */
export const winkSeconds = 0.55;

export type Mood = keyof typeof moods;

/** The expression `dt` seconds later, on its way to another. */
export function easeExpression(from: Expression, to: Expression, dt: number): Expression {
    const step = 1 - Math.exp(-dt * 6);
    const next = { ...from };

    for (const key of Object.keys(to) as (keyof Expression)[]) {
        next[key] = from[key] + (to[key] - from[key]) * step;
    }

    return next;
}

export interface Point {
    x: number;
    y: number;
}

export interface MotionState {
    /** Seconds since the character appeared, not counting pauses. */
    time: number;
    /** The conducting's phase, in radians. */
    beat: number;
    /** Where the eyes look (x, y) and how much (w), with the values they ease towards. */
    gaze: Point & { w: number; tx: number; ty: number; tw: number };
    lean: Point;
    /** 0 open, 1 closed. */
    lid: number;
    nextBlinkAt: number;
    /** Seconds into the current blink, or null between blinks. */
    blink: number | null;
    /** Seconds left of a wink of the right eye. */
    wink: number;
}

export function initialState(): MotionState {
    return {
        time: 0,
        beat: 0,
        gaze: { x: 0, y: 0, w: 0, tx: 0, ty: 0, tw: 0 },
        lean: { x: 0, y: 0 },
        lid: 0,
        nextBlinkAt: 1.8,
        blink: null,
        wink: 0,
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

/** The state `dt` seconds later, conducting at `tempo`. */
export function advance(
    state: MotionState,
    dt: number,
    tempo: number,
    random: () => number = Math.random,
): MotionState {
    const time = state.time + dt;
    const ease = (rate: number) => 1 - Math.exp(-dt * rate);
    const { gaze, lean } = state;
    const x = gaze.x + (gaze.tx - gaze.x) * ease(11);
    const y = gaze.y + (gaze.ty - gaze.y) * ease(11);
    const w = gaze.w + (gaze.tw - gaze.w) * ease(gaze.tw ? 9 : 2.6);

    return {
        time,
        // Added up step by step: `time * tempo` would leap whenever the tempo changes.
        beat: state.beat + ((dt * 2 * Math.PI) / 2.3) * tempo, // one two-beat bar every 2.3 s
        gaze: { ...gaze, x, y, w },
        lean: { x: lean.x + (x * w - lean.x) * ease(4), y: lean.y + (y * w - lean.y) * ease(4) },
        ...blink({ ...state, time }, dt, random),
        wink: Math.max(0, state.wink - dt),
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
    expression?: Expression;
    /** Whether the character is still arriving. */
    entering: boolean;
    /** Reduced motion: one pose, eyes forward. */
    still: boolean;
    /** Whether the right arm conducts. Without the baton it moves as the left one does. */
    baton?: boolean;
}

const move = (x: number, y: number) =>
    `translate(${((x / canvas.width) * 100).toFixed(3)}%,${((y / canvas.height) * 100).toFixed(3)}%)`;

const turn = (degrees: number) => `rotate(${degrees.toFixed(3)}deg)`;

/** The forearm's path: the second harmonic makes the beat feel conducted. */
const swing = (beat: number) => 0.72 * Math.sin(beat) + 0.34 * Math.sin(2 * beat + 0.7);

/** The styles of every part at the given state. */
export function computePose(
    state: MotionState,
    { expression = conducting, entering, still, baton = true }: PoseOptions,
) {
    const t = still ? 0 : state.time;

    // A damped spring from 1 to 0, evaluated directly so it plays exactly once.
    let enter = 0;
    let opacity = 1;
    if (entering && t < 2.6) {
        enter = Math.exp(-4.6 * t) * (Math.cos(6.2 * t) + 0.74 * Math.sin(6.2 * t));
        opacity = Math.min(1, t / 0.3);
    }

    const live = still ? 0 : entering ? Math.min(1, Math.max(0, (t - 0.45) / 0.9)) : 1;
    const strength = expression.energy * live;
    const beat = still ? 0 : state.beat;
    const bob = Math.sin(beat - 0.5) * strength;
    const breath = Math.sin(t * 1.9) * live;
    const lean = still ? { x: 0, y: 0 } : state.lean;
    const weight = still ? 0 : state.gaze.w;

    const rigTurn = -9 * enter + 1.1 * Math.sin(beat * 0.5) * strength + 3.6 * lean.x + expression.tilt;
    // The eyes rest where the expression puts them, until there is a pointer to follow.
    const look = expression.lookW * (1 - weight);
    const together = look + weight;
    const gaze = together
        ? {
              x: (expression.lookX * look + state.gaze.x * weight) / together,
              y: (expression.lookY * look + state.gaze.y * weight) / together,
          }
        : state.gaze;
    const offsets = pupilOffsets(gaze, Math.min(1, together));
    const lid = Math.max(expression.lid, still ? 0 : state.lid);
    // Closes fast and opens fast, staying shut in the middle.
    const wink =
        !still && state.wink ? Math.max(0, Math.min(1, state.wink / 0.1, (winkSeconds - state.wink) / 0.08)) : 0;

    return {
        opacity: String(opacity),
        rig: `${move(-330 * enter, 250 * enter - 9 * bob)} ${turn(rigTurn)} scale(${(1 - 0.2 * enter).toFixed(4)})`,
        torso: `${move(20 * lean.x, 13 * lean.y)} scale(${(1 - 0.006 * breath).toFixed(4)},${(1 + 0.011 * breath + 0.006 * bob).toFixed(4)})`,
        shadow: `${move((-330 * enter) / 0.59, 0)} scale(${(1 - 0.05 * bob - 0.3 * Math.abs(enter)).toFixed(4)})`,
        // The forearm leads and the baton follows: that lag is what reads as conducting.
        rightArm: turn((baton ? swing(beat) * 10 : -4.5 * Math.sin(beat - 0.6)) * strength + expression.rightArm),
        baton: turn(swing(beat - 0.55) * 13 * strength + expression.baton),
        tipOpacity: (0.62 + 0.38 * Math.abs(Math.cos(beat - 0.4)) * strength).toFixed(3),
        leftArm: turn(4.5 * Math.sin(beat - 0.9) * strength + expression.leftArm),
        leftFoot: turn(1.6 * Math.sin(beat - 1.3) * strength),
        rightFoot: turn(-1.6 * Math.sin(beat - 1.1) * strength),
        eyes: eyes.map(({ rest, size }, index) => ({
            pupil: `translate(${(((offsets[index][0] - rest[0]) / size[0]) * 100).toFixed(2)}%,${(((offsets[index][1] - rest[1]) / size[1]) * 100).toFixed(2)}%)`,
            // The wink is the right eye's.
            lid: `translateY(${((Math.max(lid, index === 1 ? wink : 0) - 1) * 100).toFixed(2)}%)`,
        })),
    };
}

export type Pose = ReturnType<typeof computePose>;
