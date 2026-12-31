import { type CSSProperties, type ReactNode, useRef, useState } from 'react';
import armLeft from '@/components/maestro/assets/arm-left.webp?no-inline';
import armRight from '@/components/maestro/assets/arm-right.webp?no-inline';
import ballEyelidLeft from '@/components/maestro/assets/ball-eyelid-left.webp?no-inline';
import ballEyelidRight from '@/components/maestro/assets/ball-eyelid-right.webp?no-inline';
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
import { type Artwork, type BuiltInShape, mascots } from '@/components/maestro/mascots';
import {
    anchors,
    ballEyes,
    type Box,
    boxes,
    canvas,
    type EyePlacement,
    front,
    ownShape,
} from '@/components/maestro/maestroRig';
import { useMaestroMotion } from '@/components/maestro/useMaestroMotion';
import { artworkEyeColor, defaultEyeColor } from '@/lib/accent';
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

/** Canvas pixels of a repainted eyelid per unit of the artwork. */
const detail = { full: 0.6, miniature: 0.22 };

function piece(source: string, box: Box) {
    return <img src={source} alt="" draggable={false} style={place(box)} />;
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
    /** A color to repaint the lid in, to match the body around the eye. */
    skin: string | undefined;
    /** Canvas pixels of the repainted lid per unit of the artwork. */
    detail: number;
    /** A color in place of the iris's brown. */
    iris: string | undefined;
}

function Eye(props: EyeProps) {
    const { white, whiteBox, pupil, pupilBox, mask, maskBox, lid, lidBox, pose, skin, detail, iris } = props;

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
                    color={skin}
                    width={Math.round(lidBox[2] * detail)}
                    height={Math.round(lidBox[3] * detail)}
                />
            </div>
        </>
    );
}

interface MaestroCharacterProps {
    mood?: Mood;
    shape?: BuiltInShape;
    /** A `#rrggbb` color for the eyes. */
    eyeColor?: string;
    /** The sign-in's arrival, with the right hand conducting. */
    conducts?: boolean;
    /** One frozen pose at a small size, for a choice between shapes. */
    still?: boolean;
    /** A person's own drawing, in place of the shape. */
    own?: Artwork;
    /** The drawing exists but cannot be shown yet: its place is kept, and nothing stands in for it. */
    awaited?: boolean;
    /** Where to put the eyes, in place of where the drawing has them. */
    eyes?: EyePlacement;
    className?: string;
}

/** The conductor. Decorative: hide it from assistive technology. */
export function MaestroCharacter({
    mood = 'conducting',
    shape = 'ball',
    eyeColor = defaultEyeColor,
    conducts = true,
    still = false,
    own,
    awaited = false,
    eyes,
    className,
}: MaestroCharacterProps) {
    const root = useRef<HTMLDivElement>(null);
    const [loaded, setLoaded] = useState<string>();
    // A drawing that comes over the network would leave its eyes alone on the screen meanwhile.
    const arriving = own !== undefined && !own.source.startsWith('data:') && loaded !== own.source;
    // The one drawing that stands in for the body and limbs, when there is one.
    const art = own ?? (shape === 'ball' ? undefined : mascots[shape]);
    // The ball's lids are cut from its own fur. A drawing takes the plain ones, in its color.
    const [lidLeft, lidRight] = art ? [eyelidLeft, eyelidRight] : [ballEyelidLeft, ballEyelidRight];
    const lids = { skin: art?.skin, detail: still ? detail.miniature : detail.full };
    const iris = eyeColor.toLowerCase() === artworkEyeColor ? undefined : eyeColor.toLowerCase();
    const pose = useMaestroMotion(root, mood, {
        conducts,
        still,
        parts: `${own ? 'own' : shape}:${iris ? 'tinted' : 'original'}`,
    });
    const placement = eyes ?? art?.eyes ?? ballEyes;
    const level = ([x, y]: readonly [number, number], side: -1 | 1) => shift([x + (side * placement.spread) / 2, y]);

    if (awaited) {
        return <div className={cn('maestro', className)} aria-hidden data-testid="maestro" data-awaited />;
    }

    return (
        <div
            ref={root}
            className={cn('maestro', arriving && 'invisible', className)}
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
                <Joint part="torso" transform={pose.torso} anchor={anchors.base}>
                    {art ? (
                        <img
                            src={art.source}
                            alt=""
                            draggable={false}
                            className="maestro-own"
                            style={place(ownShape.body)}
                            onLoad={() => setLoaded(art.source)}
                            // Shown as it is rather than kept hidden for ever.
                            onError={() => setLoaded(art.source)}
                        />
                    ) : (
                        // The hands and feet lie over the ball, which is drawn whole behind them.
                        <>
                            {piece(body, boxes.body)}
                            <Joint part="leftFoot" transform={pose.leftFoot} anchor={anchors.leftFoot}>
                                {piece(footLeft, boxes.footLeft)}
                            </Joint>
                            <Joint part="rightFoot" transform={pose.rightFoot} anchor={anchors.rightFoot}>
                                {piece(footRight, boxes.footRight)}
                            </Joint>
                            <Joint part="leftArm" transform={pose.leftArm} anchor={anchors.leftShoulder}>
                                {piece(armLeft, boxes.armLeft)}
                            </Joint>
                            <Joint part="rightArm" transform={pose.rightArm} anchor={anchors.rightShoulder}>
                                {piece(armRight, boxes.armRight)}
                            </Joint>
                        </>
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
                                lid={lidLeft}
                                lidBox={boxes.eyelidLeft}
                                pose={pose.eyes[0]}
                                {...lids}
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
                                lid={lidRight}
                                lidBox={boxes.eyelidRight}
                                pose={pose.eyes[1]}
                                {...lids}
                                iris={iris}
                            />
                        </Joint>
                    </Joint>
                </Joint>
            </Joint>
        </div>
    );
}
