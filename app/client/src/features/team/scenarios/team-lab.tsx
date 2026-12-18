import { orderedLeagueCategories } from '@/shared/categories/category-order';
import { PlayerImpact } from '../roster/player-impact';
import { measureBuildImpact } from '@/features/team/scenarios/build-impact';
import { PlayerSearchDrawer } from '@/features/team/scenarios/player-search-drawer';
import { RosterBuildSettings } from '@/features/team/roster/roster-build-settings';
import { RosterOpportunities } from '@/features/team/roster/roster-opportunities';
import { RosterStrategy } from '@/features/team/roster/roster-strategy';
import { RosterSwapComparison } from '@/features/team/scenarios/roster-swap-comparison';
import {
    comparableRosterFits,
    fitLabel,
    rosterPresetRationale,
    type RosterPresetFit
} from '@/features/team/roster/roster-insights';
import { Button } from '@/shared/ui/button';
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerTitle, DrawerTrigger } from '@/shared/ui/drawer';
import { useMediaQuery } from '@/shared/hooks/use-media-query';
import {
    analyzeYahooRosterScenario,
    isYahooReserveSlot,
    yahooPlayerPriorityIds,
    scoreYahooRosterFit,
    type DraftProfile,
    type NamedBuildId,
    type YahooLabPlayerSample,
    type YahooLeague,
    type YahooRosterOpportunity,
    type YahooTeamLabSnapshot
} from '@draft-duck/core';
import { cn } from '@/shared/utils';
import { X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode, type Ref } from 'react';

import { RosterFitSummary } from '../roster/roster-fit-summary';
import { useReplacements } from './use-replacements';

type TeamLabProps = {
    league: YahooLeague;
    bearer: string;
    profile: DraftProfile;
    hasSavedBuild: boolean;
    presetFit: RosterPresetFit;
    snapshot?: YahooTeamLabSnapshot;
    opportunities?: YahooRosterOpportunity[];
    sectionHeadingRef: Ref<HTMLHeadingElement>;
    cachedSamples: Map<string, YahooLabPlayerSample>;
    loading: boolean;
    refreshing: boolean;
    error?: ReactNode;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onExpired: () => void;
};

