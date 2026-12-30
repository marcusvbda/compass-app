/** Data of the character, taken from the approved prototype. All units are canvas pixels. */

export const canvas = { width: 1280, height: 1020 };

/** The points each part turns around. */
export const anchors = {
    base: [480, 930],
    leftShoulder: [128, 590],
    rightShoulder: [872, 545],
    grip: [950, 492],
    leftFoot: [335, 900],
    rightFoot: [720, 850],
} as const;

/** Where each layer sits: x, y, width, height. */
export const boxes = {
    armLeft: [29, 555, 143, 210],
    armRight: [793, 433, 220, 204],
    baton: [923, 36, 330, 489],
    body: [78, 135, 809, 804],
    footLeft: [231, 871, 205, 119],
    footRight: [641, 807, 174, 133],
    eyeLeft: [318, 375, 181, 171],
    eyeRight: [590, 333, 174, 173],
    pupilLeft: [380, 406, 109, 117],
    pupilRight: [617, 373, 105, 117],
    lidMaskLeft: [311, 368, 195, 185],
    lidMaskRight: [583, 326, 188, 187],
    eyelidLeft: [299, 342, 215, 211],
    eyelidRight: [574, 302, 207, 207],
} as const;

export type Box = readonly [number, number, number, number];

/** How much the eyes are moved from where the artwork has them, and resized. */
export interface EyePlacement {
    x: number;
    y: number;
    scale: number;
    /** Added to the distance between the eyes. */
    spread: number;
}

/**
 * The front view: the eyes level and centered on the body, which the sign-in's
 * three-quarter view does not do. `left` and `right` move each eye there, and
 * `center` is the point between them.
 */
export const front = {
    center: [482, 440],
    left: [-60, -20],
    right: [-60.5, 21],
    /** The right arm without the baton is the left one, mirrored. */
    armRight: [793, 560, 143, 210],
    footRight: [571, 857, 174, 133],
} as const;

/** What each built-in shape changes: where its body sits and where the shared parts go. */
export const shapes = {
    ball: { body: boxes.body, eyes: { x: 0, y: 0, scale: 1, spread: 0 }, armLeft: [0, 0], armRight: [0, 0] },
    triangle: {
        body: [52, 108, 853, 792],
        eyes: { x: -4, y: 140, scale: 0.9, spread: 0 },
        armLeft: [-34, 24],
        armRight: [28, 24],
    },
    square: {
        body: [125, 208, 715, 693],
        eyes: { x: 0, y: 42, scale: 1, spread: 0 },
        armLeft: [6, -14],
        armRight: [-6, -14],
    },
} as const satisfies Record<
    string,
    {
        body: Box;
        eyes: EyePlacement;
        armLeft: [number, number] | readonly [number, number];
        armRight: readonly [number, number];
    }
>;

export type BuiltInShape = keyof typeof shapes;

/** Where a person's own artwork stands, and where its eyes start. */
export const ownShape = { body: [29, 135, 907, 855], eyes: { x: 0, y: 0, scale: 1, spread: 0 } } as const;

/** The white of each eye and its pupil: center x, center y, radius x, radius y. */
const eyeShapes = [
    { white: [408, 460, 87, 82], pupil: [434, 464, 51, 55], box: boxes.pupilLeft },
    { white: [676.5, 419, 83.5, 83], pupil: [669, 431, 49, 55], box: boxes.pupilRight },
] as const;

export const eyes = eyeShapes.map(({ white, pupil, box }) => ({
    /** How far the pupil already sits from the middle of the eye. */
    rest: [pupil[0] - white[0], pupil[1] - white[1]],
    /** How far it may travel and stay inside the white. */
    reach: [white[2] - pupil[2] - 1, white[3] - pupil[3] - 1],
    size: [box[2], box[3]],
}));
