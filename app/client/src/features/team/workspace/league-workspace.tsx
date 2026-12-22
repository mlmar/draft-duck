import { useRosterComparison } from './use-roster-comparison';
import { LeagueDetailsPlaceholder } from '@/features/team/workspace/league-loading';
import { CompareBuildsButton } from '../roster/build-controls';
import { CompareBuildsDrawer } from '../roster/compare-builds-drawer';
import { SwapAdvice } from '@/features/team/advice/swap-advice';
import { TeamLab } from '@/features/team/scenarios/team-lab';
import { Button } from '@/shared/ui/button';
import { YahooApiError } from '@/features/team/api/yahoo';
import { isYahooReserveSlot, type DraftProfile, type YahooLeagueOption } from '@draft-duck/core';
import { ChevronDown, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

import { LeagueRosters } from '../roster/league-rosters';
import { LeagueRosterHeatmap } from './rank-heatmap';
import { LeagueSeason } from '../season/league-season';
import { LeagueWeek, LeagueMatchup } from '../matchup/league-matchup';
import { VIEWS, type WorkspaceSelection } from './views';
import { useLeagueQueries } from '../api/use-league-queries';

const UNKNOWN_SEASON_MESSAGE = 'Yahoo did not return the season for this league.';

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
    profile: DraftProfile | null;
    selection: WorkspaceSelection;
    onSelectionChange: (selection: WorkspaceSelection) => void;
    onExpired: () => void;
    onLeagueLoaded: (leagueKey: string) => void;
    onLeagueUnavailable: (leagueKey: string) => void;
    headerControls: ReactNode;
    notice: string;
};

