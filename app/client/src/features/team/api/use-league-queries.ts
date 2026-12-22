import {
    loadSeries,
    loadYahooLeague,
    loadYahooMatchup,
    loadYahooRecommendations,
    loadYahooTeamLab,
    loadYahooSeason
} from '@/features/team/api/yahoo';
import { type DraftProfile } from '@draft-duck/core';
import { isYahooSessionExpired, YAHOO_QUERIES, yahooQueryLifetime } from '@/features/team/api/yahoo-query';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { WorkspaceSelection } from '../workspace/views';
import { matchesRoster } from '../workspace/matches-roster';

/** Keep each view’s week and private results until the league workspace unmounts. */
export function useLeagueQueries({
    bearer,
    leagueKey,
    selection,
    compareOpen,
    labOpen,
    profile
}: {
    bearer: string;
    leagueKey: string;
    selection: WorkspaceSelection;
    compareOpen: boolean;
    labOpen: boolean;
    profile: DraftProfile | null;
}) {
    const [refreshingRoster, setRefreshingRoster] = useState(false);
    const [matchupWeek, setMatchupWeek] = useState<number>();
    const [seasonWeek, setSeasonWeek] = useState<number>();
    const week = selection === 'season' ? seasonWeek : matchupWeek;
    const setWeek = selection === 'season' ? setSeasonWeek : setMatchupWeek;
    const showingRosters = selection === 'roster';
    const leagueQueries = [...YAHOO_QUERIES, leagueKey];

    const league = useQuery({
        ...yahooQueryLifetime,
        queryKey: [...leagueQueries, 'details'],
        queryFn: ({ signal }) => loadYahooLeague(bearer, leagueKey, signal)
    });
    const details = league.data;
    const hasSeason = details?.season != null;
    // Keep an observer for each view until the selected league workspace unmounts.
    const snapshot = useQuery({
        ...yahooQueryLifetime,
        queryKey: [...leagueQueries, 'team-lab'],
        queryFn: ({ signal }) => loadYahooTeamLab(bearer, leagueKey, signal),
        enabled: (showingRosters || compareOpen) && hasSeason
    });
    const matchup = useQuery({
        ...yahooQueryLifetime,
        queryKey: [...leagueQueries, 'matchup', matchupWeek],
        queryFn: ({ signal }) => loadYahooMatchup(bearer, leagueKey, signal, matchupWeek),
        enabled: selection === 'matchup' && !!details
    });

    // A refreshed live matchup can change opponents. Keep its series separate from the scoreboard.
    const series = useQuery({
        ...yahooQueryLifetime,
        queryKey: [
            ...leagueQueries,
            'series',
            matchupWeek,
            matchup.data?.week,
            matchup.data?.teams.map((team) => team.teamKey)
        ],
        queryFn: ({ signal }) => loadSeries(bearer, leagueKey, signal, matchupWeek),
        enabled: selection === 'matchup' && !!details?.weeks && matchup.data?.teams.length === 2
    });

    const season = useQuery({
        ...yahooQueryLifetime,
        queryKey: [...leagueQueries, 'season', seasonWeek],
        queryFn: ({ signal }) => loadYahooSeason(bearer, leagueKey, signal, seasonWeek),
        enabled: selection === 'season' && !!details
    });

    // Keep details visible during refresh, but never compare player samples against a changed roster.
    const comparable = !refreshingRoster && league.isSuccess && snapshot.isSuccess && !snapshot.isFetching;
    const matchingSnapshot = comparable && details?.leagueKey === leagueKey && matchesRoster(details, snapshot.data);
    const acceptedSnapshot = matchingSnapshot ? snapshot.data : undefined;
    const results = selection === 'season' ? season : matchup;
    const analysisView = selection === 'roster' ? null : selection;
    const advice = useQuery({
        ...yahooQueryLifetime,
        queryKey: [...leagueQueries, 'recommendations', analysisView, profile],
        queryFn: ({ signal }) => {
            if (!analysisView || !profile) throw new Error('Choose a category view and set up your build.');
            return loadYahooRecommendations(bearer, leagueKey, analysisView, profile, signal);
        },
        // Availability requires several Yahoo reads, so the manager explicitly requests each refresh.
        enabled: false
    });

    const expired = [league.error, snapshot.error, series.error, matchup.error, season.error, advice.error].some(
        isYahooSessionExpired
    );
    async function refreshRoster() {
        if (labOpen || refreshingRoster || snapshot.isFetching || league.isFetching) return;

        setRefreshingRoster(true);
        try {
            const refreshed = await league.refetch();
            if (isYahooSessionExpired(refreshed.error) || refreshed.data?.season == null) return;

            // Reuse a comparison request started when the new details enabled the query.
            await snapshot.refetch({ cancelRefetch: false });
        } finally {
            setRefreshingRoster(false);
        }
    }
    return {
        week,
        setWeek,
        series,
        league,
        details,
        hasSeason,
        snapshot,
        matchup,
        season,
        comparable,
        matchingSnapshot,
        acceptedSnapshot,
        results,
        analysisView,
        advice,
        expired,
        refreshingRoster,
        refreshRoster
    };
}
