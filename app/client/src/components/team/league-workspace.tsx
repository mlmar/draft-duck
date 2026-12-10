import { LeagueDetailsPlaceholder } from '@/components/team/league-loading';
import {
    LeagueMatchup,
    LeagueRosterHeatmap,
    LeagueRosters,
    LeagueSeason,
    LeagueWeek,
    SwapAdvice
} from '@/components/team/league-results';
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
import type { DraftProfile, YahooLabPlayerSample, YahooLeagueOption } from '@draft-duck/core';
import { useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';

export const YAHOO_QUERIES = ['yahoo'] as const;
export const yahooQueryLifetime = {
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false
} as const;

const VIEWS = [
    { key: 'roster', label: 'Roster' },
    { key: 'matchup', label: 'This week' },
    { key: 'season', label: 'Season' }
] as const;

type WorkspaceSelection = (typeof VIEWS)[number]['key'];

export const DEFAULT_WORKSPACE_SELECTION: WorkspaceSelection = 'roster';
const UNKNOWN_SEASON_MESSAGE = 'Yahoo did not return the season for this league.';

export function isYahooSessionExpired(error: unknown) {
    return error instanceof YahooApiError && error.status === 401;
}

// Recover in place so a league error never interrupts the session or removes the picker.
function YahooReadError({
    error,
    message,
    onRetry,
    retrying
}: {
    error: Error;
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
        <div className='flex w-full items-center justify-between gap-3'>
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

    // A refreshed snapshot gets its own samples even if Yahoo returns the same roster.
    const cachedSamples = useMemo(() => new Map<string, YahooLabPlayerSample>(), [snapshot.dataUpdatedAt]);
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
    const loadingRosterStats = hasSeason && !snapshot.data && (snapshot.isPending || snapshot.isFetching);
    const loadingResults = !results.data && (results.isPending || results.isFetching);
    const refreshing = showingRosters ? league.isFetching || snapshot.isFetching : results.isFetching;
    const refreshError = showingRosters ? (snapshot.error ?? league.error) : results.error;

    function refresh() {
        if (labOpen || refreshing) return;

        if (showingRosters) {
            void league.refetch();
            if (hasSeason) void snapshot.refetch();
        } else {
            void results.refetch();
        }
    }

    let viewError: ReactNode;
    if (refreshError) {
        viewError = (
            <YahooReadError
                error={refreshError}
                message={showingRosters ? 'Couldn’t load roster strength.' : 'Couldn’t load Yahoo results.'}
                onRetry={refresh}
                retrying={refreshing || labOpen}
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
            <header className='min-w-0 md:panel-surface'>
                <div className='flex items-start justify-between gap-2 pt-2 pb-1 md:panel-inset md:gap-4 md:py-4'>
                    <div className='min-w-0'>
                        <h1
                            id='league-name'
                            tabIndex={-1}
                            className='m-0 text-2xl leading-tight wrap-anywhere md:text-3xl'
                        >
                            {name}
                        </h1>
                        {(teamName || seasonName) && (
                            <p className='mt-1 mb-0 flex gap-1 text-sm text-muted-foreground md:block md:wrap-anywhere'>
                                {teamName && <span className='max-md:truncate'>{teamName}</span>}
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
                        snapshot={snapshot.data}
                        cachedSamples={cachedSamples}
                        loading={loadingRosterStats}
                        refreshing={!!snapshot.data && refreshing}
                        error={viewError}
                        open={labOpen}
                        onOpenChange={setLabOpen}
                        onRefresh={refresh}
                        onExpired={onExpired}
                    />
                    <LeagueRosterHeatmap league={details} build={snapshot.data?.actual} loading={loadingRosterStats} />
                </LeagueRosters>
            )}
            {details && !showingRosters && (
                <>
                    {selection === 'season' ? (
                        <LeagueSeason
                            season={season.data}
                            league={details}
                            loading={loadingResults}
                            error={viewError}
                            beforeTable={adviceSection}
                        />
                    ) : (
                        <>
                            <LeagueMatchup
                                matchup={matchup.data}
                                league={details}
                                loading={loadingResults}
                                error={viewError}
                                beforeTable={adviceSection}
                            />
                            <LeagueWeek matchup={matchup.data} league={details} loading={loadingResults} />
                        </>
                    )}
                </>
            )}
        </section>
    );
}
