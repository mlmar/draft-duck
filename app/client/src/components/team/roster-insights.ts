import { yahooBuildWeight, type DraftProfile, type YahooCategory, type YahooRosterBuild } from '@draft-duck/core';

// Use the same cutoffs for the chart labels and roster insights.
export function strengthLabel(percentile: number | null) {
    if (percentile === null) return 'Unavailable';
    if (percentile >= 200 / 3) return 'Strong';
    if (percentile <= 100 / 3) return 'Weak';
    return 'Middle';
}

/** Highlight the strongest weighted category and the most important category in the bottom third. */
export function summarizeRosterFit(
    categories: YahooCategory[],
    profile: DraftProfile,
    userTeamKey: string,
    actual?: YahooRosterBuild
) {
    const weighted = categories.flatMap(({ id, key, label }) => {
        if (!key) return [];

        const weight = yahooBuildWeight(profile, key);
        return weight > 0 ? [{ id, label, weight }] : [];
    });

    const measured = weighted.flatMap(({ id, label, weight }) => {
        const percentile = actual?.strengths[id];
        if (percentile == null) return [];

        const ranks = actual?.ranks.filter(({ categoryId }) => categoryId === id) ?? [];
        const rank = ranks.find(({ teamKey }) => teamKey === userTeamKey)?.rank;
        if (rank === undefined) return [];

        return [{ label, weight, percentile, rank, comparableTeams: ranks.length }];
    });

    const [strongest] = measured
        .filter(({ percentile }) => strengthLabel(percentile) === 'Strong')
        .sort((left, right) => right.percentile - left.percentile);

    // Address higher-priority categories first when several categories rank in the bottom third.
    const [gap] = measured
        .filter(({ percentile }) => strengthLabel(percentile) === 'Weak')
        .sort((left, right) => right.weight - left.weight || left.percentile - right.percentile);

    return {
        strongest,
        gap,
        hasWeightedCategories: weighted.length > 0,
        hasMeasurements: measured.length > 0,
        complete: actual?.coverage === 'complete' && weighted.length === measured.length
    };
}
