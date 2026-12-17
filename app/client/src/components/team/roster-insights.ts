import { orderedLeagueCategories } from '@/lib/category-order';
import { applyArchetype, profileToQuizDraft, quizDraftToProfile } from '@/lib/quiz';
import {
    isNamedBuildVisible,
    NAMED_BUILD_IDS,
    NAMED_BUILDS,
    ordinal,
    scoreYahooRosterFit,
    yahooBuildWeight,
    type CatStance,
    type DraftProfile,
    type NamedBuildId,
    type YahooCategory,
    type YahooRosterBuild,
    type YahooRosterOpportunity
} from '@draft-duck/core';

export const priorityLabels: Record<CatStance, string> = {
    need: 'Need',
    neutral: 'Neutral',
    punt: 'Punt',
    custom: 'Custom'
};

// Use the same cutoffs for the chart labels and roster insights.
export function strengthLabel(percentile: number | null) {
    if (percentile === null) return 'Unavailable';
    if (percentile >= 200 / 3) return 'Strong';
    if (percentile <= 100 / 3) return 'Weak';
    return 'Middle';
}

export function categoryBuildPriority(category: YahooCategory, profile: DraftProfile) {
    const { key } = category;
    if (!key) return { stance: 'unsupported' as const, label: 'Unsupported', weight: 0 };
    if (!profile.enabledCats.includes(key)) return { stance: 'disabled' as const, label: 'Disabled', weight: 0 };

    const stance = profile.stances[key] ?? 'neutral';
    return { stance, label: priorityLabels[stance], weight: yahooBuildWeight(profile, key) };
}

function rosterStrategyAction(
    priority: ReturnType<typeof categoryBuildPriority>,
    strength: ReturnType<typeof strengthLabel>
) {
    if (priority.stance === 'disabled' || priority.stance === 'unsupported') return null;
    if (strength === 'Unavailable') return 'Roster strength unavailable';
    if (priority.stance === 'punt') return strength === 'Strong' ? 'Strength outside strategy' : 'Deprioritize';
    if (priority.weight === 0) return null;
    if (strength === 'Strong') return 'Maintain';
    if (strength === 'Weak') return 'Improve';
    return 'Consider improving';
}

/** Interpret the same measured roster against one build's actual category priorities. */
export function rosterStrategyRows(
    categories: YahooCategory[],
    profile: DraftProfile,
    actual?: YahooRosterBuild,
    opportunities?: YahooRosterOpportunity[]
) {
    const shortfalls = new Map(
        opportunities?.map(({ category, relativeShortfall }) => [category.id, relativeShortfall])
    );
    const rows = categories.map((category) => {
        const priority = categoryBuildPriority(category, profile);
        const percentile = actual?.strengths[category.id] ?? null;
        const strength = strengthLabel(percentile);
        const action = rosterStrategyAction(priority, strength);
        return { category, priority, percentile, strength, action, shortfall: shortfalls.get(category.id) ?? null };
    });

    return rows.sort((left, right) => {
        if (left.action !== 'Improve') return right.action === 'Improve' ? 1 : 0;
        if (right.action !== 'Improve') return -1;

        const byWeight = right.priority.weight - left.priority.weight;
        if (byWeight !== 0) return byWeight;
        if (left.shortfall === null) return right.shortfall === null ? 0 : 1;
        if (right.shortfall === null) return -1;
        return left.shortfall - right.shortfall;
    });
}

export function rosterPresetProfile(profile: DraftProfile, preset: NamedBuildId): DraftProfile {
    return quizDraftToProfile(applyArchetype(profileToQuizDraft(profile), preset));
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

export type RosterFit = ReturnType<typeof scoreYahooRosterFit>;

export function fitLabel(fit: RosterFit) {
    return fit.score === null ? fit.verdict : `${fit.verdict} (${Math.round(fit.score)}/100)`;
}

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

/** Compare eligible presets on one evidence set, using the same conversion as Apply. */
export function closestRosterPresets(categories: YahooCategory[], profile: DraftProfile, actual?: YahooRosterBuild) {
    const comparison = categories.filter(({ key }) => key !== null && profile.enabledCats.includes(key));
    const enabled = comparison.flatMap(({ key }) => (key ? [key] : []));
    const eligible = enabled.length ? NAMED_BUILD_IDS.filter((id) => isNamedBuildVisible(id, enabled)) : [];
    const evidence = orderedLeagueCategories(comparison).map(({ id, label }) => ({
        label,
        percentile: actual?.strengths[id] ?? null,
        comparableTeams: actual?.ranks.filter(({ categoryId }) => categoryId === id).length ?? 0
    }));

    const scores = new Map<NamedBuildId, number>();
    const qualifying = new Set<NamedBuildId>();
    if (
        !actual ||
        !evidence.length ||
        evidence.some(({ percentile, comparableTeams }) => percentile === null || comparableTeams < 2)
    ) {
        return {
            winners: [] as NamedBuildId[],
            alternatives: [] as NamedBuildId[],
            ranked: eligible,
            scores,
            evidence
        };
    }

    for (const id of eligible) {
        const fit = scoreYahooRosterFit(comparison, actual, rosterPresetProfile(profile, id));
        if (fit.score === null) continue;

        scores.set(id, Math.round(fit.score));
        if (fit.verdict !== 'Poor fit') qualifying.add(id);
    }
    const ranked = eligible.sort((left, right) => (scores.get(right) ?? -1) - (scores.get(left) ?? -1));
    const [top] = ranked;
    const best = top === undefined ? undefined : scores.get(top);
    const winners = ranked.filter((id) => scores.has(id) && scores.get(id) === best);
    const alternatives = ranked.filter((id) => scores.get(id) !== best && qualifying.has(id)).slice(0, 2);

    return { winners, alternatives, ranked, scores, evidence };
}

export type RosterPresetFit = ReturnType<typeof closestRosterPresets>;

/** Describe the leading preset using category ranks actually measured for this roster. */
export function rosterPresetRationale(
    id: NamedBuildId,
    categories: YahooCategory[],
    profile: DraftProfile,
    userTeamKey: string,
    roster: YahooRosterBuild
) {
    const { need, punt } = NAMED_BUILDS[id];
    if (!need.length && !punt.length) return 'Gives every enabled category equal weight.';

    const measured = categories.flatMap(({ id: categoryId, key, label }) => {
        if (!key || !profile.enabledCats.includes(key)) return [];

        const ranks = roster.ranks.filter((row) => row.categoryId === categoryId);
        const rank = ranks.find((row) => row.teamKey === userTeamKey)?.rank;
        const percentile = roster.strengths[categoryId];
        if (rank === undefined || percentile == null || ranks.length < 2) return [];

        return [{ key, label, percentile, detail: `${label} (${ordinal(rank)} of ${ranks.length})` }];
    });
    const focus = measured.filter(({ key }) => need.includes(key)).sort((a, b) => b.percentile - a.percentile)[0];
    const punted = measured.find(({ key }) => punt.includes(key));

    if (focus && punted) return `Emphasizes ${focus.detail} and punts ${punted.detail}.`;
    if (focus) return `Emphasizes ${focus.detail}.`;
    if (punted) return `Punts ${punted.detail}.`;
}
