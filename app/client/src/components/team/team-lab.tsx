import { measureBuildImpact } from '@/components/team/build-impact';
import { PlayerSearchDrawer } from '@/components/team/player-search-drawer';
import { RosterBuildChart, RosterBuildComparison } from '@/components/team/roster-build-chart';
import { RosterBuildSettings } from '@/components/team/roster-build-settings';
import {
    closestRosterPresets,
    comparableRosterFits,
    fitLabel,
    summarizeRosterFit,
    type RosterFit,
    type RosterPresetFit
} from '@/components/team/roster-insights';
import { Button } from '@/components/ui/button';
import {
    Drawer,
    DrawerClose,
    DrawerContent,
    DrawerDescription,
    DrawerTitle,
    DrawerTrigger
} from '@/components/ui/drawer';
import { useMediaQuery } from '@/hooks/use-media-query';
import {
    analyzeYahooRosterScenario,
    archetypeLabel,
    isYahooReserveSlot,
    ordinal,
    scoreYahooRosterFit,
    type DraftProfile,
    type YahooCategory,
    type YahooLabPlayerSample,
    type YahooLabSearchPlayer,
    type YahooLeague,
    type YahooRosterBuild,
    type YahooTeamLabSnapshot
} from '@draft-duck/core';
import { cn } from '@/lib/utils';
import { X } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';

type Replacement = { player: YahooLabSearchPlayer; sample: YahooLabPlayerSample };

type TeamLabProps = {
    league: YahooLeague;
    bearer: string;
    profile: DraftProfile;
    snapshot?: YahooTeamLabSnapshot;
    cachedSamples: Map<string, YahooLabPlayerSample>;
    loading: boolean;
    refreshing: boolean;
    error?: ReactNode;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onRefresh: () => void;
    onExpired: () => void;
};

/** Keep the build's headline findings and the scenario entry point together. */
function RosterFitSummary({
    profile,
    categories,
    userTeamKey,
    actual,
    fit,
    presetFit,
    loading,
    error,
    children
}: {
    profile: DraftProfile;
    categories: YahooCategory[];
    userTeamKey: string;
    actual?: YahooRosterBuild;
    fit: RosterFit;
    presetFit: RosterPresetFit;
    loading: boolean;
    error?: ReactNode;
    children: ReactNode;
}) {
    const { strongest, gap, hasWeightedCategories, hasMeasurements } = summarizeRosterFit(
        categories,
        profile,
        userTeamKey,
        actual
    );

    let status = 'Complete coverage for weighted categories.';
    if (loading) status = 'Comparing your roster with your league…';
    else if (!actual || actual.coverage === 'unavailable') status = 'Roster comparison coverage unavailable.';
    else if (!hasWeightedCategories) status = 'Your build gives no weight to the categories Yahoo returned.';
    else if (fit.score === null) status = 'A league percentile is missing for one or more weighted categories.';
    else if (fit.coverage === 'partial') status = 'Partial coverage. Ranks use the teams with available stats.';

    const { winners, scores, evidence } = presetFit;
    const best = winners[0];

    return (
        <section aria-labelledby='roster-insights-title' className='panel-surface min-w-0 lg:grid lg:grid-cols-2'>
            <div className='flex flex-wrap items-center justify-between gap-x-4 gap-y-2 panel-inset py-3'>
                <div className='min-w-0'>
                    <h2 id='roster-insights-title' className='panel-title'>
                        Roster insights
                    </h2>
                    <p className='m-0 text-sm text-muted-foreground'>
                        {archetypeLabel(profile.archetypeId) ?? 'Custom build'}
                        {!loading && (
                            <>
                                {' '}
                                · <strong className='text-foreground'>{fitLabel(fit)}</strong>
                            </>
                        )}
                    </p>
                </div>
                {children}
            </div>
            <div className='grid content-center gap-2 empty:hidden panel-inset border-t border-border py-3 lg:border-t-0 lg:border-l'>
                {(gap || strongest) && (
                    <dl className='m-0 grid grid-cols-2 gap-x-3 gap-y-2 lg:max-w-lg'>
                        {gap && (
                            <div>
                                <dt className='text-sm font-medium text-muted-foreground'>Category to improve</dt>
                                <dd className='m-0 flex flex-wrap items-baseline gap-x-2 text-sm tabular-nums'>
                                    <strong className='text-base'>{gap.label}</strong>
                                    <span>
                                        {ordinal(gap.rank)} of {gap.comparableTeams}
                                    </span>
                                </dd>
                            </div>
                        )}
                        {strongest && (
                            <div>
                                <dt className='text-sm font-medium text-muted-foreground'>Strongest category</dt>
                                <dd className='m-0 flex flex-wrap items-baseline gap-x-2 text-sm tabular-nums'>
                                    <strong className='text-base'>{strongest.label}</strong>
                                    <span>
                                        {ordinal(strongest.rank)} of {strongest.comparableTeams}
                                    </span>
                                </dd>
                            </div>
                        )}
                    </dl>
                )}
                {status && (!error || hasMeasurements) && (
                    <p role='status' className='m-0 text-sm text-muted-foreground'>
                        {status}
                    </p>
                )}
                {error}
            </div>
            {!loading && (
                <div className='panel-inset border-t border-border py-3 lg:col-span-2'>
                    <h3 className='panel-title'>Closest preset{winners.length > 1 && ' · Tie'}</h3>
                    {best ? (
                        <>
                            <p className='mt-1 mb-0'>
                                {winners.map((id) => archetypeLabel(id)).join(', ')} · {scores.get(best)}/100
                            </p>
                            <p className='mt-1 mb-0 text-sm text-muted-foreground'>
                                Weighted fit on your actual roster. Use Change build to compare scores and confirm a
                                preset.
                            </p>
                            <ul
                                aria-label='Preset comparison evidence'
                                className='m-0 mt-2 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-sm tabular-nums'
                            >
                                {evidence.map(({ label, percentile, comparableTeams }) => (
                                    <li key={label}>
                                        {label} · {Math.round(percentile ?? 0)}/100 · {comparableTeams} teams
                                    </li>
                                ))}
                            </ul>
                        </>
                    ) : (
                        <p className='mt-1 mb-0 text-sm text-muted-foreground'>
                            Preset fit unavailable. The comparison needs league percentiles across your enabled league
                            categories.
                        </p>
                    )}
                </div>
            )}
        </section>
    );
}

