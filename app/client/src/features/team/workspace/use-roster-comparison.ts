import { closestRosterPresets } from '@/features/team/roster/roster-insights';
import { DEFAULT_BUILD_DRAFT, buildDraftToProfile, setCustomCats } from '@/build/model/build-draft';
import { compareYahooRosterOpportunities, type DraftProfile, type YahooLabPlayerSample } from '@draft-duck/core';
import { useMemo } from 'react';

import type { YahooLeague, YahooTeamLabSnapshot } from '@draft-duck/core';

/** Bind computed comparisons and temporary player samples to the same accepted snapshot. */
export function useRosterComparison(
    profile: DraftProfile | null,
    details: YahooLeague | undefined,
    acceptedSnapshot: YahooTeamLabSnapshot | undefined,
    acceptedAt: number
) {
    const effectiveProfile = useMemo(() => {
        if (profile) return profile;

        const categories = details?.categories.flatMap(({ key }) => (key ? [key] : [])) ?? [];
        const draft = categories.length ? setCustomCats(DEFAULT_BUILD_DRAFT, categories) : DEFAULT_BUILD_DRAFT;
        return buildDraftToProfile(draft);
    }, [details, profile]);
    const opportunities = useMemo(() => {
        if (!acceptedSnapshot) return undefined;

        const { actual, categories, userTeamKey } = acceptedSnapshot;
        return compareYahooRosterOpportunities(actual, categories, userTeamKey);
    }, [acceptedSnapshot]);
    const presetFit = useMemo(
        () =>
            closestRosterPresets(
                acceptedSnapshot?.categories ?? details?.categories ?? [],
                effectiveProfile,
                acceptedSnapshot?.actual
            ),
        [acceptedSnapshot, details, effectiveProfile]
    );

    const cachedSamples = useMemo(() => new Map<string, YahooLabPlayerSample>(), [acceptedSnapshot, acceptedAt]);

    return { effectiveProfile, opportunities, presetFit, cachedSamples };
}
