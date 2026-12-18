import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

// Dated plans and frozen experiment reports intentionally reference older revisions.
const required = [
    'AGENTS.md',
    'CONTRIBUTING.md',
    'README.md',
    'PRODUCT.md',
    'DESIGN.md',
    '.github/pull_request_template.md',
    'docs/README.md',
    'docs/00-product-and-stack.md',
    'docs/deploy.md',
    'docs/M2-ranking-engine.md',
    'docs/architecture/README.md',
    'docs/engineering/feature-development.md',
    'docs/engineering/testing.md',
    'docs/engineering/pull-requests.md'
];
const files = new Set(required);
for (const folder of ['docs/architecture', 'docs/engineering', 'docs/features']) {
    for (const file of readdirSync(folder, { recursive: true }))
        if (file.endsWith('.md')) files.add(join(folder, file));
}
for (const file of files) {
    if (!existsSync(file)) {
        console.error('Missing required document ' + file);
        process.exitCode = 1;
        continue;
    }
    const markdown = readFileSync(file, 'utf8').replace(/^```[^]*?^```/gm, '');
    for (const [, link] of markdown.matchAll(/\]\(([^)\s]+)\)/g)) {
        if (/^(?:[a-z]+:|#)/i.test(link)) continue;
        const target = resolve(dirname(file), decodeURIComponent(link.split('#')[0]));
        if (!existsSync(target)) {
            console.error(file + ' links to missing ' + link);
            process.exitCode = 1;
        }
    }
}
if (!process.exitCode) console.log('Checked ' + files.size + ' current documents.');
