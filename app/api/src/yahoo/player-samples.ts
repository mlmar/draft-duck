import type { YahooCategory, YahooLabPlayerSample, YahooSeasonStatSource } from '@draft-duck/core';
import { YahooLeagueError } from './transport.ts';

const PLAYER_STAT_BATCH_SIZE = 10;
const PLAYER_STAT_CONCURRENCY = 2;

/** Choose a common season source, then combine the usable samples across batches. */
export async function collectPlayerSamples(
    playerKeys: string[],
    categories: YahooCategory[],
    readSamples: (batch: string[], source: YahooSeasonStatSource) => Promise<Map<string, YahooLabPlayerSample>>
) {
    const batches: string[][] = [];
    for (let start = 0; start < playerKeys.length; start += PLAYER_STAT_BATCH_SIZE) {
        batches.push(playerKeys.slice(start, start + PLAYER_STAT_BATCH_SIZE));
    }

    // Bulk scoring can still use other batches after an upstream failure.
    const readBatch = async (batch: string[], source: YahooSeasonStatSource) => {
        try {
            return await readSamples(batch, source);
        } catch (error) {
            if (error instanceof YahooLeagueError && error.statusCode === 503) return null;
            if (error instanceof YahooLeagueError && error.statusCode === 502)
                return new Map<string, YahooLabPlayerSample>();
            throw error;
        }
    };

    const [first, ...remaining] = batches;
    let source: YahooSeasonStatSource = 'average_season';
    if (!first) return { source, samples: new Map<string, YahooLabPlayerSample>() };

    // Select one source for the whole comparison so every roster is measured on the same basis.
    let samples = await readBatch(first, source);
    if (samples) {
        const shootingKeys = categories.map(({ key }) => key).filter((key) => key === 'fgPct' || key === 'ftPct');
        const shootingCoverage = (rows: Map<string, YahooLabPlayerSample>) => {
            const values = [...rows.values()];
            return shootingKeys.filter((key) =>
                values.some((sample) => sample.status === 'ready' && sample.production.shooting[key] !== undefined)
            ).length;
        };

        const measured = shootingCoverage(samples);
        if (samples.size === 0 || measured < shootingKeys.length) {
            const totals = await readBatch(first, 'season');
            const preservesSamples = totals && [...samples.keys()].every((key) => totals.has(key));
            if (totals?.size && preservesSamples && (samples.size === 0 || shootingCoverage(totals) > measured)) {
                source = 'season';
                samples = totals;
            }
        }
    }

    const combined = new Map(samples);
    for (let start = 0; start < remaining.length; start += PLAYER_STAT_CONCURRENCY) {
        const group = remaining.slice(start, start + PLAYER_STAT_CONCURRENCY);
        const results = await Promise.all(group.map((batch) => readBatch(batch, source)));
        for (const result of results) {
            for (const [key, sample] of result ?? []) combined.set(key, sample);
        }
    }

    return { source, samples: combined };
}
