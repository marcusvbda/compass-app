import { cancelFrame, frame, type FrameData } from 'motion';
import { type RefObject, useEffect, useRef, useState } from 'react';
import {
    advance,
    computePose,
    easeExpression,
    gazeTowards,
    initialState,
    type Mood,
    moods,
    type Pose,
    winkSeconds,
} from '@/components/maestro/maestroMotion';
import { useMediaQuery } from '@/lib/useMediaQuery';

/** How long the eyes keep following after the pointer stops, in milliseconds. */
const holdGaze = { mouse: 10_000, touch: 4000 };

const turning = ['rig', 'torso', 'shadow', 'rightArm', 'baton', 'leftArm', 'leftFoot', 'rightFoot'] as const;

/** Writes a pose to the elements marked with `data-part`. */
function poseWriter(root: HTMLElement) {
    const all = (part: string) => [...root.querySelectorAll<HTMLElement>(`[data-part="${part}"]`)];
    const transforms = turning.map((part) => ({ part, elements: all(part) }));
    const faded = [...all('rig'), ...all('shadow')];
    const [tips, pupils, lids] = [all('tip'), all('pupil'), all('lid')];

    return (pose: Pose) => {
        for (const { part, elements } of transforms) {
            for (const element of elements) {
                element.style.transform = pose[part];
            }
        }
        for (const element of faded) {
            element.style.opacity = pose.opacity;
        }
        for (const element of tips) {
            element.style.opacity = pose.tipOpacity;
        }
        // Left then right, in document order.
        pupils.forEach((element, index) => (element.style.transform = pose.eyes[index].pupil));
        lids.forEach((element, index) => (element.style.transform = pose.eyes[index].lid));
    };
}

/**
 * Animates the character by writing styles on Motion's frame loop, so React does
 * not render per frame. It stops while off screen, while the tab is hidden, and
 * entirely when the person asks for reduced motion.
 *
 * Returns the pose to render before the first frame.
 */
export function useMaestroMotion(
    root: RefObject<HTMLElement | null>,
    mood: Mood,
    {
        baton = true,
        still = false,
        parts = '',
    }: {
        baton?: boolean;
        /** One frozen pose, for a miniature. */
        still?: boolean;
        /** Changes when the animated elements are replaced, so that they are found again. */
        parts?: string;
    } = {},
) {
    const reduced = useMediaQuery('(prefers-reduced-motion: reduce)');
    const state = useRef(initialState());
    // Kept across moods, so that the character moves from one into the next.
    const expression = useRef(moods[mood]);
    // Rendered once: after the first frame only the effect writes to the parts. The
    // entrance spring ends at 2.6 s, so it only shows the first time.
    const [first] = useState(() =>
        computePose(initialState(), {
            expression: moods[mood],
            entering: !reduced && !still && baton,
            still: reduced || still,
            baton,
        }),
    );
    // A wink marks the moment the character turns playful.
    const winked = useRef(mood);

    useEffect(() => {
        const element = root.current;

        if (!element || still) {
            return;
        }

        if (mood === 'playful' && winked.current !== mood) {
            state.current.wink = winkSeconds;
        }
        winked.current = mood;

        const write = poseWriter(element);

        if (reduced) {
            expression.current = moods[mood];
            write(
                computePose(state.current, {
                    expression: expression.current,
                    entering: false,
                    still: true,
                    baton,
                }),
            );

            return;
        }

        const tick = ({ delta }: FrameData) => {
            const dt = Math.min(0.05, Math.max(0, delta / 1000));
            expression.current = easeExpression(expression.current, moods[mood], dt);
            state.current = advance(state.current, dt, expression.current.tempo);
            // The arrival is the sign-in's: the front view is already there.
            write(
                computePose(state.current, {
                    expression: expression.current,
                    entering: baton,
                    still: false,
                    baton,
                }),
            );
        };

        let onScreen = true;
        const sync = () => {
            cancelFrame(tick);
            if (onScreen && !document.hidden) {
                frame.update(tick, true);
            }
        };

        let release: ReturnType<typeof setTimeout> | undefined;
        const lookAway = () => {
            state.current.gaze.tw = 0;
        };
        const look = (event: PointerEvent) => {
            const towards = gazeTowards({ x: event.clientX, y: event.clientY }, element.getBoundingClientRect());
            Object.assign(state.current.gaze, { tx: towards.x, ty: towards.y, tw: 1 });
            clearTimeout(release);
            release = setTimeout(lookAway, event.pointerType === 'touch' ? holdGaze.touch : holdGaze.mouse);
        };
        const leave = (event: PointerEvent) => {
            if (event.pointerType !== 'touch') {
                lookAway();
            }
        };

        const observer = new IntersectionObserver(([entry]) => {
            onScreen = entry.isIntersecting;
            sync();
        });
        observer.observe(element);

        const listeners = new AbortController();
        const options = { passive: true, signal: listeners.signal };
        window.addEventListener('pointermove', look, options);
        window.addEventListener('pointerdown', look, options);
        window.addEventListener('blur', lookAway, options);
        document.documentElement.addEventListener('pointerleave', leave, options);
        document.addEventListener('visibilitychange', sync, options);
        sync();

        return () => {
            cancelFrame(tick);
            clearTimeout(release);
            observer.disconnect();
            listeners.abort();
        };
    }, [root, mood, reduced, baton, still, parts]);

    return first;
}
