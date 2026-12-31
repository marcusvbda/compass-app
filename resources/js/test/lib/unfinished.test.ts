// @vitest-environment node
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it, onTestFinished } from 'vitest';
import { standIn, unfinished } from '@/lib/unfinished';

const source = join(process.cwd(), 'resources/js');

/** Every text written in the application's code, tests and the registry itself apart. */
function textsInCode() {
    const texts = new Set<string>();
    const visit = (node: ts.Node) => {
        if (ts.isStringLiteral(node)) {
            texts.add(node.text);
        }
        ts.forEachChild(node, visit);
    };
    readdirSync(source, { recursive: true, encoding: 'utf8' })
        .filter((file) => /\.tsx?$/.test(file) && !file.startsWith('test/') && file !== join('lib', 'unfinished.ts'))
        .forEach((file) =>
            visit(ts.createSourceFile(file, readFileSync(join(source, file), 'utf8'), ts.ScriptTarget.Latest)),
        );

    return texts;
}

function checkRelease(registry: string) {
    const directory = mkdtempSync(join(tmpdir(), 'registry-'));
    onTestFinished(() => rmSync(directory, { recursive: true }));
    const file = join(directory, 'unfinished.ts');
    writeFileSync(file, `export const unfinished = ${registry} as const;\n`);
    const { status, stdout, stderr } = spawnSync(process.execPath, ['scripts/check-release.mjs', file], {
        encoding: 'utf8',
    });

    return { status, said: stdout + stderr };
}

describe('the registry of what is unfinished', () => {
    it('lists nothing that the application no longer uses', () => {
        const texts = textsInCode();

        expect(Object.keys(unfinished).filter((item) => !texts.has(item))).toEqual([]);
    });

    it('refuses, in the type check, an item it does not list', () => {
        // @ts-expect-error The registry has no such item.
        expect(standIn('not-in-the-registry', 1)).toBe(1);
    });
});

describe('check:release', () => {
    it('fails while something is unfinished, and says what', () => {
        const { status, said } = checkRelease(`{ 'some-page': 'Open the page.', other: 'Do the rest.' }`);

        expect(status).toBe(1);
        expect(said).toContain('some-page: Open the page.');
        expect(said).toContain('other: Do the rest.');
    });

    it('passes once nothing is', () => {
        expect(checkRelease('{}').status).toBe(0);
    });

    it('reads the real registry', () => {
        const { status, stderr } = spawnSync(process.execPath, ['scripts/check-release.mjs'], { encoding: 'utf8' });
        const items = Object.keys(unfinished);

        expect(status).toBe(items.length > 0 ? 1 : 0);
        items.forEach((item) => expect(stderr).toContain(`- ${item}: `));
    });
});
