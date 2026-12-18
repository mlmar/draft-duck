import type { DraftProfile } from '../types.ts';
import { TUNER_NEUTRAL } from '../profile/tuners.ts';
import { rosterCategoryRate, rosterRateDelta, type YahooRosterOpportunity } from './roster.ts';
import type { YahooCategory, YahooRosterBuild, YahooProduction, YahooValues } from './types.ts';
import { valueFor, yahooBuildWeight } from './categories.ts';
import { rosterStrength, scoreYahooRosterFit } from './fit.ts';
import { isNamedBuildVisible, NAMED_BUILD_IDS, type NamedBuildId } from '../profile/named-builds.ts';

export type RosterAction = 'unavailable' | 'outside' | 'deprioritize' | 'maintain' | 'improve' | 'consider';
export function categoryBuildPriority(category: YahooCategory, profile: DraftProfile) {
    const { key } = category;
    if (!key) return { stance: 'unsupported' as const, weight: 0 };
    if (!profile.enabledCats.includes(key)) return { stance: 'disabled' as const, weight: 0 };

    const stance = profile.stances[key] ?? 'neutral';
    return { stance, weight: yahooBuildWeight(profile, key) };
}

export function yahooPlayerPriorityIds(categories: YahooCategory[], profile: DraftProfile | null) {
    const ids = new Set<string>();
    if (!profile) return ids;

    for (const { id, key } of categories) {
        if (key && yahooBuildWeight(profile, key) > TUNER_NEUTRAL) ids.add(id);
    }

    return ids;
}

/** Show up to three strengths, prioritizing emphasized categories. Only those priorities can flag weaknesses. */
export function yahooPlayerImpact(
    categories: YahooCategory[],
    player: YahooProduction,
    rosterRates: YahooValues,
    priorityIds: ReadonlySet<string>
) {
    const strengths = [];
    const weaknesses: YahooCategory[] = [];
    const unavailablePriorities: YahooCategory[] = [];
    let comparable = false;

    for (const category of categories) {
        if (!category.key) continue;

        const rate = rosterCategoryRate(category, [player]);
        const baseline = valueFor(rosterRates, category.id);
        const priority = priorityIds.has(category.id);

        if (rate === null || baseline === null) {
            if (priority) unavailablePriorities.push(category);
            continue;
        }

        comparable = true;
        const delta = rosterRateDelta(category, rate, baseline);
        if (delta > 0) strengths.push({ category, priority });
        if (delta < 0 && priority) weaknesses.push(category);
    }

    if (!comparable) return null;

    strengths.sort((a, b) => Number(b.priority) - Number(a.priority));
    return { strengths: strengths.slice(0, 3), weaknesses, unavailablePriorities };
}

function rosterStrategyAction(
    priority: ReturnType<typeof categoryBuildPriority>,
    strength: ReturnType<typeof rosterStrength>
): RosterAction | null {
    if (priority.stance === 'disabled' || priority.stance === 'unsupported') return null;
    if (strength === 'unavailable') return 'unavailable';
    if (priority.stance === 'punt') return strength === 'strong' ? 'outside' : 'deprioritize';
    if (priority.weight === 0) return null;
    if (strength === 'strong') return 'maintain';
    if (strength === 'weak') return 'improve';
    return 'consider';
}

/** Interpret the same measured roster against one build's actual category priorities. */
export function prioritizeRoster(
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
        const strength = rosterStrength(percentile);
        const action = rosterStrategyAction(priority, strength);
        return { category, priority, percentile, strength, action, shortfall: shortfalls.get(category.id) ?? null };
    });

    return rows.sort((left, right) => {
        if (left.action !== 'improve') return right.action === 'improve' ? 1 : 0;
        if (right.action !== 'improve') return -1;

        const byWeight = right.priority.weight - left.priority.weight;
        if (byWeight !== 0) return byWeight;
        if (left.shortfall === null) return right.shortfall === null ? 0 : 1;
        if (right.shortfall === null) return -1;
        return left.shortfall - right.shortfall;
    });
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
        .filter(({ percentile }) => rosterStrength(percentile) === 'strong')
        .sort((left, right) => right.percentile - left.percentile);

    // Address higher-priority categories first when several categories rank in the bottom third.
    const [gap] = measured
        .filter(({ percentile }) => rosterStrength(percentile) === 'weak')
        .sort((left, right) => right.weight - left.weight || left.percentile - right.percentile);

    return {
        strongest,
        gap,
        hasWeightedCategories: weighted.length > 0,
        hasMeasurements: measured.length > 0,
        complete: actual?.coverage === 'complete' && weighted.length === measured.length
    };
}

/** The editor supplies the same conversion used when a manager applies the winning preset. */
export function rankRosterPresets(
    categories: YahooCategory[],
    profile: DraftProfile,
    actual: YahooRosterBuild | undefined,
    rosterPresetProfile: (profile: DraftProfile, preset: NamedBuildId) => DraftProfile
) {
    const comparison = categories.filter(({ key }) => key !== null && profile.enabledCats.includes(key));
    const enabled = comparison.flatMap(({ key }) => (key ? [key] : []));
    const eligible = enabled.length ? NAMED_BUILD_IDS.filter((id) => isNamedBuildVisible(id, enabled)) : [];
    const evidence = comparison.map(({ id, label, key }) => ({
        key,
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
        if (rosterStrength(fit.score) !== 'weak') qualifying.add(id);
    }
    const ranked = eligible.sort((left, right) => (scores.get(right) ?? -1) - (scores.get(left) ?? -1));
    const [top] = ranked;
    const best = top === undefined ? undefined : scores.get(top);
    const winners = ranked.filter((id) => scores.has(id) && scores.get(id) === best);
    const alternatives = ranked.filter((id) => scores.get(id) !== best && qualifying.has(id)).slice(0, 2);

    return { winners, alternatives, ranked, scores, evidence };
}
