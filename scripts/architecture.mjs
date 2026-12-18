import { isBuiltin } from 'node:module';
import path from 'node:path';
import ts from 'typescript';

const client = 'app/client/src/';
const core = 'app/core/src/';
const api = 'app/api/src/';

function clientRule(from, to) {
    const [layer, feature] = from.split('/');
    const [target, other] = to.split('/');
    if (layer === 'features' && target === 'features' && feature !== other)
        return 'Compose sibling features at the route or extract common behavior.';
    if (layer === 'shared' && target !== 'shared')
        return 'Keep shared code independent of features and application state.';
    if (layer === 'build' && !['build', 'shared'].includes(target))
        return 'Keep build editing independent of features.';
    if (layer === 'features' && !['features', 'shared', 'build'].includes(target))
        return 'Pass navigation and application state into the feature.';
    if (from.includes('/model/') && (/\.tsx$/.test(to) || to.includes('/components/') || to.includes('/ui/')))
        return 'Move presentation types to the model.';
}

export function violation(file, specifier, target) {
    const browser = file.startsWith(client);
    const domain = file.startsWith(core) && !file.startsWith(core + 'adapters/csv/');
    if ((browser || domain) && (isBuiltin(specifier) || specifier.startsWith('csv-parse')))
        return 'Use Node dependencies only in infrastructure adapters.';
    if (browser && file.includes('/model/') && /^(react|react-dom|@tanstack)(\/|$)/.test(specifier)) {
        return 'Keep React and queries outside pure feature models.';
    }
    if (specifier.startsWith('@draft-duck/')) {
        if (specifier === '@draft-duck/core' && !file.startsWith(core)) return;
        if (file.startsWith(api) && specifier === '@draft-duck/core/csv') return;
        return 'Use the public core entry point. Only the API may use core/csv.';
    }
    if (domain && !specifier.startsWith('.') && !specifier.startsWith('@/') && specifier !== 'zod')
        return 'Keep framework and infrastructure dependencies out of core.';
    if (!target) return;
    if (!target.startsWith('app/') || file.split('/')[1] !== target.split('/')[1])
        return 'Use core package exports or the HTTP API across workspaces.';
    if (file.startsWith(core) && !target.startsWith(core) && !target.startsWith('app/core/config/'))
        return 'Keep experiments outside the production graph.';
    if (domain && target.startsWith(core + 'adapters/')) return 'Keep the domain independent of adapters.';
    if (browser && !target.startsWith(client)) return 'Keep browser imports inside client source.';
    if (browser && target.startsWith(client)) return clientRule(file.slice(client.length), target.slice(client.length));
    if (file.startsWith(api)) {
        if (file.endsWith('/routes.ts') && target.includes('/provider/'))
            return 'Access provider adapters through the request service.';
        if (!target.startsWith(api)) return 'Keep server fixtures and test helpers outside production.';

        if (file.includes('/provider/') && /\/(auth|leagues)\//.test(target))
            return 'Keep provider adapters independent of application services.';
        if (!file.endsWith('routes.ts') && !file.endsWith('app.ts') && target.endsWith('/routes.ts'))
            return 'Register routes from the composition root.';
    }
}

// Include type imports, re-exports and literal dynamic imports in the boundary check.
export function dependencies(file, source) {
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest);
    const result = [];
    function visit(node) {
        let spec;
        if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) spec = node.moduleSpecifier;
        if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) spec = node.argument.literal;
        if (
            ts.isCallExpression(node) &&
            (node.expression.kind === ts.SyntaxKind.ImportKeyword || node.expression.getText(tree) === 'require')
        )
            spec = node.arguments[0];
        if (spec && ts.isStringLiteralLike(spec)) result.push(spec.text);
        ts.forEachChild(node, visit);
    }
    visit(tree);
    return result;
}

export function cycles(graph) {
    const done = new Set();
    const stack = new Set();
    const errors = [];

    function visit(file) {
        if (stack.has(file)) {
            const chain = [...stack];
            errors.push([...chain.slice(chain.indexOf(file)), file].join(' -> '));
            return;
        }
        if (done.has(file)) return;
        stack.add(file);
        for (const target of graph.get(file) ?? []) visit(target);
        stack.delete(file);
        done.add(file);
    }
    for (const file of graph.keys()) visit(file);
    return errors;
}

export function inspectWorkspace(workspace) {
    const root = path.resolve('app', workspace);
    const config = ts.readConfigFile(path.join(root, 'tsconfig.json'), ts.sys.readFile);
    if (config.error) throw new Error(ts.flattenDiagnosticMessageText(config.error.messageText, ' '));
    const { fileNames, options, errors: diagnostics } = ts.parseJsonConfigFileContent(config.config, ts.sys, root);
    if (diagnostics.length) throw new Error(ts.flattenDiagnosticMessageText(diagnostics[0].messageText, ' '));
    const graph = new Map();
    const errors = [];
    for (const filename of fileNames) {
        const file = path.relative(process.cwd(), filename).split(path.sep).join('/');
        if (!file.startsWith('app/' + workspace + '/src/') || /\.(test|spec|gen|d)\.tsx?$/.test(file)) continue;
        const edges = [];
        graph.set(file, edges);
        for (const spec of dependencies(file, ts.sys.readFile(filename))) {
            const resolved = ts.resolveModuleName(spec, filename, options, ts.sys).resolvedModule;
            let target;
            if (
                resolved &&
                (!resolved.isExternalLibraryImport ||
                    !resolved.resolvedFileName.includes(path.sep + 'node_modules' + path.sep))
            ) {
                target = path.relative(process.cwd(), resolved.resolvedFileName).split(path.sep).join('/');
                edges.push(target);
            }
            const problem = violation(file, spec, target);
            if (problem) errors.push(file + ' imports ' + spec + '. ' + problem);
        }
    }
    return [...errors, ...cycles(graph).map((chain) => 'Break circular dependency ' + chain)];
}
