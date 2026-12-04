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
import { useEffect, useMemo, useState } from 'react';

export const YAHOO_QUERIES = ['yahoo'] as const;
export const yahooQueryLifetime = {
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false
} as const;

const VIEWS = [
    { key: 'rosters', label: 'Rosters' },
    { key: 'results', label: 'Results' }
] as const;

const RESULT_PERIODS = [
    { key: 'matchup', label: 'This week' },
    { key: 'season', label: 'Season' }
] as const;

type WorkspaceSelection = {
    view: (typeof VIEWS)[number]['key'];
    period: (typeof RESULT_PERIODS)[number]['key'];
};

export const DEFAULT_WORKSPACE_SELECTION: WorkspaceSelection = { view: 'rosters', period: 'matchup' };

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
    const status = error instanceof YahooApiError ? error.status : null;
    if (status === 403) return <p role='status'>Your Yahoo account doesn’t have access to this league.</p>;
    if (status === 422)
        return <p role='status'>This league format is unsupported. Choose an NBA head-to-head categories league.</p>;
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
};

/** Load only the selected league and view, and request advice after the manager asks for it. */
export function LeagueWorkspace({
    selectedLeague,
    bearer,
    profile,
    selection,
    onSelectionChange,
    onExpired
}: LeagueWorkspaceProps) {
    const [labOpen, setLabOpen] = useState(false);
    const { leagueKey } = selectedLeague;
    const { view, period } = selection;
    const showingRosters = view === 'rosters';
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
        enabled: !showingRosters && period === 'matchup' && !!details
    });
    const season = useQuery({
        ...yahooQueryLifetime,
        queryKey: [...leagueQueries, 'season'],
        queryFn: ({ signal }) => loadYahooSeason(bearer, leagueKey, signal),
        enabled: !showingRosters && period === 'season' && !!details
    });

    // A refreshed snapshot gets its own samples even if Yahoo returns the same roster.
    const cachedSamples = useMemo(() => new Map<string, YahooLabPlayerSample>(), [snapshot.dataUpdatedAt]);
    const results = period === 'season' ? season : matchup;
    const analysisView = showingRosters ? null : period;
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

    if (expired) return null;

    // The picker supplies the header while this league's details are still loading.
    const name = details?.name ?? selectedLeague.name;
    const seasonName = details?.season ?? selectedLeague.season;
    const metadata = ['NBA head-to-head categories', seasonName].filter(Boolean).join(' · ');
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

    const viewError = refreshError && (
        <YahooReadError
            error={refreshError}
            message={showingRosters ? 'Couldn’t load roster strength.' : 'Couldn’t load Yahoo results.'}
            onRetry={refresh}
            retrying={refreshing || labOpen}
        />
    );

    return (
        <section aria-labelledby='league-name' className='grid min-w-0 grid-cols-1 gap-5'>
            <header className='border-b border-border pb-4'>
                <h2 id='league-name' className='m-0 break-words text-2xl font-semibold tracking-tight'>
                    {name}
                </h2>
                {metadata && <p className='mt-1 mb-0 text-sm text-muted-foreground'>{metadata}</p>}
                <nav aria-label='League views' className='mt-4 flex flex-wrap gap-1.5'>
                    {VIEWS.map((item) => (
                        <Button
                            key={item.key}
                            type='button'
                            variant={view === item.key ? 'secondary' : 'ghost'}
                            aria-pressed={view === item.key}
                            onClick={() => {
                                if (item.key !== 'rosters') setLabOpen(false);
                                onSelectionChange({ ...selection, view: item.key });
                            }}
                        >
                            {item.label}
                        </Button>
                    ))}
                </nav>
            </header>

            {view === 'results' && (
                <div role='group' aria-label='Results period' className='flex flex-wrap gap-1.5'>
                    {RESULT_PERIODS.map((item) => (
                        <Button
                            key={item.key}
                            type='button'
                            variant={period === item.key ? 'secondary' : 'outline'}
                            aria-pressed={period === item.key}
                            onClick={() => onSelectionChange({ ...selection, period: item.key })}
                        >
                            {item.label}
                        </Button>
                    ))}
                </div>
            )}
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
                    <div className='flex justify-end'>
                        <Button type='button' variant='outline' onClick={refresh} disabled={refreshing}>
                            {results.data && refreshing ? 'Refreshing…' : 'Refresh'}
                        </Button>
                    </div>
                    {period === 'season' ? (
                        <LeagueSeason
                            season={season.data}
                            league={details}
                            loading={loadingResults}
                            error={viewError}
                        />
                    ) : (
                        <>
                            <LeagueMatchup
                                matchup={matchup.data}
                                league={details}
                                loading={loadingResults}
                                error={viewError}
                            />
                            <LeagueWeek matchup={matchup.data} league={details} loading={loadingResults} />
                        </>
                    )}
                </>
            )}
            {canOfferAdvice && (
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
            )}
        </section>
    );
}
