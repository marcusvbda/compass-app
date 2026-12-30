import { type CSSProperties, type ReactNode, useRef } from 'react';
import armLeft from '@/components/maestro/assets/arm-left.webp?no-inline';
import armRight from '@/components/maestro/assets/arm-right.webp?no-inline';
import batonImage from '@/components/maestro/assets/baton.webp?no-inline';
import bodyFront from '@/components/maestro/assets/body-front.webp?no-inline';
import bodySquare from '@/components/maestro/assets/body-square.webp?no-inline';
import bodyTriangle from '@/components/maestro/assets/body-triangle.webp?no-inline';
import body from '@/components/maestro/assets/body.webp?no-inline';
import eyeLeft from '@/components/maestro/assets/eye-left.webp?no-inline';
import eyeRight from '@/components/maestro/assets/eye-right.webp?no-inline';
import eyelidLeft from '@/components/maestro/assets/eyelid-left.webp?no-inline';
import eyelidRight from '@/components/maestro/assets/eyelid-right.webp?no-inline';
import footLeft from '@/components/maestro/assets/foot-left.webp?no-inline';
import footRight from '@/components/maestro/assets/foot-right.webp?no-inline';
import lidMaskLeft from '@/components/maestro/assets/lidmask-left.webp?no-inline';
import lidMaskRight from '@/components/maestro/assets/lidmask-right.webp?no-inline';
import pupilLeft from '@/components/maestro/assets/pupil-left.webp?no-inline';
import pupilRight from '@/components/maestro/assets/pupil-right.webp?no-inline';
import { Layer } from '@/components/maestro/Layer';
import type { Mood } from '@/components/maestro/maestroMotion';
import {
    anchors,
    type Box,
    boxes,
    type BuiltInShape,
    canvas,
    type EyePlacement,
    front,
    ownShape,
    shapes,
} from '@/components/maestro/maestroRig';
import { useMaestroMotion } from '@/components/maestro/useMaestroMotion';
import { defaultAccent, defaultEyeColor } from '@/lib/accent';
import { cn } from '@/lib/cn';

const whole: Box = [0, 0, canvas.width, canvas.height];

/** Positions a box in percentages of its parent's box. */
function place([x, y, width, height]: Box, [left, top, parentWidth, parentHeight]: Box = whole): CSSProperties {
    return {
        left: `${((x - left) / parentWidth) * 100}%`,
        top: `${((y - top) / parentHeight) * 100}%`,
        width: `${(width / parentWidth) * 100}%`,
        height: `${(height / parentHeight) * 100}%`,
    };
}

const pivot = ([x, y]: readonly [number, number]) => `${(x / canvas.width) * 100}% ${(y / canvas.height) * 100}%`;

const shift = ([x, y]: readonly [number, number], scale = 1) =>
    `translate(${(x / canvas.width) * 100}%,${(y / canvas.height) * 100}%)${scale === 1 ? '' : ` scale(${scale})`}`;

const bodies: Record<BuiltInShape, string> = { ball: body, triangle: bodyTriangle, square: bodySquare };

/** Canvas pixels of a repainted layer per unit of the artwork. */
const detail = { full: 0.6, miniature: 0.22 };

interface Paint {
    color: string | undefined;
    scale: number;
}

function piece(source: string, box: Box, { color, scale }: Paint, smooth = false) {
    return (
        <Layer
            source={source}
            style={place(box)}
            color={color}
            width={Math.round(box[2] * scale)}
            height={Math.round(box[3] * scale)}
            surface={smooth ? 'smooth' : 'piece'}
        />
    );
}

interface JointProps {
    part?: string;
    transform?: string;
    anchor?: readonly [number, number];
    opacity?: string;
    children: ReactNode;
}

/** A group of layers that moves and turns around one point. */
function Joint({ part, transform, anchor, opacity, children }: JointProps) {
    return (
        <div
            className="maestro-joint"
            data-part={part}
            style={{ transform, opacity, transformOrigin: anchor && pivot(anchor) }}
        >
            {children}
        </div>
    );
}

