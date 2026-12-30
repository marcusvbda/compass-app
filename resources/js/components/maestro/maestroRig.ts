/** Data of the character: the ball's layers and the eyes every shape shares. All units are canvas pixels. */

export const canvas = { width: 1280, height: 1020 };

/** The points each part turns around. */
export const anchors = {
    base: [480, 930],
    leftShoulder: [198, 600],
    rightShoulder: [785, 600],
    leftFoot: [334, 890],
    rightFoot: [632, 890],
} as const;

/** Where each layer sits: x, y, width, height. */
export const boxes = {
    armLeft: [69, 506, 159, 181],
    armRight: [758, 509, 141, 174],
    body: [129, 119, 707, 809],
    footLeft: [232, 860, 205, 125],
    footRight: [529, 860, 208, 124],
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
 * The eyes are drawn for a face seen from a side. These moves level them and center
 * them on the body: `left` and `right` are each eye's, and `center` is the point
 * between them.
 */
export const front = {
    center: [482, 440],
    left: [-60, -20],
    right: [-60.5, 21],
} as const;

/** Where the ball's eyes are: below its tuft. */
export const ballEyes: EyePlacement = { x: 0, y: 60, scale: 1, spread: 0 };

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
