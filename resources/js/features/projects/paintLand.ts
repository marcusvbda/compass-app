/**
 * Open ground in perspective up to a light on the horizon, and the way there.
 * Every color comes from the tokens, so it follows the workspace's accent.
 * Nothing uses `filter` on the context, which Safari does not have everywhere.
 */
import { parseHex, type Rgb } from '@/lib/color';

/** `ask`: the way leaves from the foot of the drawing. `wait`: it comes from the light and ends before that. */
export type LandVariant = 'ask' | 'wait';

const tokens = {
    brand: '--color-brand',
    light: '--color-light',
    edge: '--color-control-border',
    highlight: '--art-highlight',
    thread: '--art-thread',
    floor: '--art-floor',
    glow: '--art-glow',
} as const;

type Colors = Record<keyof typeof tokens, Rgb>;

/** The accent of the moment, as the element is painted. */
export function readColors(context: CanvasRenderingContext2D, element: Element): Colors {
    const style = getComputedStyle(element);
    const read = ([name, token]: [string, string]) => {
        // The context writes any color back as `#rrggbb`.
        context.fillStyle = style.getPropertyValue(token).trim();

        return [name, parseHex(String(context.fillStyle))];
    };

    return Object.fromEntries(Object.entries(tokens).map(read)) as Colors;
}

const paint = ([r, g, b]: Rgb, alpha = 1) => `rgb(${r} ${g} ${b} / ${alpha})`;

const mix = (from: Rgb, to: Rgb, share: number) =>
    from.map((channel, index) => Math.round(channel + (to[index] - channel) * share)) as unknown as Rgb;

/** How far the halo around the light goes up from the horizon. */
const haloReach = 58;

/** Where everything is, for a drawing of one size. */
export function shapeOf(width: number, height: number) {
    const small = width < 700;
    // Never so close to the top that the halo around the light is cut.
    const horizon = Math.max(haloReach, height * (small ? 0.17 : 0.15));
    const middle = width / 2;
    const reach = height - horizon;

    return {
        width,
        height,
        small,
        horizon,
        middle,
        reach,
        /** Between two lines of dots at the feet. */
        spread: small ? 46 : 78,
        /** The way has one slow bend, wide at the feet and gone at the horizon. `t` goes from the feet, 0, to 1. */
        wayX: (t: number) => middle + Math.sin(t * Math.PI * 1.45) * (1 - t) ** 1.15 * width * (small ? 0.26 : 0.15),
        wayY: (t: number) => height - reach * t,
    };
}

type Shape = ReturnType<typeof shapeOf>;

function paintDots(g: CanvasRenderingContext2D, shape: Shape, variant: LandVariant, colors: Colors) {
    const { width, horizon, middle, reach, spread, wayX } = shape;
    const near = paint(colors.highlight);
    const ground = paint(mix(colors.floor, colors.highlight, 0.35));
    const far = paint(mix(colors.floor, colors.edge, 0.3));

    // Depth 1 is at the feet; the larger, the farther.
    for (let depth = 1; depth < 34; depth *= 1.045) {
        for (let across = -62; across <= 62; across += 0.5) {
            const x = middle + (across * spread) / depth;
            if (x < -5 || x > width + 5) {
                continue;
            }
            // Flat in the middle, and hills towards the sides.
            const away = Math.max(0, Math.abs(x - middle) / width - 0.06);
            const wave = Math.sin(across * 0.34 + depth * 1.3) * 0.5 + Math.sin(across * 0.13 - depth * 0.7) * 0.8;
            const y = horizon + reach / depth - (wave + 0.9) * away * reach * 0.34 * Math.min(1, 2.2 / depth + 0.12);
            const t = Math.min(1, Math.max(0, 1 - 1 / depth));
            const reached = variant === 'wait' ? Math.max(0.25, Math.min(1, t * 1.5 - 0.35)) : 1;
            const lit = reached * Math.exp(-(((x - wayX(t)) / ((spread * 1.5) / depth + 5)) ** 2));
            const edge = Math.max(0, 1 - (Math.abs(x - middle) / (width * 0.53)) ** 2.4);

            g.globalAlpha = Math.min(1, edge * Math.min(1, 1.5 / depth ** 0.55) * (0.5 + lit * 0.5));
            g.fillStyle = lit > 0.3 ? near : away > 0.24 ? far : ground;
            g.beginPath();
            g.arc(x, y, Math.max(0.5, (1.55 + lit * 0.5) / depth ** 0.45), 0, 7);
            g.fill();
        }
    }
    g.globalAlpha = 1;
}

