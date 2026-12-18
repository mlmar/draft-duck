import type { YahooCategory, YahooRosterBuild } from './types.ts';
import type { DraftProfile } from '../types.ts';
import { yahooBuildWeight } from './categories.ts';

/** Weight the manager’s league percentiles by the saved priorities. */
export function scoreYahooRosterFit(
    categories: YahooCategory[],
    build: YahooRosterBuild | undefined,
    profile: DraftProfile
) {
    const evidence = categories.flatMap(({ id, key, label }) => {
        if (!key) return [];
        const weight = yahooBuildWeight(profile, key);
        if (weight <= 0) return [];

        const percentile = build?.strengths[id] ?? null;
        const peers = (build?.ranks ?? []).filter(({ categoryId }) => categoryId === id).map(({ teamKey }) => teamKey);
        return [{ id, label, weight, percentile, peers }];
    });

    if (
        !build ||
        !evidence.length ||
        evidence.some(({ percentile, peers }) => percentile === null || peers.length < 2)
    ) {
        return { score: null, verdict: 'Fit unavailable', coverage: 'unavailable' as const, evidence };
    }

    const weightSum = evidence.reduce((sum, { weight }) => sum + weight, 0);
    const score = evidence.reduce((sum, { weight, percentile }) => sum + weight * (percentile ?? 0), 0) / weightSum;
    const partialTeams = new Set(build.teams.filter(({ partial }) => partial).map(({ teamKey }) => teamKey));
    const partial = evidence.some(
        ({ peers }) => peers.length !== build.teams.length || peers.some((key) => partialTeams.has(key))
    );
    let verdict = 'Moderate fit';
    const strength = rosterStrength(score);
    if (strength === 'strong') verdict = 'Strong fit';
    else if (strength === 'weak') verdict = 'Poor fit';

    return { score, verdict, coverage: partial ? ('partial' as const) : ('complete' as const), evidence };
}

export function rosterStrength(percentile: number | null): 'strong' | 'weak' | 'middle' | 'unavailable' {
    if (percentile === null) return 'unavailable';
    if (percentile >= 200 / 3) return 'strong';
    if (percentile <= 100 / 3) return 'weak';
    return 'middle';
}

export type RosterFit = ReturnType<typeof scoreYahooRosterFit>;
/** Only compare scenarios whose scores are based on the same measured teams and categories. */
export function comparableRosterFits(actual: RosterFit, scenario: RosterFit) {
    if (actual.score === null || scenario.score === null || actual.evidence.length !== scenario.evidence.length) {
        return false;
    }

    return actual.evidence.every(({ id, peers }) => {
        const after = scenario.evidence.find((row) => row.id === id);
        return after?.peers.length === peers.length && peers.every((peer) => after.peers.includes(peer));
    });
}
