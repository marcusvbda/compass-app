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
