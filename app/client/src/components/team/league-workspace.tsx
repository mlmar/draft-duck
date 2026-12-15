import { LeagueDetailsPlaceholder } from '@/components/team/league-loading';
import {
    LeagueMatchup,
    LeagueRosterHeatmap,
    LeagueRosters,
    LeagueSeason,
    LeagueWeek
} from '@/components/team/league-results';
import { CompareBuildsButton, CompareBuildsDrawer } from '@/components/team/roster-build-settings';
import { closestRosterPresets, rosterPresetProfile } from '@/components/team/roster-insights';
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
import { DEFAULT_QUIZ_DRAFT, quizDraftToProfile, setCustomCats } from '@/lib/quiz';
import {
    compareYahooRosterOpportunities,
    isYahooReserveSlot,
    NAMED_BUILDS,
    type DraftProfile,
    type YahooLabPlayerSample,
    type YahooLeague,
    type YahooLeagueOption,
    type YahooRosterPlayer,
    type YahooTeamLabSnapshot
} from '@draft-duck/core';
import { isYahooSessionExpired, YAHOO_QUERIES, yahooQueryLifetime } from '@/lib/yahoo-query';
import { useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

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
    profile: DraftProfile | null;
    selection: WorkspaceSelection;
    onSelectionChange: (selection: WorkspaceSelection) => void;
    onExpired: () => void;
    onLeagueLoaded: (leagueKey: string) => void;
    onLeagueUnavailable: (leagueKey: string) => void;
    headerControls: ReactNode;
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
    notice
}: LeagueWorkspaceProps) {
    const [labOpen, setLabOpen] = useState(false);
    const [swapRequested, setSwapRequested] = useState(false);
    const [compareOpen, setCompareOpen] = useState(false);
    const [refreshingRoster, setRefreshingRoster] = useState(false);
    const toolbarRef = useRef<HTMLDivElement | null>(null);
    const viewContentRef = useRef<HTMLDivElement | null>(null);
    const focusOpportunities = useRef(false);
    const opportunityHeadingRef = useCallback((heading: HTMLHeadingElement | null) => {
        if (!heading || !focusOpportunities.current) return;

        focusOpportunities.current = false;
        heading.focus({ preventScroll: true });
        heading.scrollIntoView();
    }, []);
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
    const effectiveProfile = useMemo(() => {
        if (profile) return profile;

        const categories = details?.categories.flatMap(({ key }) => (key ? [key] : [])) ?? [];
        const draft = categories.length ? setCustomCats(DEFAULT_QUIZ_DRAFT, categories) : DEFAULT_QUIZ_DRAFT;
        return quizDraftToProfile(draft);
    }, [details, profile]);
    // Keep an observer for each view until the selected league workspace unmounts.
    const snapshot = useQuery({
        ...yahooQueryLifetime,
        queryKey: [...leagueQueries, 'team-lab'],
        queryFn: ({ signal }) => loadYahooTeamLab(bearer, leagueKey, signal),
        enabled: (showingRosters || compareOpen) && hasSeason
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
    const acceptedAt = matchingSnapshot ? snapshot.dataUpdatedAt : 0;
    const cachedSamples = useMemo(() => new Map<string, YahooLabPlayerSample>(), [acceptedSnapshot, acceptedAt]);
    const results = selection === 'season' ? season : matchup;
    const analysisView = selection === 'roster' ? null : selection;
    const canOfferAdvice =
        profile !== null &&
        details?.addDropEnabled === true &&
        analysisView !== null &&
        !!results.data &&
        results.data.coverage !== 'unavailable';
    const advice = useQuery({
        ...yahooQueryLifetime,
        queryKey: [...leagueQueries, 'recommendations', analysisView, profile],
        queryFn: ({ signal }) => {
            if (!analysisView || !profile) throw new Error('A category view and saved build are required.');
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

    function refresh() {
        if (showingRosters) return refreshRoster();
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

    function showRosterOpportunities() {
        focusOpportunities.current = true;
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

    const [closestPresetId] = presetFit.winners;
    const closestPreset =
        closestPresetId && presetFit.winners.length === 1
            ? {
                  label: NAMED_BUILDS[closestPresetId].label,
                  profile: rosterPresetProfile(effectiveProfile, closestPresetId)
              }
            : undefined;

    const rosterSlots = details?.teams.find(({ teamKey }) => teamKey === details.userTeamKey)?.players;
    const offerSwapPreview = !canOfferAdvice || advice.isError || advice.data?.coverage === 'unavailable';
    const resultsActions = (
        <>
            <div className='flex flex-wrap items-center gap-2'>
                {selection === 'season' && (
                    <Button type='button' variant='secondary' onClick={showRosterOpportunities}>
                        View roster opportunities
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
                                opportunityHeadingRef={opportunityHeadingRef}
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
                            {selection === 'season' ? (
                                <LeagueSeason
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
                                        matchup={matchup.data}
                                        profile={effectiveProfile}
                                        hasSavedBuild={profile !== null}
                                        closestPreset={closestPreset}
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
