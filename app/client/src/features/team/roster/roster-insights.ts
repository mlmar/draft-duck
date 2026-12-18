import { orderedLeagueCategories } from '@/shared/categories/category-order';
import { applyArchetype, profileToBuildDraft, buildDraftToProfile } from '@/build/model/build-draft';
import {
    NAMED_BUILDS,
    ordinal,
    scoreYahooRosterFit,
    type CatStance,
    type DraftProfile,
    type NamedBuildId,
    type YahooCategory,
    type YahooRosterBuild,
    prioritizeRoster,
    categoryBuildPriority as priorityFor,
    rankRosterPresets,
    rosterStrength,
    type RosterAction
} from '@draft-duck/core';

export { comparableRosterFits, summarizeRosterFit } from '@draft-duck/core';

export const priorityLabels: Record<CatStance, string> = {
    need: 'Need',
    neutral: 'Neutral',
    punt: 'Punt',
    custom: 'Custom'
};

const strengths = { strong: 'Strong', weak: 'Weak', middle: 'Middle', unavailable: 'Unavailable' };
const actions: Record<RosterAction, string> = {
    unavailable: 'Roster strength unavailable',
    outside: 'Strength outside strategy',
    deprioritize: 'Deprioritize',
    maintain: 'Maintain',
    improve: 'Improve',
    consider: 'Consider improving'
};

export function strengthLabel(percentile: number | null) {
    return strengths[rosterStrength(percentile)];
}

function labeledPriority(priority: ReturnType<typeof priorityFor>) {
    const labels = { ...priorityLabels, unsupported: 'Unsupported', disabled: 'Disabled' };
    return { ...priority, label: labels[priority.stance] };
}

export function categoryBuildPriority(category: YahooCategory, profile: DraftProfile) {
    return labeledPriority(priorityFor(category, profile));
}

export function rosterStrategyRows(...args: Parameters<typeof prioritizeRoster>) {
    return prioritizeRoster(...args).map((row) => ({
        ...row,
        priority: labeledPriority(row.priority),
        strength: strengths[row.strength],
        actionId: row.action,
        action: row.action ? actions[row.action] : null
    }));
}

export function rosterPresetProfile(profile: DraftProfile, preset: NamedBuildId): DraftProfile {
    return buildDraftToProfile(applyArchetype(profileToBuildDraft(profile), preset));
}

export type RosterFit = ReturnType<typeof scoreYahooRosterFit>;

export function fitLabel(fit: RosterFit) {
    return fit.score === null ? fit.verdict : `${fit.verdict} (${Math.round(fit.score)}/100)`;
}

/** Compare eligible presets on one evidence set, using the same conversion as Apply. */
export function closestRosterPresets(categories: YahooCategory[], profile: DraftProfile, actual?: YahooRosterBuild) {
    const result = rankRosterPresets(categories, profile, actual, rosterPresetProfile);
    const evidence = orderedLeagueCategories(result.evidence).map(({ label, percentile, comparableTeams }) => ({
        label,
        percentile,
        comparableTeams
    }));

    return { ...result, evidence };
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
