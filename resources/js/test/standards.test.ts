// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const root = process.cwd();

function files(directory: string, extension: string): string[] {
    return readdirSync(join(root, directory), { recursive: true, encoding: 'utf8' })
        .filter((name) => name.endsWith(extension))
        .map((name) => join(directory, name));
}

const read = (file: string) => readFileSync(join(root, file), 'utf8');

const rawColor = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab)\(/i;

/** The attributes whose value a person reads or hears. */
const spokenAttributes = new Set(['alt', 'aria-label', 'label', 'placeholder', 'title']);

function hardcodedText(file: string): string[] {
    const found: string[] = [];
    const visit = (node: ts.Node) => {
        if (ts.isJsxText(node) && /\p{L}/u.test(node.text)) {
            found.push(node.text.trim());
        }
        if (
            ts.isJsxAttribute(node) &&
            spokenAttributes.has(node.name.getText()) &&
            node.initializer &&
            ts.isStringLiteral(node.initializer) &&
            // An empty `alt` marks a decorative image and says nothing.
            /\p{L}/u.test(node.initializer.text)
        ) {
            found.push(node.initializer.text);
        }
        ts.forEachChild(node, visit);
    };

    visit(ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX));

    return found;
}

// Third-party code is kept as it came: see its README.
const vendored = join('resources/js/components/liquid-glass', '/');

const components = ['components', 'features', 'layouts', 'pages']
    .flatMap((folder) => files(`resources/js/${folder}`, '.tsx'))
    .filter((file) => !file.startsWith(vendored));

describe('standards', () => {
    it.each(components)('%s has no hardcoded text', (file) => {
        expect(hardcodedText(file)).toEqual([]);
    });

    it.each([...components, ...files('resources/css', '.css')].filter((file) => !file.endsWith('tokens.css')))(
        '%s has no raw color',
        (file) => {
            expect(read(file)).not.toMatch(rawColor);
        },
    );

    it('takes Zod from its light entry point, which the first load can afford', () => {
        const classic = ['.ts', '.tsx']
            .flatMap((extension) => files('resources/js', extension))
            .filter((file) => !file.startsWith(join('resources/js', 'test')))
            .filter((file) => /from 'zod'/.test(read(file)));

        expect(classic).toEqual([]);
    });

    it('paints the favicon and the browser chrome with the tokens', () => {
        const tokens = read('resources/css/tokens.css');
        const token = (name: string) => new RegExp(`--color-${name}: (#[0-9a-f]+);`).exec(tokens)?.[1];

        expect(read('public/favicon.svg')).toContain(`fill="${token('brand')}"`);
        expect(read('resources/views/app.html')).toContain(`content="${token('ink')}"`);
    });
});
