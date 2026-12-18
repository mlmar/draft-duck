import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createYahooRead } from './transport.ts';

test('releases unread Yahoo error bodies without retrying permanent failures', async () => {
    for (const [status, code] of [
        [401, 'YAHOO_RECONNECT'],
        [404, 'YAHOO_UPSTREAM']
    ] as const) {
        let cancellations = 0;
        const read = createYahooRead('test-token', async () => {
            const body = new ReadableStream({
                cancel() {
                    cancellations++;
                }
            });
            return new Response(body, { status });
        });

        await assert.rejects(read('users'), { code });
        assert.equal(cancellations, 1);
    }
});
