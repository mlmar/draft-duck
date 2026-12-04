import { measureBuildImpact } from '@/components/team/build-impact';
import { PlayerSearchDrawer } from '@/components/team/player-search-drawer';
import { RosterBuildChart } from '@/components/team/roster-build-chart';
import { RosterBuildSettings } from '@/components/team/roster-build-settings';
import { Button } from '@/components/ui/button';
import {
    analyzeYahooRosterScenario,
    isYahooReserveSlot,
    type DraftProfile,
    type YahooLabPlayerSample,
    type YahooLabSearchPlayer,
    type YahooLeague,
    type YahooTeamLabSnapshot
} from '@draft-duck/core';
import { cn } from 'cn';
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
    const scenario =
        open && snapshot
            ? analyzeYahooRosterScenario(snapshot, new Map([...replacements].map(([key, { sample }]) => [key, sample])))
            : undefined;
    const impact =
        actual && scenario && replacements.size > 0
            ? measureBuildImpact(categories, profile, league.userTeamKey, actual, scenario)
            : undefined;

    let status = 'Actual roster';
    if (open) status = 'No changes yet';
    if (impact) {
        const { improved, declined, unavailable } = impact.weighted;
        status = `${improved} improved · ${declined} declined`;
        if (unavailable) status += ` · ${unavailable} unavailable`;
    }

    return (
        <div className='grid min-w-0 gap-4 lg:grid-cols-2 lg:items-start'>
            <div className='sticky top-0 z-20 grid min-h-16 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 lg:hidden'>
                <div role='status' className='min-w-0'>
                    <span className='block text-sm font-medium'>{open ? 'Weighted build impact' : 'Build fit'}</span>
                    <span className='block min-h-8 text-xs leading-4 text-muted-foreground'>{status}</span>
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
                    error={error}
                />
            </div>

            <section className='min-w-0 rounded-xl border border-border bg-card' aria-labelledby='your-roster-title'>
                <header className='space-y-3 border-b border-border px-4 py-3 sm:px-5'>
                    <div className='flex flex-wrap items-center justify-between gap-2'>
                        <h3 id='your-roster-title' className='m-0 text-lg font-semibold'>
                            Your roster
                        </h3>
                        <Button
                            type='button'
                            variant='outline'
                            onClick={onRefresh}
                            disabled={open || loading || refreshing}
                        >
                            {refreshing ? 'Refreshing…' : 'Refresh'}
                        </Button>
                    </div>
                    <div className='flex flex-wrap gap-2'>
                        <Button
                            type='button'
                            className='min-w-36'
                            variant={open ? 'secondary' : 'default'}
                            aria-pressed={open}
                            disabled={!open && (!snapshot || refreshing)}
                            onClick={toggleScenario}
                        >
                            {open ? 'Close Team Lab' : 'Try a scenario'}
                        </Button>
                        <Button
                            type='button'
                            variant='ghost'
                            className={cn(!open && 'invisible')}
                            disabled={!open || !replacements.size}
                            onClick={() => setReplacements(new Map())}
                        >
                            Reset scenario
                        </Button>
                    </div>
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
                                    className='grid min-h-16 grid-cols-[minmax(0,1fr)_7.75rem] items-center gap-2 py-2'
                                >
                                    <div className='min-w-0'>
                                        <span className='block font-medium wrap-anywhere'>{name}</span>
                                        <span className='block truncate text-xs text-muted-foreground' title={notes}>
                                            {notes}
                                        </span>
                                    </div>
                                    <div className={cn('flex justify-end gap-1', (!open || !included) && 'invisible')}>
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
                                            disabled={!open || !included}
                                            aria-label={`Replace ${name}`}
                                            onClick={(event) => {
                                                triggerRef.current = event.currentTarget;
                                                setTarget(entry);
                                            }}
                                        >
                                            Replace
                                        </Button>
                                    </div>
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
