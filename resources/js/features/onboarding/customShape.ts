/**
 * Reading a person's own SVG mascot. The file is never added to the page: it is
 * checked against a closed list, rewritten with only what passed, and shown as
 * an image, where nothing in it can run.
 */

export const maxBytes = 512 * 1024;

export type CustomShapeError =
    | 'type'
    | 'size'
    | 'invalid'
    | 'unsafe'
    | 'style'
    | 'unsupported'
    | 'color'
    | 'background'
    | 'viewbox'
    | 'empty';

export type CustomShapeResult = { markup: string } | { error: CustomShapeError };

class Refused extends Error {
    readonly reason: CustomShapeError;

    constructor(reason: CustomShapeError) {
        super(reason);
        this.reason = reason;
    }
}

const namespace = 'http://www.w3.org/2000/svg';

const shapes = new Set(['path', 'circle', 'ellipse', 'rect', 'polygon', 'polyline', 'line']);
const containers = new Set(['svg', 'g', 'defs', 'linearGradient', 'radialGradient', 'stop', 'title', 'desc']);
/** Elements that run code or bring something from elsewhere. */
const unsafe = new Set([
    'script',
    'foreignObject',
    'image',
    'a',
    'use',
    'iframe',
    'animate',
    'animateMotion',
    'animateTransform',
    'set',
]);

const attributes = new Set(
    (
        'id viewBox preserveAspectRatio d cx cy r rx ry x y x1 y1 x2 y2 width height points transform ' +
        'fill fill-opacity fill-rule clip-rule stroke stroke-width stroke-linecap stroke-linejoin stroke-miterlimit ' +
        'stroke-dasharray stroke-dashoffset stroke-opacity opacity color offset stop-color stop-opacity ' +
        'gradientUnits gradientTransform spreadMethod fx fy'
    ).split(' '),
);