function paintWay(g: CanvasRenderingContext2D, shape: Shape, variant: LandVariant, colors: Colors, scale: number) {
    const { height, horizon, wayX, wayY } = shape;
    const way = new Path2D();
    for (let t = 0; t <= 1.0001; t += 0.004) {
        way.lineTo(wayX(Math.min(1, t)), wayY(t));
    }

    const waits = variant === 'wait';
    const light = g.createLinearGradient(0, horizon, 0, height);
    light.addColorStop(0, paint(mix(colors.highlight, colors.light, 0.85)));
    light.addColorStop(waits ? 0.2 : 0.3, paint(mix(colors.highlight, colors.light, 0.2)));
    // For someone who waits, it comes from the light and has not reached them yet.
    light.addColorStop(waits ? 0.62 : 1, paint(colors.thread, waits ? 0 : 1));

    // Far enough that only the shadow of a line lands on the drawing: a blur every browser has.
    const aside = height + 200;
    g.lineCap = 'round';
    g.strokeStyle = light;
    // A wide haze, a close glow, and the line.
    for (const [wide, alpha, blur, color] of [
        [16, 0.3, 5, colors.thread],
        [6, 0.55, 2, colors.highlight],
        [1.8, 1, 0, colors.thread],
    ] as const) {
        g.save();
        g.globalAlpha = alpha;
        g.lineWidth = wide;
        if (blur) {
            // A shadow is measured in the canvas's own pixels, whatever the context is scaled to.
            g.shadowColor = paint(color);
            g.shadowBlur = blur * 2 * scale;
            g.shadowOffsetY = aside * scale;
            g.translate(0, -aside);
        }
        g.stroke(way);
        g.restore();
    }
}

/** The light on the horizon: a line along it, a haze, and the point where the way ends. */
function paintLight(g: CanvasRenderingContext2D, shape: Shape, colors: Colors) {
    const { small, horizon, middle } = shape;
    const { light, highlight, thread, brand, floor, glow } = colors;
    const oval = (radiusX: number, radiusY: number, stops: [number, string][]) => {
        g.save();
        g.translate(middle, horizon);
        g.scale(1, radiusY / radiusX);
        const gradient = g.createRadialGradient(0, 0, 0, 0, 0, radiusX);
        stops.forEach(([at, color]) => gradient.addColorStop(at, color));
        g.fillStyle = gradient;
        g.fillRect(-radiusX, -radiusX, radiusX * 2, radiusX * 2);
        g.restore();
    };
    const size = small ? 0.5 : 1;

    oval(620 * size, 9, [
        [0, paint(mix(highlight, light, 0.5), 0.95)],
        [0.18, paint(thread, 0.6)],
        [0.6, paint(brand, 0.16)],
        [1, paint(brand, 0)],
    ]);
    oval(560 * size, 46, [
        [0, paint(thread, 0.34)],
        [0.4, paint(mix(floor, thread, 0.4), 0.13)],
        [1, paint(glow, 0)],
    ]);
    oval(62, haloReach, [
        [0, paint(mix(highlight, light, 0.35), 0.6)],
        [0.3, paint(thread, 0.22)],
        [1, paint(brand, 0)],
    ]);
    oval(8, 8, [
        [0, paint(light)],
        [0.55, paint(mix(highlight, light, 0.85))],
        [1, paint(mix(highlight, light, 0.4), 0)],
    ]);
}

/** The whole of what stands still. `scale` is how many canvas pixels make one of the page's. */
export function paintLand(
    g: CanvasRenderingContext2D,
    shape: Shape,
    variant: LandVariant,
    colors: Colors,
    scale: number,
) {
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.clearRect(0, 0, shape.width, shape.height);
    paintDots(g, shape, variant, colors);
    paintWay(g, shape, variant, colors, scale);
    paintLight(g, shape, colors);
}

/** The round glow that the sparks are stamped with, drawn once. */
export function sparkStamp(colors: Colors) {
    const stamp = document.createElement('canvas');
    stamp.width = stamp.height = 64;
    const g = stamp.getContext('2d');
    if (g) {
        const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        gradient.addColorStop(0, paint(mix(colors.highlight, colors.light, 0.85)));
        gradient.addColorStop(0.3, paint(colors.highlight, 0.55));
        gradient.addColorStop(1, paint(colors.thread, 0));
        g.fillStyle = gradient;
        g.fillRect(0, 0, 64, 64);
    }

    return stamp;
}

/** The sparks on their way up, each with how far it has gone, from 0 to 1, and a short tail behind it. */
export function paintSparks(
    g: CanvasRenderingContext2D,
    shape: Shape,
    stamp: HTMLCanvasElement,
    gone: number[],
    scale: number,
) {
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.clearRect(0, 0, shape.width, shape.height);
    g.globalCompositeOperation = 'lighter';
    for (const progress of gone) {
        // It leaves fast and settles into the light.
        const head = 1 - (1 - progress) ** 1.7;
        const fading = Math.min(1, (1 - progress) / 0.2);
        for (let step = 0; step < 16; step++) {
            const t = head - step * 0.006;
            if (t < 0) {
                break;
            }
            // Smaller the farther it is.
            const size = (34 - 24 * t) * (1 - step / 24);
            g.globalAlpha = fading * (1 - step / 16) * 0.55;
            g.drawImage(stamp, shape.wayX(t) - size / 2, shape.wayY(t) - size / 2, size, size);
        }
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
}
