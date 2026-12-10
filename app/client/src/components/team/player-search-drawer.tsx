import { StatPlaceholder } from '@/components/team/league-loading';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { useMediaQuery } from '@/hooks/use-media-query';
import { loadYahooLabPlayerStats, searchYahooPlayers, YahooApiError } from '@/lib/api';
import type { YahooLabPlayerSample, YahooLabSearchPlayer, YahooTeamLabSnapshot } from '@draft-duck/core';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

const ownershipLabels = { rostered: 'Rostered', 'free-agent': 'Free agent', waiver: 'On waivers' };

function useMobileDrawerViewport(active: boolean) {
    const [viewport, setViewport] = useState<{ height: number; offsetTop: number } | null>(null);

    useEffect(() => {
        if (!active) return;

        const visualViewport = window.visualViewport;
        const update = () => {
            setViewport({
                height: visualViewport?.height ?? window.innerHeight,
                offsetTop: visualViewport?.offsetTop ?? 0
            });
        };

        // Mobile keyboards can shrink and offset the visual viewport without resizing the page.
        update();
        visualViewport?.addEventListener('resize', update);
        visualViewport?.addEventListener('scroll', update);
        window.addEventListener('resize', update);

        return () => {
            visualViewport?.removeEventListener('resize', update);
            visualViewport?.removeEventListener('scroll', update);
            window.removeEventListener('resize', update);
        };
    }, [active]);

    return active ? viewport : null;
}

type PlayerSearchDrawerProps = {
    target: { playerKey: string; name: string } | null;
    triggerRef: React.RefObject<HTMLButtonElement | null>;
    leagueKey: string;
    bearer: string;
    snapshot: Pick<YahooTeamLabSnapshot, 'season' | 'source'>;
    cachedSamples: Map<string, YahooLabPlayerSample>;
    excluded: ReadonlySet<string>;
    onClose: () => void;
    onExpired: () => void;
    onSelect: (player: YahooLabSearchPlayer, sample: YahooLabPlayerSample) => void;
};