/** Model replacements against the loaded roster while keeping Yahoo's actual roster intact. */
export function TeamLab({
    league,
    bearer,
    profile,
    snapshot,
    cachedSamples,
    loading,
    refreshing,
    error,
    open,
    onOpenChange,
    onRefresh,
    onExpired
}: TeamLabProps) {
    const [replacements, setReplacements] = useState(() => new Map<string, Replacement>());
    const [target, setTarget] = useState<{ playerKey: string; name: string } | null>(null);
    const [buildFitOpen, setBuildFitOpen] = useState(false);
    const triggerRef = useRef<HTMLButtonElement | null>(null);
    const buildFitTriggerRef = useRef<HTMLButtonElement | null>(null);
    const buildFitCloseRef = useRef<HTMLButtonElement | null>(null);
    const rosterHeadingRef = useRef<HTMLHeadingElement | null>(null);
    const headingId = useId();
    const isDesktop = useMediaQuery('(min-width: 768px)');
    const prefersReducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
    const mobileScenario = open && !isDesktop;
    const yourTeam = league.teams.find(({ teamKey }) => teamKey === league.userTeamKey);
    const roster = yourTeam?.players ?? [];

    useEffect(() => {
        if (!mobileScenario) setBuildFitOpen(false);
    }, [mobileScenario]);

    // A player can replace only one slot. Leave this slot's current replacement selectable.
    const excluded = new Set(roster.map(({ playerKey }) => playerKey));
    for (const [playerKey, replacement] of replacements) {
        if (playerKey !== target?.playerKey) excluded.add(replacement.player.playerKey);
    }

    const selectPlayer = useCallback(
        (player: YahooLabSearchPlayer, sample: YahooLabPlayerSample) => {
            if (!target || !snapshot || snapshot.roster.some((entry) => entry.playerKey === player.playerKey)) return;

            // Recheck the current edits when a replacement's stats arrive.
            setReplacements((current) => {
                const duplicate = [...current].some(
                    ([key, replacement]) =>
                        key !== target.playerKey && replacement.player.playerKey === player.playerKey
                );
                if (duplicate) return current;

                return new Map(current).set(target.playerKey, { player, sample });
            });
            setTarget(null);
        },
        [snapshot, target]
    );

    function undo(playerKey: string) {
        setReplacements((current) => {
            const next = new Map(current);
            next.delete(playerKey);
            return next;
        });
    }

    function toggleScenario() {
        if (open) {
            setReplacements(new Map());
            setTarget(null);
        }

        onOpenChange(!open);
    }

    const categories = snapshot?.categories ?? league.categories;
    const actual = snapshot?.actual;

    // Use the snapshot's peer teams for both the actual and hypothetical calculations.
    const scenario =
        open && snapshot
            ? analyzeYahooRosterScenario(snapshot, new Map([...replacements].map(([key, { sample }]) => [key, sample])))
            : undefined;
    const impact =
        actual && scenario && replacements.size > 0
            ? measureBuildImpact(categories, profile, league.userTeamKey, actual, scenario)
            : undefined;

    let status = 'Choose Replace next to a player.';
    if (impact) {
        const { improved, declined, unavailable } = impact.weighted;
        status = `${improved} improved · ${declined} declined`;
        if (unavailable) status += ` · ${unavailable} unavailable`;
    }

    const actualFit = scoreYahooRosterFit(categories, actual, profile);
    const scenarioFit = scenario ? scoreYahooRosterFit(categories, scenario, profile) : undefined;
    const fitComparable = scenarioFit !== undefined && comparableRosterFits(actualFit, scenarioFit);
    const presetFit = closestRosterPresets(categories, profile, actual);

    const canTryScenario = snapshot?.roster.some(({ included }) => included) && !refreshing;
    const comparison = {
        categories,
        profile,
        userTeamKey: league.userTeamKey,
        actual,
        scenario,
        actualFit,
        scenarioFit,
        fitComparable,
        impact,
        loading
    };

    return (
        <div className='grid min-w-0 gap-4'>
            <RosterFitSummary
                profile={profile}
                categories={categories}
                userTeamKey={league.userTeamKey}
                actual={actual}
                fit={actualFit}
                presetFit={presetFit}
                loading={loading}
                error={error}
            >
                <Button
                    type='button'
                    variant={open ? 'secondary' : 'default'}
                    aria-pressed={open}
                    disabled={!open && !canTryScenario}
                    onClick={toggleScenario}
                >
                    {open ? 'Close scenario' : 'Try a scenario'}
                </Button>
            </RosterFitSummary>

            <div className='grid min-w-0 gap-3 md:gap-4'>
                {open && (
                    <div className='sticky top-[env(safe-area-inset-top,0px)] z-20 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b border-border bg-background py-2 md:panel-surface md:top-0 md:flex md:justify-between md:gap-3 md:px-3 lg:hidden'>
                        <div role='status' className='min-w-0'>
                            <span className='block text-sm font-medium'>Weighted build impact</span>
                            <span className='block text-sm text-muted-foreground'>
                                {impact ? (
                                    <>
                                        <span className='md:hidden'>
                                            {replacements.size}{' '}
                                            {replacements.size === 1 ? 'replacement' : 'replacements'} ·{' '}
                                        </span>
                                        {status}
                                    </>
                                ) : (
                                    <>
                                        <span className='md:hidden'>
                                            Choose Replace to see how your build fit changes.
                                        </span>
                                        <span className='hidden md:inline'>{status}</span>
                                    </>
                                )}
                            </span>
                        </div>
                        <Drawer open={mobileScenario && buildFitOpen} onOpenChange={setBuildFitOpen} direction='bottom'>
                            <DrawerTrigger asChild>
                                <Button
                                    ref={buildFitTriggerRef}
                                    type='button'
                                    variant='secondary'
                                    className='justify-self-start px-3 md:hidden'
                                >
                                    View build fit
                                </Button>
                            </DrawerTrigger>
                            <DrawerContent
                                className='data-[vaul-drawer-direction=bottom]:h-auto'
                                disableAnimation={prefersReducedMotion}
                                onOpenAutoFocus={(event) => {
                                    event.preventDefault();
                                    buildFitCloseRef.current?.focus({ preventScroll: true });
                                }}
                                onCloseAutoFocus={(event) => {
                                    event.preventDefault();
                                    // A resize can hide the trigger while the sheet is open.
                                    const trigger = buildFitTriggerRef.current;
                                    const focusTarget = trigger?.getClientRects().length
                                        ? trigger
                                        : rosterHeadingRef.current;
                                    focusTarget?.focus({ preventScroll: true });
                                }}
                            >
                                <header className='panel-inset flex shrink-0 items-start justify-between gap-2 border-b border-border py-3'>
                                    <div className='min-w-0'>
                                        <DrawerTitle>Build fit</DrawerTitle>
                                        <DrawerDescription className='m-0'>
                                            Compare your actual roster with this scenario.
                                        </DrawerDescription>
                                    </div>
                                    <DrawerClose asChild>
                                        <Button
                                            ref={buildFitCloseRef}
                                            type='button'
                                            variant='ghost'
                                            size='icon'
                                            className='rounded-full hover:bg-transparent active:bg-muted'
                                            aria-label='Close'
                                        >
                                            <span className='grid size-8 place-items-center rounded-full bg-muted group-hover/button:bg-border group-active/button:bg-border'>
                                                <X aria-hidden='true' className='size-[18px]' />
                                            </span>
                                        </Button>
                                    </DrawerClose>
                                </header>
                                <div
                                    data-vaul-no-drag
                                    className='panel-inset min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]'
                                >
                                    <RosterBuildComparison {...comparison} />
                                </div>
                            </DrawerContent>
                        </Drawer>
                        <a
                            className='hidden min-h-11 items-center text-sm font-medium whitespace-nowrap text-primary underline underline-offset-4 md:flex'
                            href={`#${headingId}`}
                            onClick={(event) => {
                                const heading = document.getElementById(headingId);
                                if (!heading) return;

                                event.preventDefault();
                                heading.focus({ preventScroll: true });
                                heading.scrollIntoView();
                            }}
                        >
                            View build fit
                        </a>
                    </div>
                )}

                <div className='grid min-w-0 gap-4 lg:grid-cols-2 lg:items-start'>
                    <section className='min-w-0 panel-surface' aria-labelledby='your-roster-title'>
                        <header className='flex flex-wrap items-center justify-between gap-2 panel-inset border-b border-border py-2'>
                            <h3 ref={rosterHeadingRef} id='your-roster-title' tabIndex={-1} className='panel-title'>
                                {replacements.size > 0 ? 'Scenario roster' : 'Your roster'}
                            </h3>
                            {open ? (
                                <Button
                                    type='button'
                                    variant='outline'
                                    disabled={!replacements.size}
                                    onClick={() => setReplacements(new Map())}
                                >
                                    Reset scenario
                                </Button>
                            ) : (
                                <Button
                                    type='button'
                                    variant='ghost'
                                    onClick={onRefresh}
                                    disabled={loading || refreshing}
                                >
                                    {refreshing ? 'Refreshing…' : 'Refresh'}
                                </Button>
                            )}
                        </header>
                        {roster.length > 0 ? (
                            <ul className='m-0 list-none divide-y divide-border panel-inset'>
                                {roster.map((entry) => {
                                    const replacement = replacements.get(entry.playerKey);
                                    const included = entry.position !== null && !isYahooReserveSlot(entry.position);
                                    const name = replacement?.player.name ?? entry.name;
                                    const eligiblePositions = entry.eligiblePositions.join(', ');
                                    const notes = [
                                        entry.position ?? 'Unknown slot',
                                        replacement
                                            ? `Replaces ${entry.name}`
                                            : eligiblePositions !== entry.position && eligiblePositions,
                                        !included && open && 'Outside comparison',
                                        replacement && replacement.sample.status !== 'ready' && 'Stats unavailable'
                                    ]
                                        .filter(Boolean)
                                        .join(' · ');

                                    return (
                                        <li
                                            key={entry.playerKey}
                                            className={cn(
                                                'grid min-h-12 items-center gap-2 py-1.5',
                                                open && included && 'grid-cols-[minmax(0,1fr)_auto]'
                                            )}
                                        >
                                            <div className='min-w-0'>
                                                <span className='block font-medium wrap-anywhere'>{name}</span>
                                                <span
                                                    className='block text-sm wrap-anywhere text-muted-foreground'
                                                    title={notes}
                                                >
                                                    {notes}
                                                </span>
                                            </div>
                                            {open && included && (
                                                <div className='flex justify-end gap-1'>
                                                    {replacement && (
                                                        <Button
                                                            type='button'
                                                            variant='ghost'
                                                            className='px-2'
                                                            aria-label={`Undo replacement for ${entry.name}`}
                                                            onClick={() => undo(entry.playerKey)}
                                                        >
                                                            Undo
                                                        </Button>
                                                    )}
                                                    <Button
                                                        type='button'
                                                        variant='outline'
                                                        className='px-3'
                                                        aria-label={`Replace ${name}`}
                                                        onClick={(event) => {
                                                            triggerRef.current = event.currentTarget;
                                                            setTarget(entry);
                                                        }}
                                                    >
                                                        Replace
                                                    </Button>
                                                </div>
                                            )}
                                        </li>
                                    );
                                })}
                            </ul>
                        ) : (
                            <p className='m-0 py-4 text-muted-foreground md:panel-inset'>
                                {yourTeam ? 'No players on this roster.' : 'Yahoo didn’t return your roster.'}
                            </p>
                        )}
                    </section>

                    <div className='min-w-0 panel-surface overflow-hidden lg:sticky lg:top-4'>
                        <RosterBuildSettings profile={profile} presetFit={presetFit} />
                        {!mobileScenario && <RosterBuildChart headingId={headingId} {...comparison} />}
                    </div>
                </div>
            </div>

            {snapshot && (
                <PlayerSearchDrawer
                    target={target}
                    triggerRef={triggerRef}
                    leagueKey={league.leagueKey}
                    bearer={bearer}
                    snapshot={snapshot}
                    cachedSamples={cachedSamples}
                    excluded={excluded}
                    onClose={() => setTarget(null)}
                    onExpired={onExpired}
                    onSelect={selectPlayer}
                />
            )}
        </div>
    );
}