interface EyeProps {
    white: string;
    whiteBox: Box;
    pupil: string;
    pupilBox: Box;
    mask: string;
    maskBox: Box;
    lid: string;
    lidBox: Box;
    /** How the eye looks before the first frame. */
    pose: { pupil: string; lid: string };
    /** The lid is the body's color; the eye itself keeps its own. */
    paint: Paint;
    /** A color in place of the iris's brown. */
    iris: string | undefined;
}

function Eye({ white, whiteBox, pupil, pupilBox, mask, maskBox, lid, lidBox, pose, paint, iris }: EyeProps) {
    return (
        <>
            <img src={white} alt="" draggable={false} style={place(whiteBox)} />
            {/* Small enough to repaint at the artwork's own size. */}
            <Layer
                source={pupil}
                part="pupil"
                style={{ ...place(pupilBox), transform: pose.pupil }}
                color={iris}
                width={pupilBox[2]}
                height={pupilBox[3]}
                surface="iris"
            />
            {/* The mask keeps the closing lid inside the eye's shape. */}
            <div className="maestro-lid" style={{ ...place(maskBox), maskImage: `url(${mask})` }}>
                <Layer
                    source={lid}
                    part="lid"
                    style={{ ...place(lidBox, maskBox), transform: pose.lid }}
                    color={paint.color}
                    width={Math.round(lidBox[2] * paint.scale)}
                    height={Math.round(lidBox[3] * paint.scale)}
                />
            </div>
        </>
    );
}

/** A person's own drawing, standing in for the body, with the system's eyes. */
export interface OwnArtwork {
    /** An image address. A drawing is never part of the page's markup. */
    source: string;
    eyes: EyePlacement;
}

interface MaestroCharacterProps {
    mood?: Mood;
    shape?: BuiltInShape;
    /** A `#rrggbb` color in place of the orange. */
    color?: string;
    /** A `#rrggbb` color in place of the eyes' brown. */
    eyeColor?: string;
    /** The sign-in's three-quarter view with the baton. Without it the character faces front. */
    baton?: boolean;
    /** One frozen pose at a small size, for a choice between shapes. */
    still?: boolean;
    own?: OwnArtwork;
    className?: string;
}

