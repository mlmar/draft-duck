import { LeagueMatchup, LeagueRosters, LeagueSeason, SwapAdvice } from '@/components/team/league-results';
import { RosterBuildChart } from '@/components/team/roster-build-chart';
import { Button } from '@/components/ui/button';
import { useHydratedProfile } from '@/hooks/use-hydrated-profile';
import {
    loadYahooLeague,
    loadYahooMatchup,
    loadYahooRecommendations,
    loadYahooRosterBuild,
    loadYahooSeason,
    YahooApiError
} from '@/lib/api';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

export const YAHOO_QUERIES = ['yahoo'] as const;

const VIEWS = [
    { key: 'rosters', label: 'Rosters' },
    { key: 'season', label: 'Season ranks' },
    { key: 'matchup', label: 'Current matchup' }
] as const;

type WorkspaceView = (typeof VIEWS)[number]['key'];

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
        <div className='flex flex-wrap items-center gap-3'>
            <p className='m-0' role='status'>
                {message}
            </p>
            <Button type='button' variant='outline' onClick={onRetry} disabled={retrying}>
                Try again
            </Button>
        </div>
    );
}

type LeagueWorkspaceProps = {
    leagueKey: string;
    bearer: string;
    onExpired: () => void;
};

/** Load only the selected league and view, and request advice after the manager asks for it. */
export function LeagueWorkspace({ leagueKey, bearer, onExpired }: LeagueWorkspaceProps) {
    const [view, setView] = useState<WorkspaceView>('rosters');
    const { hydrated, profile } = useHydratedProfile();
    const leagueQueries = [...YAHOO_QUERIES, leagueKey];

    const league = useQuery({
        queryKey: [...leagueQueries, 'details'],
        queryFn: ({ signal }) => loadYahooLeague(bearer, leagueKey, signal)
    });
    const rosterBuild = useQuery({
        queryKey: [...leagueQueries, 'roster-build'],
        queryFn: ({ signal }) => loadYahooRosterBuild(bearer, leagueKey, signal),
        enabled: league.isSuccess && view === 'rosters'
    });
    const season = useQuery({
        queryKey: [...leagueQueries, 'season'],
        queryFn: ({ signal }) => loadYahooSeason(bearer, leagueKey, signal),
        enabled: league.isSuccess && view === 'season'
    });
    const matchup = useQuery({
        queryKey: [...leagueQueries, 'matchup'],
        queryFn: ({ signal }) => loadYahooMatchup(bearer, leagueKey, signal),
        enabled: league.isSuccess && view === 'matchup'
    });

    const analysisView = view === 'rosters' ? null : view;
    const results = view === 'season' ? season : matchup;
    const canOfferAdvice = analysisView !== null && results.isSuccess && results.data.coverage !== 'unavailable';
    const advice = useQuery({
        queryKey: [...leagueQueries, 'recommendations', analysisView, profile],
        queryFn: ({ signal }) => {
            if (!profile || !analysisView) throw new Error('A saved build and category view are required.');
            return loadYahooRecommendations(bearer, leagueKey, analysisView, profile, signal);
        },
        // Availability requires several Yahoo reads, so the manager explicitly requests each refresh.
        enabled: false
    });

    const expired = [league.error, rosterBuild.error, season.error, matchup.error, advice.error].some(
        isYahooSessionExpired
    );
    useEffect(() => {
        if (expired) onExpired();
    }, [expired, onExpired]);

    if (expired) return null;
    if (league.isPending) return <p role='status'>Loading league…</p>;
    if (league.isError) {
        return (
            <YahooReadError
                error={league.error}
                message='Couldn’t load league details.'
                onRetry={() => void league.refetch()}
                retrying={league.isFetching}
            />
        );
    }

    const { categories, name, season: seasonName, userTeamKey } = league.data;

    return (
        <section aria-labelledby='league-name' className='grid min-w-0 gap-5'>
            <header className='border-b border-border pb-4'>
                <h2 id='league-name' className='m-0 break-words text-2xl font-semibold tracking-tight'>
                    {name}
                </h2>
                <p className='mt-1 mb-0 text-sm text-muted-foreground'>
                    NBA head-to-head categories{seasonName ? ` · ${seasonName}` : ''}
                </p>
                <nav aria-label='League views' className='mt-4 flex flex-wrap gap-1.5'>
                    {VIEWS.map((item) => (
                        <Button
                            key={item.key}
                            type='button'
                            variant={view === item.key ? 'secondary' : 'ghost'}
                            aria-pressed={view === item.key}
                            onClick={() => setView(item.key)}
                        >
                            {item.label}
                        </Button>
                    ))}
                </nav>
            </header>

            {view === 'rosters' && (
                <LeagueRosters
                    league={league.data}
                    buildChart={
                        <RosterBuildChart
                            categories={categories}
                            profile={profile}
                            profileLoading={!hydrated}
                            build={rosterBuild.data}
                            loading={rosterBuild.isPending && !rosterBuild.isError}
                            error={
                                rosterBuild.isError && (
                                    <YahooReadError
                                        error={rosterBuild.error}
                                        message='Couldn’t load current roster strength.'
                                        onRetry={() => void rosterBuild.refetch()}
                                        retrying={rosterBuild.isFetching}
                                    />
                                )
                            }
                        />
                    }
                />
            )}
            {view !== 'rosters' && results.isPending && <p role='status'>Loading Yahoo results…</p>}
            {view !== 'rosters' && results.isError && (
                <YahooReadError
                    error={results.error}
                    message='Couldn’t load Yahoo results.'
                    onRetry={() => void results.refetch()}
                    retrying={results.isFetching}
                />
            )}
            {view === 'season' && season.isSuccess && <LeagueSeason season={season.data} userTeamKey={userTeamKey} />}
            {view === 'matchup' && matchup.isSuccess && (
                <LeagueMatchup matchup={matchup.data} userTeamKey={userTeamKey} />
            )}
            {canOfferAdvice && hydrated && (
                <SwapAdvice
                    categories={categories}
                    view={analysisView}
                    hasProfile={profile !== null}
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
