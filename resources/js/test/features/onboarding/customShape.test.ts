import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { customShapeUrl, maxBytes, parseCustomShape, readCustomShape } from '@/features/onboarding/customShape';

const svg = (body: string, attributes = 'viewBox="0 0 100 100"') =>
    `<svg xmlns="http://www.w3.org/2000/svg" ${attributes}>${body}</svg>`;

const circle = '<circle cx="50" cy="50" r="40" fill="currentColor"/>';

const transparent = () => Promise.resolve([0, 0, 0, 0]);

const file = (text: string, name = 'mascot.svg', type = 'image/svg+xml') => new File([text], name, { type });

const markup = (text: string) => {
    const result = parseCustomShape(text);
    if ('error' in result) {
        throw new Error(result.error);
    }

    return result.markup;
};

describe('an own mascot', () => {
    it('accepts the template offered for download', async () => {
        const template = readFileSync('public/maestro-template-star.svg', 'utf8');

        expect(await readCustomShape(file(template), transparent)).toHaveProperty('markup');
    });

    it('accepts white, currentColor, gradients, and inherited fills', () => {
        const drawing = svg(
            '<defs><linearGradient id="g"><stop offset="0" stop-color="#FFF"/></linearGradient></defs>' +
                '<g fill="currentColor"><path d="M0 0h10v10z"/></g>' +
                '<circle cx="50" cy="50" r="10" fill="url(#g)" stroke="white"/>',
        );

        expect(parseCustomShape(drawing)).toHaveProperty('markup');
    });

    it.each([
        ['a script', '<script>alert(1)</script>' + circle, 'unsafe'],
        ['an event handler', '<circle r="4" fill="white" onload="alert(1)"/>', 'unsafe'],
        ['a link', '<a href="https://example.com">' + circle + '</a>', 'unsafe'],
        ['an outside image', '<image href="https://example.com/x.png"/>' + circle, 'unsafe'],
        ['foreign content', '<foreignObject><div>x</div></foreignObject>' + circle, 'unsafe'],
        ['a reference', '<use href="#a"/>' + circle, 'unsafe'],
        ['an animation', '<circle r="4" fill="white"><animate attributeName="r" to="9"/></circle>', 'unsafe'],
        ['an outside paint', '<circle r="4" fill="url(https://example.com/a.svg#g)"/>', 'color'],
        ['an outside url elsewhere', '<g transform="url(https://example.com)">' + circle + '</g>', 'unsafe'],
        ['a style sheet', '<style>circle{fill:red}</style>' + circle, 'style'],
        ['a style attribute', '<circle r="4" style="fill:white"/>', 'style'],
        ['text', '<text fill="white">hi</text>', 'unsupported'],
        ['another color', '<circle r="4" fill="#ff0000"/>', 'color'],
        ['a black default', '<circle r="4"/>', 'color'],
        ['a black gradient stop', '<defs><linearGradient id="g"><stop/></linearGradient></defs>' + circle, 'color'],
        ['a background', '<rect width="100%" height="100%" fill="white"/>' + circle, 'background'],
        ['nothing drawn', '<g></g>', 'empty'],
    ])('refuses %s', (_case, body, error) => {
        expect(parseCustomShape(svg(body))).toEqual({ error });
    });

    it('refuses what is not an SVG, has no size, or declares entities', () => {
        expect(parseCustomShape('<html></html>')).toEqual({ error: 'invalid' });
        expect(parseCustomShape('<svg')).toEqual({ error: 'invalid' });
        expect(parseCustomShape(svg(circle, ''))).toEqual({ error: 'viewbox' });
        expect(parseCustomShape('<!DOCTYPE svg [<!ENTITY a "aaaa">]>' + svg(circle))).toEqual({ error: 'unsafe' });
    });

    it('leaves editor metadata behind and keeps only what it knows', () => {
        const kept = markup(svg('<metadata><x/></metadata>' + circle.replace('<circle', '<circle data-name="a"')));

        expect(kept).not.toContain('metadata');
        expect(kept).not.toContain('data-name');
        expect(kept).toContain('<circle');
    });

    it('takes its size from width and height when there is no viewBox', () => {
        expect(markup(svg(circle, 'width="80" height="60"'))).toContain('viewBox="0 0 80 60"');
    });

    it('is shown as an image in the chosen color', () => {
        const url = customShapeUrl(markup(svg(circle, 'viewBox="0 0 10 10" color="white"')), '#2380f5');
        const shown = decodeURIComponent(url.split(',')[1]);

        expect(url.startsWith('data:image/svg+xml')).toBe(true);
        expect(shown).toContain('color="#2380f5"');
        expect(shown).not.toContain('color="white"');
    });

    it('refuses other files, large ones, and a painted background', async () => {
        const png = file('x', 'mascot.png', 'image/png');
        const large = file(svg(circle) + ' '.repeat(maxBytes));

        expect(await readCustomShape(png, transparent)).toEqual({ error: 'type' });
        expect(await readCustomShape(large, transparent)).toEqual({ error: 'size' });
        expect(await readCustomShape(file(svg(circle)), () => Promise.resolve([255, 255, 255, 255]))).toEqual({
            error: 'background',
        });
        expect(await readCustomShape(file(svg(circle)), () => Promise.resolve([255, 0, 0, 0]))).toHaveProperty(
            'markup',
        );
        expect(await readCustomShape(file(svg(circle)), () => Promise.reject(new Error('broken')))).toEqual({
            error: 'invalid',
        });
    });
});