/** The conductor. Decorative: hide it from assistive technology. */
export function MaestroCharacter({
    mood = 'conducting',
    shape = 'ball',
    color,
    eyeColor,
    baton: withBaton = true,
    still = false,
    own,
    className,
}: MaestroCharacterProps) {
    const root = useRef<HTMLDivElement>(null);
    // The artwork is drawn in the theme's orange, which needs no repainting.
    const tint = color && color.toLowerCase() !== defaultAccent ? color.toLowerCase() : undefined;
    const paint: Paint = { color: tint, scale: still ? detail.miniature : detail.full };
    const iris = eyeColor && eyeColor.toLowerCase() !== defaultEyeColor ? eyeColor.toLowerCase() : undefined;
    const pose = useMaestroMotion(root, mood, {
        baton: withBaton,
        still,
        parts: `${own ? 'own' : shape}:${tint ? 'tinted' : 'original'}:${iris ? 'tinted' : 'original'}`,
    });
    const form = shapes[shape];
    // The ball's artwork has the eyes' rims painted where the sign-in puts them. The front view
    // moves the eyes, so it takes the body without them.
    const bodySource = !withBaton && shape === 'ball' ? bodyFront : bodies[shape];
    // The sign-in keeps its eyes where the artwork drew them.
    const placement: EyePlacement = own ? own.eyes : withBaton ? { x: 0, y: 0, scale: 1, spread: 0 } : form.eyes;
    const level = ([x, y]: readonly [number, number], side: -1 | 1) =>
        withBaton ? undefined : shift([x + (side * placement.spread) / 2, y]);

    return (
        <div
            ref={root}
            className={cn('maestro', className)}
            aria-hidden
            data-testid="maestro"
            data-shape={own ? 'own' : shape}
        >
            <div
                className="maestro-shadow"
                data-part="shadow"
                style={{ transform: pose.shadow, opacity: pose.opacity }}
            />
            <Joint part="rig" transform={pose.rig} anchor={anchors.base} opacity={pose.opacity}>
                {!own && (
                    <>
                        <Joint part="leftFoot" transform={pose.leftFoot} anchor={anchors.leftFoot}>
                            {piece(footLeft, boxes.footLeft, paint)}
                        </Joint>
                        <Joint part="rightFoot" transform={pose.rightFoot} anchor={anchors.rightFoot}>
                            {piece(footRight, withBaton ? boxes.footRight : front.footRight, paint)}
                        </Joint>
                    </>
                )}
                <Joint part="torso" transform={pose.torso} anchor={anchors.base}>
                    {!own && withBaton && (
                        <Joint part="rightArm" transform={pose.rightArm} anchor={anchors.rightShoulder}>
                            {piece(armRight, boxes.armRight, paint)}
                            <Joint part="baton" transform={pose.baton} anchor={anchors.grip}>
                                {piece(batonImage, boxes.baton, { ...paint, color: undefined })}
                                <div className="maestro-tip" data-part="tip" style={{ opacity: pose.tipOpacity }} />
                            </Joint>
                        </Joint>
                    )}
                    {!own && !withBaton && (
                        <Joint transform={shift(form.armRight)}>
                            <Joint part="rightArm" transform={pose.rightArm} anchor={[838, 590]}>
                                <Layer
                                    source={armLeft}
                                    style={{ ...place(front.armRight), scale: '-1 1' }}
                                    color={tint}
                                    width={Math.round(front.armRight[2] * paint.scale)}
                                    height={Math.round(front.armRight[3] * paint.scale)}
                                />
                            </Joint>
                        </Joint>
                    )}
                    {own ? (
                        <img
                            src={own.source}
                            alt=""
                            draggable={false}
                            className="maestro-own"
                            style={place(ownShape.body)}
                        />
                    ) : (
                        piece(bodySource, form.body, paint, true)
                    )}
                    {!own && (
                        <Joint transform={withBaton ? undefined : shift(form.armLeft)}>
                            <Joint part="leftArm" transform={pose.leftArm} anchor={anchors.leftShoulder}>
                                {piece(armLeft, boxes.armLeft, paint)}
                            </Joint>
                        </Joint>
                    )}
                    <Joint transform={shift([placement.x, placement.y], placement.scale)} anchor={front.center}>
                        <Joint part="leftEye" transform={level(front.left, -1)}>
                            <Eye
                                white={eyeLeft}
                                whiteBox={boxes.eyeLeft}
                                pupil={pupilLeft}
                                pupilBox={boxes.pupilLeft}
                                mask={lidMaskLeft}
                                maskBox={boxes.lidMaskLeft}
                                lid={eyelidLeft}
                                lidBox={boxes.eyelidLeft}
                                pose={pose.eyes[0]}
                                paint={paint}
                                iris={iris}
                            />
                        </Joint>
                        <Joint part="rightEye" transform={level(front.right, 1)}>
                            <Eye
                                white={eyeRight}
                                whiteBox={boxes.eyeRight}
                                pupil={pupilRight}
                                pupilBox={boxes.pupilRight}
                                mask={lidMaskRight}
                                maskBox={boxes.lidMaskRight}
                                lid={eyelidRight}
                                lidBox={boxes.eyelidRight}
                                pose={pose.eyes[1]}
                                paint={paint}
                                iris={iris}
                            />
                        </Joint>
                    </Joint>
                </Joint>
            </Joint>
        </div>
    );
}
