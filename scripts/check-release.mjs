// Fails while the registry of unfinished items has anything in it, and lists what is left. Run it
// before a release: see docs/runbook.md. Another registry can be given, which its test does.
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const registry = resolve(process.argv[2] ?? 'resources/js/lib/unfinished.ts');
const { unfinished } = await import(pathToFileURL(registry).href);
const items = Object.entries(unfinished);

if (items.length > 0) {
    console.error(`Not ready to release. ${items.length} unfinished:\n`);
    for (const [item, description] of items) {
        console.error(`- ${item}: ${description}`);
    }
    process.exit(1);
}

console.log('Ready to release: nothing is unfinished.');
