import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cycles, dependencies, violation } from './architecture.mjs';

test('reads imports, re-exports and lazy module edges', () => {
    assert.deepEqual(
        dependencies('page.ts', "import type {A} from './a'; export * from '@/b'; const load=()=>import('./c');"),
        ['./a', '@/b', './c']
    );
});

test('rejects reversed dependencies including type-only presentation links', () => {
    const root = 'app/client/src/';
    const model = root + 'features/draft/model/board.ts';
    for (const target of ['features/team/api/yahoo.ts', 'features/draft/table.tsx', 'routes/draft.tsx']) {
        assert.ok(violation(model, '@/' + target, root + target));
    }
    assert.ok(violation(root + 'shared/utils.ts', '../features/draft', model));
    assert.ok(violation(model, '@draft-duck/core/csv'));
    assert.ok(violation(model, '../../api/src/app.ts', 'app/api/src/app.ts'));
    assert.ok(violation('app/core/src/index.ts', 'node:fs'));
    assert.equal(violation(model, '@draft-duck/core'), undefined);
    assert.equal(violation('app/api/src/rankings/datasets.ts', '@draft-duck/core/csv'), undefined);
});

test('distinguishes shared dependencies from a circular path', () => {
    const graph = new Map([
        ['a', ['b', 'c']],
        ['b', ['c']]
    ]);
    assert.deepEqual(cycles(graph), []);
    graph.set('c', ['b']);
    assert.deepEqual(cycles(graph), ['b -> c -> b']);
});

test('keeps services between HTTP routes and integration details', () => {
    const routes = 'app/api/src/yahoo/leagues/routes.ts';
    assert.ok(violation(routes, '../provider/client.ts', 'app/api/src/yahoo/provider/client.ts'));
    assert.equal(violation(routes, './service.ts', 'app/api/src/yahoo/leagues/service.ts'), undefined);
    assert.ok(violation('app/client/src/features/team/model/fit.ts', 'react'));
    assert.ok(
        violation('app/core/src/league/fit.ts', '../../experiments/ranking.ts', 'app/core/experiments/ranking.ts')
    );
});