const paints = ['fill', 'stroke', 'stop-color', 'color'];
const allowedPaint =
    /^(none|transparent|currentcolor|inherit|white|#fff(fff)?|rgb\(\s*255[\s,]+255[\s,]+255\s*\)|url\(#[\w.-]+\))$/i;

function check(element: Element) {
    for (const { name, value } of element.attributes) {
        const local = name.toLowerCase();

        if (local.startsWith('on') || local === 'href' || local.endsWith(':href')) {
            throw new Refused('unsafe');
        }
        if (local === 'style') {
            throw new Refused('style');
        }
        if (paints.includes(name) && !allowedPaint.test(value.trim())) {
            throw new Refused('color');
        }
        // `url()` elsewhere could fetch from another place.
        if (/url\(\s*['"]?(?!#)/i.test(value)) {
            throw new Refused('unsafe');
        }
    }
}

/** A shape with no `fill` of its own or inherited would be painted black. */
function inheritsFill(element: Element) {
    for (let node: Element | null = element; node; node = node.parentElement) {
        const fill = node.getAttribute('fill');
        if (fill && fill !== 'inherit') {
            return true;
        }
    }

    return false;
}

/** A copy that holds only what is allowed. Editor metadata is left behind. */
function copy(source: Element, target: Document, found: { shapes: number }): Element | null {
    const name = source.localName;

    if (source.namespaceURI && source.namespaceURI !== namespace) {
        return null;
    }
    if (name === 'metadata') {
        return null;
    }
    if (unsafe.has(name)) {
        throw new Refused('unsafe');
    }
    if (name === 'style') {
        throw new Refused('style');
    }
    if (!shapes.has(name) && !containers.has(name)) {
        throw new Refused('unsupported');
    }
    check(source);

    if (shapes.has(name)) {
        if (!inheritsFill(source)) {
            throw new Refused('color');
        }
        found.shapes += 1;
    }
    if (name === 'stop' && !source.hasAttribute('stop-color')) {
        throw new Refused('color');
    }

    const clean = target.createElementNS(namespace, name);
    for (const attribute of source.attributes) {
        if (attributes.has(attribute.name)) {
            clean.setAttribute(attribute.name, attribute.value);
        }
    }
    for (const child of source.children) {
        const kept = copy(child, target, found);
        if (kept) {
            clean.append(kept);
        }
    }

    return clean;
}

function viewBoxOf(root: Element) {
    const declared = root
        .getAttribute('viewBox')
        ?.trim()
        .split(/[\s,]+/)
        .map(Number);
    const box = declared ?? [0, 0, Number(root.getAttribute('width')), Number(root.getAttribute('height'))];

    if (box.length !== 4 || box.some((value) => !Number.isFinite(value)) || box[2] <= 0 || box[3] <= 0) {
        throw new Refused('viewbox');
    }

    return box;
}

/** Whether a rectangle paints the whole drawing. */
function paintsBackground(root: Element, [left, top, width, height]: number[]) {
    const length = (element: Element, name: string, whole: number) => {
        const value = element.getAttribute(name) ?? '0';

        return value.endsWith('%') ? (Number.parseFloat(value) / 100) * whole : Number.parseFloat(value);
    };

    return [...root.querySelectorAll('rect')].some(
        (rect) =>
            !rect.closest('defs') &&
            rect.getAttribute('fill') !== 'none' &&
            rect.getAttribute('fill') !== 'transparent' &&
            length(rect, 'x', width) <= left &&
            length(rect, 'y', height) <= top &&
            length(rect, 'width', width) >= width &&
            length(rect, 'height', height) >= height,
    );
}

export function parseCustomShape(text: string): CustomShapeResult {
    const parsed = new DOMParser().parseFromString(text, 'image/svg+xml');
    const source = parsed.documentElement;

    // A doctype can declare entities that grow without limit.
    if (/<!(DOCTYPE|ENTITY)[^>]*\[/i.test(text)) {
        return { error: 'unsafe' };
    }
    if (parsed.getElementsByTagName('parsererror').length > 0 || source.localName !== 'svg') {
        return { error: 'invalid' };
    }

    try {
        const box = viewBoxOf(source);
        const target = document.implementation.createDocument(namespace, 'svg');
        const found = { shapes: 0 };
        const clean = copy(source, target, found) as Element;

        if (found.shapes === 0) {
            return { error: 'empty' };
        }
        if (paintsBackground(clean, box)) {
            return { error: 'background' };
        }
        // The color of `currentColor` is the system's to set.
        clean.removeAttribute('color');
        clean.setAttribute('viewBox', box.join(' '));
        clean.setAttribute('width', String(box[2]));
        clean.setAttribute('height', String(box[3]));

        return { markup: new XMLSerializer().serializeToString(clean) };
    } catch (error) {
        if (error instanceof Refused) {
            return { error: error.reason };
        }
        throw error;
    }
}

/** The drawing as an image address, with `currentColor` set to `color`. */
export function customShapeUrl(markup: string, color: string) {
    const colored = markup.replace('<svg ', `<svg color="${color}" `);

    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(colored)}`;
}

/** How opaque each corner of the drawing is, or nothing where it cannot be drawn. */
export async function readCorners(source: string): Promise<number[] | undefined> {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d', { willReadFrequently: true });

    if (!context) {
        return undefined;
    }
    const image = new Image();
    image.src = source;
    await image.decode();
    context.drawImage(image, 0, 0, size, size);

    return [
        [0, 0],
        [size - 1, 0],
        [0, size - 1],
        [size - 1, size - 1],
    ].map(([x, y]) => context.getImageData(x, y, 1, 1).data[3]);
}

/** Checks a chosen file, including by drawing it to find a painted background. */
export async function readCustomShape(file: File, corners = readCorners): Promise<CustomShapeResult> {
    if (!file.name.toLowerCase().endsWith('.svg') && file.type !== 'image/svg+xml') {
        return { error: 'type' };
    }
    if (file.size > maxBytes) {
        return { error: 'size' };
    }

    const result = parseCustomShape(await file.text());
    if ('error' in result) {
        return result;
    }

    try {
        const alphas = await corners(customShapeUrl(result.markup, 'white'));
        // A drawing may reach one or two corners, but not be opaque in all four.
        if (alphas?.every((alpha) => alpha > 0)) {
            return { error: 'background' };
        }
    } catch {
        return { error: 'invalid' };
    }

    return result;
}