/** Model replacements against the loaded roster while keeping Yahoo's actual roster intact. */
export function TeamLab({
    league,
    bearer,
    profile,
    hasSavedBuild,
    presetFit,
    snapshot,
    opportunities,
    sectionHeadingRef,
    cachedSamples,
    loading,
    refreshing,
    error,
    open,
    onOpenChange,
    onExpired
}: TeamLabProps) {
    const [swapComparisonOpen, setSwapComparisonOpen] = useState(false);
    const [selectedPreset, setSelectedPreset] = useState<NamedBuildId | null>(null);
    const triggerRef = useRef<HTMLButtonElement | null>(null);
    const swapComparisonTriggerRef = useRef<HTMLButtonElement | null>(null);
    const swapComparisonCloseRef = useRef<HTMLButtonElement | null>(null);
    const swapComparisonHeadingRef = useRef<HTMLHeadingElement | null>(null);
    const rosterHeadingRef = useRef<HTMLHeadingElement | null>(null);
    const swapTriggerRef = useRef<HTMLButtonElement | null>(null);
    const swapComparisonId = useId();
    const isDesktop = useMediaQuery('(min-width: 768px)');
    const prefersReducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
    const mobileScenario = open && !isDesktop;
    const yourTeam = league.teams.find(({ teamKey }) => teamKey === league.userTeamKey);
    const roster = yourTeam?.players ?? [];
    const { replacements, target, setTarget, excluded, selectPlayer, undo, resetReplacements } = useReplacements(
        roster,
        snapshot
    );
    const closestPresets = presetFit.winners;

    useEffect(() => {
        if (!mobileScenario) setSwapComparisonOpen(false);
    }, [mobileScenario]);

    useEffect(() => {
        if (!open) return;

        const heading = rosterHeadingRef.current;
        heading?.focus({ preventScroll: true });
        heading?.scrollIntoView();
    }, [open]);

    useEffect(() => {
        // Keep the choice through swap mode and while a replacement snapshot is loading.
        if (snapshot && selectedPreset && (closestPresets.length < 2 || !closestPresets.includes(selectedPreset))) {
            setSelectedPreset(null);
        }
    }, [closestPresets, selectedPreset, snapshot]);

    function showComparison() {
        if (mobileScenario) {
            setSwapComparisonOpen(true);
            return;
        }

        const heading = swapComparisonHeadingRef.current;
        heading?.focus({ preventScroll: true });
        heading?.scrollIntoView();
    }

    function closeScenario() {
        resetReplacements();
        onOpenChange(false);
        swapTriggerRef.current?.focus();
    }

    const categories = snapshot?.categories ?? league.categories;
    const actual = snapshot?.actual;
    const hasReplacements = open && replacements.size > 0;

    // Use the snapshot's peer teams for both the actual and hypothetical calculations.
    const scenario =
        hasReplacements && snapshot
            ? analyzeYahooRosterScenario(snapshot, new Map([...replacements].map(([key, { sample }]) => [key, sample])))
            : undefined;
    const rosterRates = (scenario ?? actual)?.teams.find(({ teamKey }) => teamKey === league.userTeamKey)?.values;
    const orderedCategories = orderedLeagueCategories(categories);
    const priorityIds = yahooPlayerPriorityIds(orderedCategories, hasSavedBuild ? profile : null);
    const hasPriorities = priorityIds.size > 0;
    const rosterColumns = hasPriorities ? 'md:grid-cols-3' : 'md:grid-cols-2';
    const samples = new Map(snapshot?.roster.map((entry) => [entry.playerKey, entry]));

    const impact =
        actual && scenario ? measureBuildImpact(categories, profile, league.userTeamKey, actual, scenario) : undefined;

    let status = 'Choose Replace next to a player.';
    if (impact) {
        const { improved, declined, unavailable } = impact.weighted;
        status = `${improved} ${improved === 1 ? 'category' : 'categories'} improved and ${declined} declined`;
        if (unavailable) status += `. ${unavailable} unavailable`;
    }

    const actualFit = scoreYahooRosterFit(categories, actual, profile);
    const scenarioFit = scenario ? scoreYahooRosterFit(categories, scenario, profile) : undefined;
    const fitComparable = scenarioFit !== undefined && comparableRosterFits(actualFit, scenarioFit);
    const [topPreset] = closestPresets;
    const rationale =
        actual && topPreset && closestPresets.length === 1
            ? rosterPresetRationale(topPreset, categories, profile, league.userTeamKey, actual)
            : undefined;

    const canTryScenario = snapshot?.roster.some(({ included }) => included) && !refreshing;
    const comparison = {
        categories,
        profile,
        hasSavedBuild,
        userTeamKey: league.userTeamKey,
        actual,
        scenario,
        hasReplacements,
        actualFit,
        scenarioFit,
        fitComparable,
        impact,
        loading
    };

    return (
        <div className='grid min-w-0 gap-4'>
            <RosterFitSummary
                profile={hasSavedBuild ? profile : null}
                categories={categories}
                userTeamKey={league.userTeamKey}
                actual={actual}
                fit={actualFit}
                opportunities={opportunities}
                loading={loading}
                error={error}
                action={
                    <Button
                        ref={swapTriggerRef}
                        type='button'
                        variant='outline'
                        disabled={!open && !canTryScenario}
                        onClick={() => {
                            if (open) rosterHeadingRef.current?.focus();
                            else onOpenChange(true);
                        }}
                    >
                        Test a swap
                    </Button>
                }
            />
            <RosterBuildSettings
                profile={profile}
                hasSavedBuild={hasSavedBuild}
                categories={categories}
                savedFit={loading ? undefined : fitLabel(actualFit)}
                presetFit={presetFit}
                rationale={rationale}
                loading={loading}
                partial={actual?.coverage === 'partial'}
            />
            <RosterOpportunities
                rows={opportunities}
                season={league.season}
                loading={loading}
                headingRef={sectionHeadingRef}
            />

            {!open && (
                <RosterStrategy
                    headingRef={sectionHeadingRef}
                    categories={categories}
                    actual={actual}
                    opportunities={opportunities}
                    profile={profile}
                    hasSavedBuild={hasSavedBuild}
                    presetFit={presetFit}
                    userTeamKey={league.userTeamKey}
                    loading={loading}
                    selected={selectedPreset}
                    onSelect={setSelectedPreset}
                />
            )}

            <div className='grid min-w-0 gap-3 md:gap-4'>
                {open && (
                    <div className='sticky top-(--league-toolbar-bottom) z-20 flex flex-wrap items-center justify-between gap-2 border-b border-border bg-background py-2 lg:hidden'>
                        <div role='status' className='min-w-0'>
                            <span className='block text-sm font-medium'>Weighted build impact</span>
                            <span className='block text-sm text-muted-foreground'>
                                {impact ? (
                                    <>
                                        <span className='md:hidden'>
                                            {replacements.size}{' '}
                                            {replacements.size === 1 ? 'replacement' : 'replacements'}.{' '}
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
                        <Drawer
                            open={mobileScenario && swapComparisonOpen}
                            onOpenChange={setSwapComparisonOpen}
                            direction='bottom'
                        >
                            <DrawerTrigger asChild>
                                <Button
                                    ref={swapComparisonTriggerRef}
                                    type='button'
                                    variant='secondary'
                                    className='justify-self-start rounded-full px-3 md:hidden'
                                >
                                    View swap comparison
                                </Button>
                            </DrawerTrigger>
                            <DrawerContent
                                className='data-[vaul-drawer-direction=bottom]:h-auto'
                                disableAnimation={prefersReducedMotion}
                                onOpenAutoFocus={(event) => {
                                    event.preventDefault();
                                    swapComparisonCloseRef.current?.focus({ preventScroll: true });
                                }}
                                onCloseAutoFocus={(event) => {
                                    event.preventDefault();
                                    // A resize can hide the trigger while the sheet is open.
                                    const trigger = swapComparisonTriggerRef.current;
                                    const focusTarget = trigger?.getClientRects().length
                                        ? trigger
                                        : (swapComparisonHeadingRef.current ?? rosterHeadingRef.current);
                                    focusTarget?.focus({ preventScroll: true });
                                }}
                            >
                                <header className='panel-inset flex shrink-0 items-start justify-between gap-2 border-b border-border py-3'>
                                    <div className='min-w-0'>
                                        <DrawerTitle>Swap comparison</DrawerTitle>
                                        <DrawerDescription className='m-0'>
                                            Compare your actual roster with this scenario.
                                        </DrawerDescription>
                                    </div>
                                    <DrawerClose asChild>
                                        <Button
                                            ref={swapComparisonCloseRef}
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
                                    <RosterSwapComparison {...comparison} />
                                </div>
                            </DrawerContent>
                        </Drawer>
                        <a
                            className='hidden min-h-11 items-center text-sm font-medium whitespace-nowrap text-primary underline underline-offset-4 md:flex'
                            href={`#${swapComparisonId}`}
                            onClick={(event) => {
                                event.preventDefault();
                                showComparison();
                            }}
                        >
                            View swap comparison
                        </a>
                    </div>
                )}

                <div className={cn('grid min-w-0 gap-4', open && 'lg:grid-cols-2 lg:items-start')}>
                    <section className='min-w-0' aria-labelledby='your-roster-title'>
                        <header className='flex flex-wrap items-center justify-between gap-x-2 pb-2'>
                            <h3
                                ref={rosterHeadingRef}
                                id='your-roster-title'
                                tabIndex={-1}
                                className={cn(
                                    'panel-title',
                                    open &&
                                        'scroll-mt-[calc(var(--league-toolbar-bottom)_+_7rem)] lg:scroll-mt-[calc(var(--league-toolbar-bottom)_+_1rem)]'
                                )}
                            >
                                {replacements.size > 0 ? 'Scenario roster' : 'Your roster'}
                            </h3>
                            {open && (
                                <div className='ml-auto flex flex-wrap items-center justify-end gap-1'>
                                    <Button
                                        type='button'
                                        variant='ghost'
                                        className='px-2 font-medium text-muted-foreground'
                                        disabled={!replacements.size}
                                        onClick={() => resetReplacements()}
                                    >
                                        Reset scenario
                                    </Button>
                                    <Button
                                        type='button'
                                        variant='ghost'
                                        className='px-2 font-medium text-muted-foreground'
                                        onClick={closeScenario}
                                    >
                                        Close scenario
                                    </Button>
                                </div>
                            )}
                        </header>
                        {roster.length > 0 ? (
                            <>
                                <p className='mt-0 mb-2 text-sm text-muted-foreground'>
                                    Strengths show up to three categories where a player beats the roster average.
                                    {hasPriorities &&
                                        ' Arrows show where a player helps or hurts your build priorities.'}
                                </p>
                                <ul
                                    className='panel-surface m-0 list-none divide-y divide-border px-3 sm:px-4'
                                    aria-busy={loading}
                                >
                                    {!open && (
                                        <li
                                            aria-hidden='true'
                                            className={cn(
                                                'hidden gap-2 py-2 text-sm font-medium text-muted-foreground md:grid',
                                                rosterColumns
                                            )}
                                        >
                                            <span>Player</span>
                                            <span>Strengths</span>
                                            {hasPriorities && <span>Hurts build</span>}
                                        </li>
                                    )}
                                    {roster.map((entry) => {
                                        const replacement = replacements.get(entry.playerKey);
                                        const slot = samples.get(entry.playerKey);
                                        const included =
                                            slot?.included ??
                                            (entry.position !== null && !isYahooReserveSlot(entry.position));
                                        const name = replacement?.player.name ?? entry.name;
                                        const eligiblePositions = entry.eligiblePositions.join(', ');
                                        const notes = [
                                            entry.position ?? 'Unknown slot',
                                            replacement
                                                ? `Replaces ${entry.name}`
                                                : eligiblePositions !== entry.position && eligiblePositions
                                        ]
                                            .filter(Boolean)
                                            .join(', ');

                                        return (
                                            <li
                                                key={entry.playerKey}
                                                className={cn(
                                                    'grid min-h-12 items-center gap-2 py-1.5',
                                                    open && included && 'grid-cols-[minmax(0,1fr)_auto]'
                                                )}
                                            >
                                                <div
                                                    className={cn(
                                                        'grid min-w-0 items-center gap-1',
                                                        !open && 'md:gap-2',
                                                        !open && rosterColumns
                                                    )}
                                                >
                                                    <div>
                                                        <span className='block font-medium wrap-anywhere'>{name}</span>
                                                        <span
                                                            className='block text-sm wrap-anywhere text-muted-foreground'
                                                            title={notes}
                                                        >
                                                            {notes}
                                                        </span>
                                                    </div>
                                                    <PlayerImpact
                                                        sample={replacement?.sample ?? slot?.sample}
                                                        included={included}
                                                        categories={orderedCategories}
                                                        rates={rosterRates}
                                                        priorityIds={priorityIds}
                                                        stacked={open}
                                                        loading={loading}
                                                    />
                                                </div>
                                                {open && included && (
                                                    <div className='flex justify-end gap-1'>
                                                        {replacement && (
                                                            <Button
                                                                type='button'
                                                                variant='ghost'
                                                                className='px-2 font-medium text-muted-foreground'
                                                                aria-label={`Undo replacement for ${entry.name}`}
                                                                onClick={() => undo(entry.playerKey)}
                                                            >
                                                                Undo
                                                            </Button>
                                                        )}
                                                        <Button
                                                            type='button'
                                                            variant='ghost'
                                                            className='px-2 font-medium text-primary hover:text-primary'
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
                            </>
                        ) : (
                            <p className='m-0 py-4 text-muted-foreground'>
                                {yourTeam ? 'No players on this roster.' : 'Yahoo didn’t return your roster.'}
                            </p>
                        )}
                    </section>

                    {open && !mobileScenario && (
                        <section
                            className='min-w-0 border-t border-border pt-2 lg:sticky lg:top-[calc(var(--league-toolbar-bottom)_+_1rem)] lg:border-t-0 lg:pt-0'
                            aria-labelledby={swapComparisonId}
                        >
                            <h3
                                ref={swapComparisonHeadingRef}
                                id={swapComparisonId}
                                tabIndex={-1}
                                className='panel-title scroll-mt-[calc(var(--league-toolbar-bottom)_+_7rem)] lg:scroll-mt-[calc(var(--league-toolbar-bottom)_+_1rem)]'
                            >
                                Swap comparison
                            </h3>
                            <RosterSwapComparison {...comparison} />
                        </section>
                    )}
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
                    onSelectionClose={showComparison}
                />
            )}
        </div>
    );
}
