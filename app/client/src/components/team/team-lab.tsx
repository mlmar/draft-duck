import { measureBuildImpact } from '@/components/team/build-impact';
import { PlayerSearchDrawer } from '@/components/team/player-search-drawer';
import { RosterBuildChart } from '@/components/team/roster-build-chart';
import { RosterBuildSettings } from '@/components/team/roster-build-settings';
import { summarizeRosterFit } from '@/components/team/roster-insights';
import { Button } from '@/components/ui/button';
import {
    analyzeYahooRosterScenario,
    archetypeLabel,
    isYahooReserveSlot,
    type DraftProfile,
    type YahooCategory,
    type YahooLabPlayerSample,
    type YahooLabSearchPlayer,
    type YahooLeague,
    type YahooRosterBuild,
    type YahooTeamLabSnapshot
} from '@draft-duck/core';
import { cn } from '@/lib/utils';
import { useCallback, useId, useRef, useState, type ReactNode } from 'react';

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
    loading,
    error,
    children
}: {
    profile: DraftProfile;
    categories: YahooCategory[];
    userTeamKey: string;
    actual?: YahooRosterBuild;
    loading: boolean;
    error?: ReactNode;
    children: ReactNode;
}) {
    const { strongest, gap, hasWeightedCategories, hasMeasurements, complete } = summarizeRosterFit(
        categories,
        profile,
        userTeamKey,
        actual
    );

    let status = '';
    if (loading) status = 'Comparing your roster with your league…';
    else if (!hasWeightedCategories) status = 'Your build gives no weight to the categories Yahoo returned.';
    else if (!hasMeasurements) status = 'Roster comparisons are unavailable for your weighted categories.';
    else if (!complete) status = 'Some Yahoo stats are missing. Ranks use the teams with available data.';
    else if (!gap) status = 'No weighted categories rank in the bottom third.';

    return (
        <section
            aria-labelledby='roster-insights-title'
            className='grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-3 rounded-xl border border-border bg-card p-4 lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:items-center'
        >
            <div>
                <h2 id='roster-insights-title' className='m-0 text-lg font-semibold'>
                    Roster insights
                </h2>
                <p className='m-0 text-sm text-muted-foreground'>
                    {archetypeLabel(profile.archetypeId) ?? 'Custom build'}
                </p>
            </div>
            <div className='col-start-2 row-start-1 lg:col-start-3'>{children}</div>
            <div className='col-span-2 grid gap-2 empty:hidden lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:border-l lg:border-border lg:pl-4'>
                {(gap || strongest) && (
                    <dl className='m-0 flex flex-wrap gap-x-8 gap-y-2'>
                        {gap && (
                            <div>
                                <dt className='text-xs font-medium text-muted-foreground'>Category to improve</dt>
                                <dd className='m-0 text-sm'>
                                    <strong>{gap.label}</strong> · Rank {gap.rank} of {gap.comparableTeams}
                                </dd>
                            </div>
                        )}
                        {strongest && (
                            <div>
                                <dt className='text-xs font-medium text-muted-foreground'>Strongest category</dt>
                                <dd className='m-0 text-sm'>
                                    <strong>{strongest.label}</strong> · Rank {strongest.rank} of{' '}
                                    {strongest.comparableTeams}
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
    const triggerRef = useRef<HTMLButtonElement | null>(null);
    const headingId = useId();
    const yourTeam = league.teams.find(({ teamKey }) => teamKey === league.userTeamKey);
    const roster = snapshot?.roster ?? yourTeam?.players ?? [];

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

    const canTryScenario = snapshot?.roster.some(({ included }) => included) && !refreshing;

    return (
        <div className='grid min-w-0 gap-4'>
            <RosterFitSummary
                profile={profile}
                categories={categories}
                userTeamKey={league.userTeamKey}
                actual={actual}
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

            {open && (
                <div className='sticky top-0 z-20 flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2 lg:hidden'>
                    <div role='status' className='min-w-0'>
                        <span className='block text-sm font-medium'>Weighted build impact</span>
                        <span className='block text-xs leading-4 text-muted-foreground'>{status}</span>
                    </div>
                    <a
                        className='flex min-h-11 items-center text-sm font-medium whitespace-nowrap text-primary underline underline-offset-4'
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
                <section
                    className='min-w-0 rounded-xl border border-border bg-card'
                    aria-labelledby='your-roster-title'
                >
                    <header className='flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2 sm:px-5'>
                        <h3 id='your-roster-title' className='m-0 text-lg font-semibold'>
                            Your roster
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
                                variant='outline'
                                onClick={onRefresh}
                                disabled={loading || refreshing}
                            >
                                {refreshing ? 'Refreshing…' : 'Refresh'}
                            </Button>
                        )}
                    </header>
                    {roster.length > 0 ? (
                        <ul className='m-0 list-none divide-y divide-border px-4 sm:px-5'>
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
                                                className='block truncate text-xs text-muted-foreground'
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
                        <p className='m-0 p-4 text-muted-foreground'>
                            {yourTeam ? 'No players on this roster.' : 'Yahoo didn’t return your roster.'}
                        </p>
                    )}
                </section>

                <div className='min-w-0 overflow-hidden rounded-xl border border-border bg-card lg:sticky lg:top-4'>
                    <RosterBuildSettings profile={profile} />
                    <RosterBuildChart
                        headingId={headingId}
                        categories={categories}
                        profile={profile}
                        userTeamKey={league.userTeamKey}
                        actual={actual}
                        scenario={scenario}
                        impact={impact}
                        loading={loading}
                    />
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
