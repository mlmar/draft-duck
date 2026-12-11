import { LeagueDetailsPlaceholder } from '@/components/team/league-loading';
import {
    LeagueMatchup,
    LeagueRosterHeatmap,
    LeagueRosters,
    LeagueSeason,
    LeagueWeek
} from '@/components/team/league-results';
import { SwapAdvice } from '@/components/team/swap-advice';
import { TeamLab } from '@/components/team/team-lab';
import { Button } from '@/components/ui/button';
import {
    loadYahooLeague,
    loadYahooMatchup,
    loadYahooRecommendations,
    loadYahooTeamLab,
    loadYahooSeason,
    YahooApiError
} from '@/lib/api';
import type {
    DraftProfile,
    YahooLabPlayerSample,
    YahooLeague,
    YahooLeagueOption,
    YahooRosterPlayer,
    YahooTeamLabSnapshot
} from '@draft-duck/core';
import { isYahooSessionExpired, YAHOO_QUERIES, yahooQueryLifetime } from '@/lib/yahoo-query';
import { useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';

const VIEWS = [
    { key: 'roster', label: 'Roster' },
    { key: 'matchup', label: 'This week' },
    { key: 'season', label: 'Season' }
] as const;

type WorkspaceSelection = (typeof VIEWS)[number]['key'];

export const DEFAULT_WORKSPACE_SELECTION: WorkspaceSelection = 'roster';
const UNKNOWN_SEASON_MESSAGE = 'Yahoo did not return the season for this league.';

// Yahoo can change the roster between the details and comparison reads.
function matchesRoster(details: YahooLeague, snapshot: YahooTeamLabSnapshot) {
    if (details.userTeamKey !== snapshot.userTeamKey || details.season !== snapshot.season) return false;

    const players = details.teams.find(({ teamKey }) => teamKey === details.userTeamKey)?.players;
    if (!players || players.length !== snapshot.roster.length) return false;

    const slots = (roster: YahooRosterPlayer[]) =>
        roster.map(({ playerKey, position }) => JSON.stringify([playerKey, position])).sort();
    const snapshotSlots = slots(snapshot.roster);
    return slots(players).every((slot, index) => slot === snapshotSlots[index]);
}

// Recover in place so a league error never interrupts the session or removes the picker.
function YahooReadError({
    error,
    message,
    onRetry,
    retrying
}: {
    error?: Error;
    message: string;
    onRetry: () => void;
    retrying: boolean;
}) {
    const { status, code } = error instanceof YahooApiError ? error : {};
    if (status === 403) return <p role='status'>Your Yahoo account doesn’t have access to this league.</p>;
    if (status === 422 && code === 'YAHOO_FORMAT') {
        return <p role='status'>This league format is unsupported. Choose an NBA head-to-head categories league.</p>;
    }
    if (status === 422 && code === 'YAHOO_TEAM_AMBIGUOUS') {
        return (
            <p role='status'>Yahoo returned multiple teams for your account in this league. Choose another league.</p>
        );
    }
    if (status === 422 && code === 'YAHOO_SEASON_UNKNOWN') {
        return <p role='status'>{UNKNOWN_SEASON_MESSAGE}</p>;
    }
    if (status === 404) return <p role='status'>Yahoo couldn’t find the requested league data.</p>;
    if (status === 401) return null;

    return (
        <div className='flex w-full flex-wrap items-center justify-between gap-3'>
            <p className='m-0' role='status'>
                {message}
            </p>
            <Button type='button' variant='outline' className='shrink-0' onClick={onRetry} disabled={retrying}>
                Try again
            </Button>
        </div>
    );
}

type LeagueWorkspaceProps = {
    selectedLeague: YahooLeagueOption;
    bearer: string;
    profile: DraftProfile;
    selection: WorkspaceSelection;
    onSelectionChange: (selection: WorkspaceSelection) => void;
    onExpired: () => void;
    onLeagueLoaded: (leagueKey: string) => void;
    onLeagueUnavailable: (leagueKey: string) => void;
    headerControls: ReactNode;
    leaguePicker: ReactNode;
    notice: string;
};

/** Load only the selected league and view, and request advice after the manager asks for it. */
export function LeagueWorkspace({
    selectedLeague,
    bearer,
    profile,
    selection,
    onSelectionChange,
    onExpired,
    onLeagueLoaded,
    onLeagueUnavailable,
    headerControls,
    leaguePicker,
    notice
}: LeagueWorkspaceProps) {
    const [labOpen, setLabOpen] = useState(false);
    const [refreshingRoster, setRefreshingRoster] = useState(false);
    const { leagueKey } = selectedLeague;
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
        enabled: showingRosters && hasSeason
    });
    const matchup = useQuery({
        ...yahooQueryLifetime,
        queryKey: [...leagueQueries, 'matchup'],
        queryFn: ({ signal }) => loadYahooMatchup(bearer, leagueKey, signal),
        enabled: selection === 'matchup' && !!details
    });
    const season = useQuery({
        ...yahooQueryLifetime,
        queryKey: [...leagueQueries, 'season'],
        queryFn: ({ signal }) => loadYahooSeason(bearer, leagueKey, signal),
        enabled: selection === 'season' && !!details
    });

    // Keep the latest successful details visible while requiring both reads to admit a comparison.
    const comparable = !refreshingRoster && league.isSuccess && snapshot.isSuccess && !snapshot.isFetching;
    const matchingSnapshot = comparable && details?.leagueKey === leagueKey && matchesRoster(details, snapshot.data);
    const acceptedSnapshot = matchingSnapshot ? snapshot.data : undefined;
    const acceptedAt = matchingSnapshot ? snapshot.dataUpdatedAt : 0;
    const cachedSamples = useMemo(() => new Map<string, YahooLabPlayerSample>(), [acceptedSnapshot, acceptedAt]);
    const results = selection === 'season' ? season : matchup;
    const analysisView = selection === 'roster' ? null : selection;
    const canOfferAdvice =
        details?.addDropEnabled === true &&
        analysisView !== null &&
        !!results.data &&
        results.data.coverage !== 'unavailable';
    const advice = useQuery({
        ...yahooQueryLifetime,
        queryKey: [...leagueQueries, 'recommendations', analysisView, profile],
        queryFn: ({ signal }) => {
            if (!analysisView) throw new Error('A category view is required.');
            return loadYahooRecommendations(bearer, leagueKey, analysisView, profile, signal);
        },
        // Availability requires several Yahoo reads, so the manager explicitly requests each refresh.
        enabled: false
    });

    const expired = [league.error, snapshot.error, matchup.error, season.error, advice.error].some(
        isYahooSessionExpired
    );
    useEffect(() => {
        if (expired) onExpired();
    }, [expired, onExpired]);

    useEffect(() => {
        if (expired) return;

        if (details) {
            onLeagueLoaded(leagueKey);
            return;
        }

        const status = league.error instanceof YahooApiError ? league.error.status : null;
        if (status === 403 || status === 404 || status === 422) onLeagueUnavailable(leagueKey);
    }, [details, expired, league.error, leagueKey, onLeagueLoaded, onLeagueUnavailable]);

    if (expired) return null;

    // The picker supplies the header while this league's details are still loading.
    const name = details?.name ?? selectedLeague.name;
    const seasonName = details?.season ?? selectedLeague.season;
    const teamName = details?.teams.find(({ teamKey }) => teamKey === details.userTeamKey)?.name;
    const loadingRosterStats = hasSeason && (refreshingRoster || snapshot.isPending || snapshot.isFetching);
    const loadingResults = !results.data && (results.isPending || results.isFetching);
    const refreshing = showingRosters
        ? refreshingRoster || league.isFetching || snapshot.isFetching
        : results.isFetching;
    const comparisonError = hasSeason ? snapshot.error : null;
    const refreshError = showingRosters ? (league.error ?? comparisonError) : results.error;

    async function refresh() {
        if (labOpen || refreshing) return;

        if (!showingRosters) {
            await results.refetch();
            return;
        }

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

    let viewError: ReactNode;
    if (refreshError) {
        viewError = (
            <YahooReadError
                error={refreshError}
                message={
                    showingRosters ? 'Couldn’t refresh the full roster comparison.' : 'Couldn’t load Yahoo results.'
                }
                onRetry={refresh}
                retrying={refreshing || labOpen}
            />
        );
    } else if (showingRosters && comparable && hasSeason && !matchingSnapshot) {
        viewError = (
            <YahooReadError
                message='Yahoo returned a comparison for a different roster. Refresh to try again.'
                onRetry={refresh}
                retrying={refreshing}
            />
        );
    } else if (showingRosters && details && !hasSeason) {
        // The chart skips its stats request when league details already report a missing season.
        viewError = <p role='status'>{UNKNOWN_SEASON_MESSAGE}</p>;
    }

    const adviceSection = canOfferAdvice ? (
        <SwapAdvice
            categories={details.categories}
            view={analysisView}
            result={advice.isSuccess ? advice.data : undefined}
            error={
                advice.isError && (
                    <YahooReadError
                        error={advice.error}
                        message='Couldn’t load add/drop advice.'
                        onRetry={() => void advice.refetch()}
                        retrying={advice.isFetching}
                    />
                )
            }
            loading={advice.isFetching}
            onRequest={() => void advice.refetch()}
        />
    ) : undefined;

    return (
        <section aria-labelledby='league-name' className='grid min-w-0 grid-cols-1 gap-4'>
            <header className='min-w-0 panel-surface'>
                <div className='flex items-start justify-between gap-2 panel-inset pt-2 pb-1 md:gap-4 md:py-4'>
                    <div className='min-w-0'>
                        <h1
                            id='league-name'
                            tabIndex={-1}
                            className='m-0 text-2xl leading-tight wrap-anywhere md:text-3xl'
                        >
                            {name}
                        </h1>
                        {(teamName || seasonName) && (
                            <p className='mt-1 mb-0 text-sm text-muted-foreground wrap-anywhere'>
                                {teamName && <span>{teamName}</span>}
                                {seasonName && (
                                    <span className='shrink-0'>
                                        {teamName && ' · '}
                                        {seasonName}
                                    </span>
                                )}
                            </p>
                        )}
                    </div>
                    <div className='flex shrink-0 items-center gap-1 md:gap-2'>{headerControls}</div>
                </div>
                <div className='flex items-center justify-between gap-1 border-b border-border md:panel-inset md:border-t md:border-b-0'>
                    <nav aria-label='League views' className='grid min-w-0 flex-1 grid-cols-3 md:max-w-md'>
                        {VIEWS.map(({ key, label }) => (
                            <Button
                                key={key}
                                type='button'
                                variant='ghost'
                                className='relative min-w-0 rounded-none px-1 text-sm font-medium text-muted-foreground transition-none focus-visible:z-10 aria-pressed:font-semibold aria-pressed:text-primary aria-pressed:after:absolute aria-pressed:after:inset-x-2 aria-pressed:after:bottom-0 aria-pressed:after:h-0.5 aria-pressed:after:bg-current aria-pressed:hover:text-primary'
                                aria-pressed={selection === key}
                                onClick={() => {
                                    if (key !== 'roster') setLabOpen(false);
                                    onSelectionChange(key);
                                }}
                            >
                                {label}
                            </Button>
                        ))}
                    </nav>
                    {details && !showingRosters && (
                        <Button
                            type='button'
                            variant='ghost'
                            className='w-11 px-0 md:w-auto md:px-3'
                            aria-label={refreshing ? 'Refreshing results' : 'Refresh results'}
                            onClick={refresh}
                            disabled={refreshing}
                        >
                            <RefreshCw aria-hidden='true' />
                            <span className='hidden md:inline'>
                                {results.data && refreshing ? 'Refreshing…' : 'Refresh'}
                            </span>
                        </Button>
                    )}
                </div>
                {notice && (
                    <p className='m-0 py-3 text-sm md:panel-inset md:border-t md:border-border' role='status'>
                        {notice}
                    </p>
                )}
                {leaguePicker}
            </header>

            {league.isPending && <LeagueDetailsPlaceholder />}
            {league.isError && !details && (
                <YahooReadError
                    error={league.error}
                    message='Couldn’t load league details.'
                    onRetry={() => void league.refetch()}
                    retrying={league.isFetching}
                />
            )}
            {details && showingRosters && (
                <LeagueRosters league={details}>
                    <TeamLab
                        league={details}
                        bearer={bearer}
                        profile={profile}
                        snapshot={acceptedSnapshot}
                        cachedSamples={cachedSamples}
                        loading={loadingRosterStats}
                        refreshing={refreshing}
                        error={viewError}
                        open={labOpen}
                        onOpenChange={setLabOpen}
                        onRefresh={refresh}
                        onExpired={onExpired}
                    />
                    <LeagueRosterHeatmap
                        league={details}
                        profile={profile}
                        build={acceptedSnapshot?.actual}
                        loading={loadingRosterStats}
                    />
                </LeagueRosters>
            )}
            {details && !showingRosters && (
                <>
                    {selection === 'season' ? (
                        <LeagueSeason
                            season={season.data}
                            profile={profile}
                            league={details}
                            loading={loadingResults}
                            error={viewError}
                            beforeTable={adviceSection}
                        />
                    ) : (
                        <>
                            <LeagueMatchup
                                matchup={matchup.data}
                                profile={profile}
                                league={details}
                                loading={loadingResults}
                                error={viewError}
                                beforeTable={adviceSection}
                            />
                            <LeagueWeek
                                matchup={matchup.data}
                                league={details}
                                profile={profile}
                                loading={loadingResults}
                            />
                        </>
                    )}
                </>
            )}
        </section>
    );
}
