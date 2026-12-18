import { measureRosterImpact } from '@draft-duck/core';

const deltaFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1, signDisplay: 'exceptZero' });

export type CategoryImpact = {
    delta: string;
    direction: 'improved' | 'declined';
};

export type BuildImpact = ReturnType<typeof measureBuildImpact>;

export function measureBuildImpact(...args: Parameters<typeof measureRosterImpact>) {
    const impact = measureRosterImpact(...args);
    const changes = new Map<string, CategoryImpact>();
    for (const [id, { delta, shooting, direction }] of impact.changes) {
        const formatted = deltaFormat.format(delta);
        changes.set(id, { delta: shooting ? formatted + ' pp' : formatted, direction });
    }
    return { changes, weighted: impact.weighted };
}