/** Find a replacement, then load its comparison-period stats before applying it to the scenario. */
export function PlayerSearchDrawer({
    target,
    triggerRef,
    leagueKey,
    bearer,
    snapshot,
    cachedSamples,
    excluded,
    onClose,
    onExpired,
    onSelect
}: PlayerSearchDrawerProps) {
    const inputRef = useRef<HTMLInputElement>(null);
    const [input, setInput] = useState('');
    const [debouncedName, setDebouncedName] = useState('');
    const [selected, setSelected] = useState<YahooLabSearchPlayer | null>(null);
    const isDesktop = useMediaQuery('(min-width: 768px)');
    const open = target !== null;
    const viewport = useMobileDrawerViewport(open && !isDesktop);
    const name = input.trim();

    useEffect(() => {
        if (!open || name.length < 2) return;

        const timer = window.setTimeout(() => setDebouncedName(name), 300);
        return () => window.clearTimeout(timer);
    }, [name, open]);

    // Switching the key immediately cancels a superseded search during the debounce interval.
    const searchName = open && name.length >= 2 && name === debouncedName ? name : '';
    const search = useQuery({
        queryKey: ['yahoo', leagueKey, 'team-lab-search', searchName],
        queryFn: ({ signal }) => searchYahooPlayers(bearer, leagueKey, searchName, signal),
        enabled: !!searchName,
        gcTime: 0,
        retry: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false
    });
    const selectedKey = selected?.playerKey ?? '';
    const stats = useQuery({
        queryKey: ['yahoo', leagueKey, 'team-lab-player', snapshot.season, snapshot.source, selectedKey],
        queryFn: ({ signal }) => loadYahooLabPlayerStats(bearer, leagueKey, selectedKey, snapshot, signal),
        enabled: open && !!selectedKey,
        gcTime: 0,
        retry: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false
    });
    const expired = [search.error, stats.error].some((error) => error instanceof YahooApiError && error.status === 401);

    useEffect(() => {
        if (expired) onExpired();
    }, [expired, onExpired]);

    const applySelection = useCallback(
        (player: YahooLabSearchPlayer, sample: YahooLabPlayerSample) => {
            // Retry missing data if this player is selected again during the same snapshot.
            if (sample.status !== 'missing') cachedSamples.set(player.playerKey, sample);

            onSelect(player, sample);
            setInput('');
            setDebouncedName('');
            setSelected(null);
        },
        [cachedSamples, onSelect]
    );

    useEffect(() => {
        if (!open || !selected || !stats.data || expired) return;

        applySelection(selected, stats.data);
    }, [applySelection, expired, open, selected, stats.data]);

    function selectPlayer(player: YahooLabSearchPlayer) {
        const sample = cachedSamples.get(player.playerKey);
        if (sample) {
            applySelection(player, sample);
        } else {
            setSelected(player);
        }
    }

    const searching = name.length >= 2 && (!searchName || search.isPending || search.isFetching);
    const readingStats = !!selected && (stats.isPending || stats.isFetching);
    const players = searchName ? (search.data?.players ?? []) : [];
    let message = '';

    if (readingStats) {
        message = `Loading stats for ${selected?.name}…`;
    } else if (searching) {
        message = 'Searching Yahoo players…';
    } else if (name.length < 2) {
        message = 'Enter at least two characters.';
    } else if (!search.error && !players.length) {
        message = 'No Yahoo players match that name.';
    }

    function updateInput(next: string) {
        if (next.trim() === name) {
            setInput(next);
            return;
        }

        setInput(next);
        setDebouncedName('');
        setSelected(null);
    }

    return (
        <Drawer
            open={open}
            direction={isDesktop ? 'right' : 'bottom'}
            repositionInputs={isDesktop}
            onOpenChange={(next) => {
                if (!next) {
                    setInput('');
                    setDebouncedName('');
                    setSelected(null);
                    onClose();
                }
            }}
        >
            <DrawerContent
                onOpenAutoFocus={(event) => {
                    event.preventDefault();
                    inputRef.current?.focus();
                }}
                onCloseAutoFocus={(event) => {
                    event.preventDefault();
                    triggerRef.current?.focus({ preventScroll: true });
                }}
                style={
                    viewport
                        ? {
                              top: `calc(10svh + ${viewport.offsetTop}px)`,
                              bottom: 'auto',
                              marginTop: 0,
                              height: `calc(${viewport.height}px - 10svh)`,
                              maxHeight: `calc(${viewport.height}px - 10svh)`
                          }
                        : undefined
                }
            >
                <div className='shrink-0 space-y-2 border-b border-border px-4 py-3'>
                    <div className='flex items-center justify-between gap-3'>
                        <DrawerTitle className='m-0'>Find a replacement</DrawerTitle>
                        <DrawerClose asChild>
                            <Button type='button' variant='ghost'>
                                Close
                            </Button>
                        </DrawerClose>
                    </div>
                    <DrawerDescription className='m-0'>Replace {target?.name} in the scenario.</DrawerDescription>
                    <Input
                        ref={inputRef}
                        type='search'
                        aria-label='Player name'
                        placeholder='Search Yahoo players'
                        maxLength={80}
                        value={input}
                        onChange={(event) => updateInput(event.target.value)}
                    />
                </div>
                <div className='flex min-h-0 flex-1 flex-col'>
                    <div className='flex min-h-12 shrink-0 items-center gap-2 px-4 text-sm'>
                        <p role='status' className={message ? 'm-0 text-muted-foreground' : 'sr-only'}>
                            {message}
                        </p>
                        {search.error && !searching && !expired && (
                            <>
                                <p role='alert' className='m-0 flex-1'>
                                    Couldn’t search Yahoo players.
                                </p>
                                <Button
                                    type='button'
                                    variant='outline'
                                    className='shrink-0'
                                    onClick={() => void search.refetch()}
                                >
                                    Try again
                                </Button>
                            </>
                        )}
                        {stats.error && !readingStats && !expired && (
                            <>
                                <p role='alert' className='m-0 flex-1'>
                                    Couldn’t load stats for {selected?.name}.
                                </p>
                                <Button
                                    type='button'
                                    variant='outline'
                                    className='shrink-0'
                                    onClick={() => void stats.refetch()}
                                >
                                    Retry stats
                                </Button>
                            </>
                        )}
                    </div>
                    <div
                        aria-label='Search results'
                        aria-busy={searching || readingStats}
                        className='min-h-0 flex-1 overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))]'
                    >
                        {searching ? (
                            <ul
                                aria-hidden='true'
                                className='m-0 grid list-none p-0 max-md:divide-y max-md:divide-border md:gap-2'
                            >
                                {[1, 2, 3].map((row) => (
                                    <li
                                        key={row}
                                        className='grid min-h-16 content-center gap-2 rounded-lg border border-border px-3'
                                    >
                                        <StatPlaceholder className='w-32' />
                                        <StatPlaceholder className='w-16' />
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <ul className='m-0 grid list-none p-0 max-md:divide-y max-md:divide-border md:gap-2'>
                                {players.map((player) => {
                                    const inRoster = excluded.has(player.playerKey);
                                    const details = [
                                        player.eligiblePositions.join(', '),
                                        player.ownership && ownershipLabels[player.ownership],
                                        inRoster && 'Already on your roster'
                                    ].filter(Boolean);

                                    return (
                                        <li key={player.playerKey}>
                                            <Button
                                                type='button'
                                                variant='outline'
                                                className='grid min-h-16 w-full justify-start justify-items-start gap-0 py-2 text-left whitespace-normal disabled:text-muted-foreground disabled:opacity-100 max-md:rounded-none max-md:border-transparent max-md:focus-visible:ring-inset'
                                                disabled={inRoster || readingStats}
                                                onClick={() => selectPlayer(player)}
                                            >
                                                <span className='font-semibold'>{player.name}</span>
                                                {details.length > 0 && (
                                                    <span className='text-xs font-normal text-muted-foreground'>
                                                        {details.join(' · ')}
                                                    </span>
                                                )}
                                            </Button>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </div>
                </div>
            </DrawerContent>
        </Drawer>
    );
}
