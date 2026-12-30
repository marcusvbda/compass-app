import { type CSSProperties, type ReactNode, useRef } from 'react';
import armLeft from '@/components/maestro/assets/arm-left.webp?no-inline';
import armRight from '@/components/maestro/assets/arm-right.webp?no-inline';
import baton from '@/components/maestro/assets/baton.webp?no-inline';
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
import type { Energy } from '@/components/maestro/maestroMotion';
import { anchors, type Box, boxes, canvas } from '@/components/maestro/maestroRig';
import { useMaestroMotion } from '@/components/maestro/useMaestroMotion';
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

const image = (source: string, box: Box) => <img src={source} alt="" draggable={false} style={place(box)} />;

interface JointProps {
    part: string;
    transform: string;
    anchor: readonly [number, number];
    opacity?: string;
    children: ReactNode;
}

/** A group of layers that turns around one point. */
function Joint({ part, transform, anchor, opacity, children }: JointProps) {
    return (
        <div className="maestro-joint" data-part={part} style={{ transform, opacity, transformOrigin: pivot(anchor) }}>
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
}

function Eye({ white, whiteBox, pupil, pupilBox, mask, maskBox, lid, lidBox, pose }: EyeProps) {
    return (
        <>
            {image(white, whiteBox)}
            <img
                src={pupil}
                alt=""
                draggable={false}
                data-part="pupil"
                style={{ ...place(pupilBox), transform: pose.pupil }}
            />
            {/* The mask keeps the closing lid inside the eye's shape. */}
            <div className="maestro-lid" style={{ ...place(maskBox), maskImage: `url(${mask})` }}>
                <img
                    src={lid}
                    alt=""
                    draggable={false}
                    data-part="lid"
                    style={{ ...place(lidBox, maskBox), transform: pose.lid }}
                />
            </div>
        </>
    );
}

interface MaestroCharacterProps {
    energy?: Energy;
    className?: string;
}

/** The conductor. Decorative: hide it from assistive technology. */
export function MaestroCharacter({ energy = 'conducting', className }: MaestroCharacterProps) {
    const root = useRef<HTMLDivElement>(null);
    const pose = useMaestroMotion(root, energy);

    return (
        <div ref={root} className={cn('maestro', className)} aria-hidden data-testid="maestro">
            <div
                className="maestro-shadow"
                data-part="shadow"
                style={{ transform: pose.shadow, opacity: pose.opacity }}
            />
            <Joint part="rig" transform={pose.rig} anchor={anchors.base} opacity={pose.opacity}>
                <Joint part="leftFoot" transform={pose.leftFoot} anchor={anchors.leftFoot}>
                    {image(footLeft, boxes.footLeft)}
                </Joint>
                <Joint part="rightFoot" transform={pose.rightFoot} anchor={anchors.rightFoot}>
                    {image(footRight, boxes.footRight)}
                </Joint>
                <Joint part="torso" transform={pose.torso} anchor={anchors.base}>
                    <Joint part="rightArm" transform={pose.rightArm} anchor={anchors.rightShoulder}>
                        {image(armRight, boxes.armRight)}
                        <Joint part="baton" transform={pose.baton} anchor={anchors.grip}>
                            {image(baton, boxes.baton)}
                            <div className="maestro-tip" data-part="tip" style={{ opacity: pose.tipOpacity }} />
                        </Joint>
                    </Joint>
                    {image(body, boxes.body)}
                    <Joint part="leftArm" transform={pose.leftArm} anchor={anchors.leftShoulder}>
                        {image(armLeft, boxes.armLeft)}
                    </Joint>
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
                    />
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
                    />
                </Joint>
            </Joint>
        </div>
    );
}