/** Build comparisons can use roster samples from any view. Advice requires a separate request. */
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
    notice
}: LeagueWorkspaceProps) {
    const [labOpen, setLabOpen] = useState(false);
    const [swapRequested, setSwapRequested] = useState(false);
    const [compareOpen, setCompareOpen] = useState(false);
    const toolbarRef = useRef<HTMLDivElement | null>(null);
    const viewContentRef = useRef<HTMLDivElement | null>(null);
    const focusTarget = useRef<string | null>(null);
    const sectionHeadingRef = useCallback((heading: HTMLHeadingElement | null) => {
        if (!heading || heading.id !== focusTarget.current) return;

        focusTarget.current = null;
        heading.focus({ preventScroll: true });
        heading.scrollIntoView();
    }, []);
    const { leagueKey } = selectedLeague;
    const showingRosters = selection === 'roster';
    const {
        league,
        details,
        hasSeason,
        snapshot,
        week,
        setWeek,
        series,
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
    } = useLeagueQueries({ bearer, leagueKey, selection, compareOpen, labOpen, profile });
    const { effectiveProfile, opportunities, presetFit, cachedSamples } = useRosterComparison(
        profile,
        details,
        acceptedSnapshot,
        matchingSnapshot ? snapshot.dataUpdatedAt : 0
    );

    const canOfferAdvice =
        !week &&
        profile !== null &&
        details?.addDropEnabled === true &&
        analysisView !== null &&
        !!results.data &&
        results.data.coverage !== 'unavailable';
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

    useEffect(() => {
        if (!showingRosters || !swapRequested || !acceptedSnapshot) return;

        setSwapRequested(false);
        if (acceptedSnapshot.roster.some(({ included }) => included)) setLabOpen(true);
    }, [acceptedSnapshot, showingRosters, swapRequested]);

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
    const refreshLabel = showingRosters ? 'Refresh roster' : 'Refresh results';
    const refreshDisabled = !details || labOpen || refreshing || (showingRosters && loadingRosterStats);
    const comparisonError = hasSeason ? snapshot.error : null;

    function refresh() {
        if (showingRosters) return refreshRoster();
        if (selection === 'matchup' && series.isEnabled) void series.refetch();
        if (!results.isFetching) return results.refetch();
    }

    function selectView(view: WorkspaceSelection) {
        if (view !== 'roster') {
            setLabOpen(false);
            setSwapRequested(false);
        }

        onSelectionChange(view);
    }

    function selectToolbarView(view: WorkspaceSelection) {
        if (view === selection) return;

        const toolbar = toolbarRef.current;
        const content = viewContentRef.current;
        if (toolbar && content && content.getBoundingClientRect().top < toolbar.getBoundingClientRect().bottom) {
            content.scrollIntoView();
        }

        selectView(view);
    }

    function startSwap() {
        setSwapRequested(true);
        onSelectionChange('roster');
    }

    function showRosterStrategy() {
        focusTarget.current = 'roster-strategy-title';
        selectView('roster');
    }

    let rosterError: ReactNode;
    if (league.error || comparisonError) {
        rosterError = (
            <YahooReadError
                error={league.error ?? comparisonError ?? undefined}
                message='Couldn’t refresh the full roster comparison.'
                onRetry={refreshRoster}
                retrying={refreshingRoster || snapshot.isFetching || league.isFetching || labOpen}
            />
        );
    } else if (comparable && hasSeason && !matchingSnapshot) {
        rosterError = (
            <YahooReadError
                message='Yahoo returned a comparison for a different roster. Refresh to try again.'
                onRetry={refreshRoster}
                retrying={refreshingRoster || labOpen}
            />
        );
    } else if (details && !hasSeason) {
        // The chart skips its stats request when league details already report a missing season.
        rosterError = <p role='status'>{UNKNOWN_SEASON_MESSAGE}</p>;
    }

    const resultsError = results.error && !showingRosters && (
        <YahooReadError
            error={results.error}
            message='Couldn’t load Yahoo results.'
            onRetry={refresh}
            retrying={results.isFetching}
        />
    );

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

    const rosterSlots = details?.teams.find(({ teamKey }) => teamKey === details.userTeamKey)?.players;
    const offerSwapPreview = !canOfferAdvice || advice.isError || advice.data?.coverage === 'unavailable';
    const resultsActions = (
        <>
            <div className='flex flex-wrap items-center gap-2'>
                {selection === 'season' && (
                    <Button type='button' variant='secondary' onClick={showRosterStrategy}>
                        View roster rankings
                    </Button>
                )}
                <CompareBuildsButton />
                {offerSwapPreview &&
                    hasSeason &&
                    !!rosterSlots?.some(({ position }) => position && !isYahooReserveSlot(position)) && (
                        <Button type='button' variant='outline' onClick={startSwap}>
                            Test a swap
                        </Button>
                    )}
            </div>
            {adviceSection}
        </>
    );

    return (
        <CompareBuildsDrawer
            profile={effectiveProfile}
            saved={profile !== null}
            presetFit={presetFit}
            categories={acceptedSnapshot?.categories ?? details?.categories ?? []}
            actual={acceptedSnapshot?.actual}
            opportunities={opportunities}
            loading={loadingRosterStats}
            partial={acceptedSnapshot?.actual.coverage === 'partial'}
            error={rosterError}
            open={compareOpen}
            onOpenChange={setCompareOpen}
        >
            {/* Focus targets and the swap controls account for the toolbar’s button height and border. */}
            <section
                data-league-workspace
                aria-labelledby='league-name'
                className='min-w-0 [--league-toolbar-bottom:calc(env(safe-area-inset-top,0px)_+_2.75rem_+_1px)]'
            >
                <header className='min-w-0'>
                    <div className='flex items-start justify-between gap-2 pt-2 pb-1 md:gap-4 md:pt-3'>
                        <div className='min-w-0'>
                            <h1
                                id='league-name'
                                tabIndex={-1}
                                className='m-0 text-2xl leading-tight wrap-anywhere md:text-3xl'
                            >
                                {name}
                            </h1>
                            {(teamName || seasonName) && (
                                <p className='mt-1 mb-0 flex text-sm text-muted-foreground'>
                                    {teamName && (
                                        <span className='truncate' title={teamName}>
                                            {teamName}
                                        </span>
                                    )}
                                    {seasonName && (
                                        <span className='shrink-0'>
                                            {teamName && ', '}
                                            {seasonName}
                                        </span>
                                    )}
                                </p>
                            )}
                        </div>
                        <div className='flex shrink-0 items-center gap-1 md:gap-2'>{headerControls}</div>
                    </div>
                </header>
                <div
                    ref={toolbarRef}
                    className='sticky top-0 z-30 flex items-center justify-between gap-1 border-b border-border bg-background pt-[env(safe-area-inset-top,0px)]'
                >
                    <nav aria-label='League views' className='grid min-w-0 flex-1 grid-cols-3 md:max-w-md'>
                        {VIEWS.map(({ key, label }) => (
                            <Button
                                key={key}
                                type='button'
                                variant='ghost'
                                className='relative min-w-0 rounded-none px-1 text-sm font-medium text-muted-foreground transition-none focus-visible:z-10 aria-pressed:font-semibold aria-pressed:text-primary aria-pressed:after:absolute aria-pressed:after:inset-x-2 aria-pressed:after:bottom-0 aria-pressed:after:h-0.5 aria-pressed:after:bg-current aria-pressed:hover:text-primary'
                                aria-pressed={selection === key}
                                onClick={() => selectToolbarView(key)}
                            >
                                {label}
                            </Button>
                        ))}
                    </nav>
                    <Button
                        type='button'
                        variant='ghost'
                        className='w-11 px-0 md:w-auto md:px-3'
                        aria-label={refreshLabel}
                        aria-busy={refreshing}
                        title={refreshLabel}
                        onClick={refresh}
                        disabled={refreshDisabled}
                    >
                        <RefreshCw aria-hidden='true' className={refreshing ? 'motion-safe:animate-spin' : undefined} />
                        <span className='hidden md:inline'>Refresh</span>
                    </Button>
                </div>
                <div
                    ref={viewContentRef}
                    className='grid min-w-0 scroll-mt-(--league-toolbar-bottom) grid-cols-1 gap-4 pt-4'
                >
                    {notice && (
                        <p className='m-0 py-3 text-sm' role='status'>
                            {notice}
                        </p>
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
                                profile={effectiveProfile}
                                hasSavedBuild={profile !== null}
                                presetFit={presetFit}
                                snapshot={acceptedSnapshot}
                                opportunities={opportunities}
                                sectionHeadingRef={sectionHeadingRef}
                                cachedSamples={cachedSamples}
                                loading={loadingRosterStats}
                                refreshing={refreshing}
                                error={rosterError}
                                open={labOpen}
                                onOpenChange={setLabOpen}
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
                            {!!details.weeks?.length && (
                                <div className='relative mb-3 flex justify-end items-center'>
                                    <select
                                        className='min-h-11 appearance-none rounded-md border border-border bg-card pl-3 pr-9 text-sm font-medium'
                                        aria-label={selection === 'season' ? 'Season cutoff' : 'Matchup week'}
                                        value={week ?? ''}
                                        onChange={(event) => setWeek(Number(event.target.value) || undefined)}
                                    >
                                        <option value=''>
                                            {selection === 'season' ? 'Season to date' : 'Current week'}
                                        </option>
                                        {[...details.weeks].reverse().map((number) => (
                                            <option key={number} value={number}>
                                                {selection === 'season' ? 'Through Week' : 'Week'} {number}
                                            </option>
                                        ))}
                                    </select>
                                    <ChevronDown
                                        className='pointer-events-none absolute right-3 size-4'
                                        aria-hidden='true'
                                    />
                                </div>
                            )}
                            {selection === 'season' ? (
                                <LeagueSeason
                                    week={week}
                                    season={season.data}
                                    profile={effectiveProfile}
                                    hasSavedBuild={profile !== null}
                                    league={details}
                                    loading={loadingResults}
                                    error={resultsError}
                                    beforeTable={resultsActions}
                                />
                            ) : (
                                <>
                                    <LeagueMatchup
                                        series={series.data}
                                        seriesError={series.isError}
                                        matchup={matchup.data}
                                        onViewStrategy={showRosterStrategy}
                                        league={details}
                                        loading={loadingResults}
                                        error={resultsError}
                                        beforeTable={resultsActions}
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
                </div>
            </section>
        </CompareBuildsDrawer>
    );
}
