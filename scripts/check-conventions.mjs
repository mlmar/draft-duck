import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import ts from 'typescript';

const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], {
    encoding: 'utf8'
}).split('\0');
const generatedRouteTree = 'app/client/src/routeTree.gen.ts';

/** Check ternary operands. A separate expression in a JSX child is its own decision. */
function checkConditionals(source, node = source) {
    if (ts.isConditionalExpression(node)) {
        const operands = [node.condition, node.whenTrue, node.whenFalse];
        if (operands.some((operand) => ts.isConditionalExpression(ts.skipOuterExpressions(operand)))) {
            const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
            console.error(`${source.fileName}:${line + 1} Nested ternary expression`);
            process.exitCode = 1;
        }
    }

    ts.forEachChild(node, (child) => checkConditionals(source, child));
}

for (const file of new Set(files)) {
    if (!/\.(?:[cm]?js|tsx?)$/.test(file) || file === generatedRouteTree || !existsSync(file)) continue;

    const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest);
    checkConditionals(source);
}
