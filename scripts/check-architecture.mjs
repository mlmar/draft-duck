import { inspectWorkspace } from './architecture.mjs';

const problems = ['core', 'client', 'api'].flatMap(inspectWorkspace);
if (problems.length) {
    console.error(problems.join('\n'));
    process.exitCode = 1;
} else console.log('Workspace boundaries and dependency graphs passed.');
