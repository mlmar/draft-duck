// Official white wordmark published by Yahoo Fantasy Basketball. Keep its colors and aspect ratio.
import yahooFantasyWordmark from '@/assets/yahoo-fantasy-wordmark.png';
import { PageMasthead } from '@/shared/ui/app-chrome';
import { WeightChart } from '@/build/editor/weight-chart';
import { PageShell } from '@/shared/ui/page-shell';
import { LeagueWorkspace } from '@/features/team/workspace/league-workspace';
import { Button } from '@/shared/ui/button';
import { Drawer, DrawerClose, DrawerContent, DrawerTitle, DrawerTrigger } from '@/shared/ui/drawer';
import { useMediaQuery } from '@/shared/hooks/use-media-query';
import { profileToBuildDraft } from '@/build/model/build-draft';
import { cn } from '@/shared/utils';
import { archetypeLabel, type DraftProfile, type YahooLeagueOption } from '@draft-duck/core';
import { Link } from '@tanstack/react-router';
import { Check, ChevronRight, ChevronsUpDown, Ellipsis } from 'lucide-react';
import { useRef, useState } from 'react';

import { useLeagueSelection } from './use-league-selection';

type LeaguePickerProps = {
    leagues: YahooLeagueOption[];
    selected: string;
    onSelect: (key: string) => void;
};

function LeaguePicker({ leagues, selected, onSelect }: LeaguePickerProps) {
    if (!leagues.length) return <p className='my-0'>Yahoo returned no NBA leagues for this account.</p>;

    const hasSeasonInfo = leagues.every(({ isCurrentSeason }) => isCurrentSeason !== undefined);
    const current = leagues.filter(({ isCurrentSeason }) => isCurrentSeason === true);
    const selectedPrevious = leagues.some(
        ({ leagueKey, isCurrentSeason }) => leagueKey === selected && isCurrentSeason === false
    );
    const previous = new Map<string, YahooLeagueOption[]>();

    // The API orders leagues by game key, so earlier groups represent newer seasons.
    for (const league of leagues) {
        if (league.isCurrentSeason !== false) continue;
        const season = league.season ?? 'Season unavailable';
        const group = previous.get(season) ?? [];
        group.push(league);
        previous.set(season, group);
    }

    function leagueButtons(options: YahooLeagueOption[]) {
        return (
            <div className='panel-surface overflow-hidden'>
                {options.map(({ leagueKey, name }) => {
                    const isSelected = leagueKey === selected;
                    const Icon = isSelected ? Check : ChevronRight;

                    return (
                        <Button
                            key={leagueKey}
                            type='button'
                            variant={isSelected ? 'secondary' : 'ghost'}
                            aria-pressed={selected ? isSelected : undefined}
                            onClick={() => onSelect(leagueKey)}
                            className='h-auto min-h-11 w-full justify-between rounded-none border-b-border px-4 py-3 text-left whitespace-normal last:border-b-transparent hover:bg-secondary/40 focus-visible:ring-inset motion-safe:active:translate-y-0'
                        >
                            <span className='min-w-0 wrap-anywhere'>{name}</span>
                            <Icon aria-hidden='true' className='text-primary' />
                        </Button>
                    );
                })}
            </div>
        );
    }

    if (!hasSeasonInfo) {
        return (
            <div className='grid gap-2'>
                <p className='m-0 text-sm text-muted-foreground' role='status'>
                    Yahoo season information is unavailable.
                </p>
                {leagueButtons(leagues)}
            </div>
        );
    }

    return (
        <div className='grid gap-4'>
            {current.length ? (
                leagueButtons(current)
            ) : (
                <p className='m-0 text-muted-foreground'>No leagues for the current Yahoo season.</p>
            )}
            {previous.size > 0 && (
                <details className='border-t border-border pt-2' open={selectedPrevious}>
                    <summary className='min-h-11 cursor-pointer py-2.5 font-medium'>Show previous seasons</summary>
                    <div className='grid gap-4 pt-1'>
                        {[...previous].map(([season, options]) => (
                            <div key={season} className='grid gap-2'>
                                <h3 className='m-0 text-sm font-semibold'>{season}</h3>
                                {leagueButtons(options)}
                            </div>
                        ))}
                    </div>
                </details>
            )}
        </div>
    );
}

function SwitchLeagueDrawer({ leagues, selected, onSelect }: LeaguePickerProps) {
    const isDesktop = useMediaQuery('(min-width: 768px)');
    const prefersReducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
    const [open, setOpen] = useState(false);
    const pendingLeague = useRef<string | null>(null);

    return (
        <Drawer open={open} onOpenChange={setOpen} direction={isDesktop ? 'right' : 'bottom'} autoFocus>
            <DrawerTrigger asChild>
                <Button
                    type='button'
                    variant='ghost'
                    className='w-11 px-0 sm:w-auto sm:px-3'
                    aria-label='Switch league'
                >
                    <ChevronsUpDown aria-hidden='true' />
                    <span className='hidden sm:inline'>Switch league</span>
                </Button>
            </DrawerTrigger>
            <DrawerContent
                aria-describedby={undefined}
                className='data-[vaul-drawer-direction=bottom]:h-auto'
                disableAnimation={prefersReducedMotion}
                onCloseAutoFocus={(event) => {
                    const key = pendingLeague.current;
                    if (key === null) return;

                    // Select after the focus trap releases so the new league heading can receive focus.
                    pendingLeague.current = null;
                    event.preventDefault();
                    onSelect(key);
                }}
            >
                <div className='panel-inset flex shrink-0 items-center justify-between gap-3 border-b border-border py-2'>
                    <DrawerTitle className='m-0'>Switch league</DrawerTitle>
                    <DrawerClose asChild>
                        <Button type='button' variant='ghost'>
                            Close
                        </Button>
                    </DrawerClose>
                </div>
                <div
                    data-vaul-no-drag
                    className='panel-inset min-h-0 overflow-y-auto pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]'
                >
                    <LeaguePicker
                        leagues={leagues}
                        selected={selected}
                        onSelect={(key) => {
                            if (key !== selected) pendingLeague.current = key;
                            setOpen(false);
                        }}
                    />
                </div>
            </DrawerContent>
        </Drawer>
    );
}

function YahooAttribution() {
    return (
        <a
            href='https://basketball.fantasysports.yahoo.com/'
            className='flex w-fit min-h-11 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground'
            rel='noreferrer'
        >
            <span className='rounded bg-foreground px-2 py-1.5'>
                <img src={yahooFantasyWordmark} alt='' width='227' height='32' className='block h-4 w-auto' />
            </span>
            Fantasy data provided by Yahoo Fantasy
        </a>
    );
}

function SavedBuildPanel({ profile }: { profile: DraftProfile }) {
    const { enabledCats, stances, intensity } = profileToBuildDraft(profile);

    return (
        <section
            aria-labelledby='yahoo-saved-build-title'
            className='panel-surface panel-inset grid min-w-0 gap-3 py-4'
        >
            <div className='grid gap-1'>
                <h2 id='yahoo-saved-build-title' className='m-0 text-sm font-medium text-muted-foreground'>
                    Your saved build
                </h2>
                <p className='panel-title'>{archetypeLabel(profile.archetypeId) ?? 'Custom build'}</p>
            </div>
            <WeightChart enabledCats={enabledCats} stances={stances} tuners={intensity} variant='mini' compact />
        </section>
    );
}

/** Select a league for the current Yahoo session and keep the workspace focused on it. */
export function YahooConnection({ profile }: { profile: DraftProfile | null }) {
    const {
        connection,
        leagues,
        sessionExpired,
        activeLeague,
        selection,
        setSelection,
        selectLeague,
        onLeagueLoaded,
        onLeagueUnavailable,
        selectedLeague
    } = useLeagueSelection();
    const { bearer, checking, connecting, signingOut, notice, connect, expireSession, signOut } = connection;

    const signedIn = bearer !== null && !checking && !sessionExpired;
    const account = signedIn && (
        <details className='relative'>
            <summary
                className='flex size-11 cursor-pointer list-none items-center justify-center rounded-lg border border-border bg-card hover:bg-muted marker:hidden [&::-webkit-details-marker]:hidden'
                aria-label='Yahoo account'
            >
                <Ellipsis aria-hidden='true' className='size-5' />
            </summary>
            <div className='absolute top-full right-0 z-40 mt-1 rounded-lg border border-border bg-card p-1'>
                <Button type='button' variant='ghost' disabled={signingOut} onClick={() => void signOut()}>
                    {signingOut ? 'Signing out…' : 'Sign out'}
                </Button>
            </div>
        </details>
    );
    if (bearer && signedIn && activeLeague && leagues.data) {
        return (
            <PageShell wide className='grid grid-cols-1 content-start gap-3 pt-0 pb-6 md:gap-4 md:pt-0 md:pb-8'>
                <PageMasthead backToHome />
                <LeagueWorkspace
                    key={activeLeague.leagueKey}
                    selectedLeague={activeLeague}
                    bearer={bearer}
                    profile={profile}
                    selection={selection}
                    onSelectionChange={setSelection}
                    onExpired={expireSession}
                    onLeagueLoaded={onLeagueLoaded}
                    onLeagueUnavailable={onLeagueUnavailable}
                    headerControls={
                        <>
                            <SwitchLeagueDrawer
                                leagues={leagues.data}
                                selected={selectedLeague}
                                onSelect={selectLeague}
                            />
                            {account}
                        </>
                    }
                    notice={notice}
                />
                <YahooAttribution />
            </PageShell>
        );
    }

    let title = 'Connect Yahoo';
    if (checking || sessionExpired) title = 'Team';
    else if (signedIn) title = 'Choose your league';

    const showConnect = !checking && !signedIn && !sessionExpired;

    return (
        <PageShell wide className='max-w-4xl pt-0 pb-6 md:pt-0 md:pb-8'>
            <PageMasthead backToHome />
            <section
                aria-labelledby='yahoo-connection-title'
                className={cn(
                    'mt-5 mb-4 grid gap-5 md:mt-7 md:mb-5',
                    showConnect && profile && 'md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] md:items-start md:gap-8'
                )}
            >
                <div className='grid min-w-0 gap-3'>
                    <div className='grid gap-1'>
                        <div className='flex items-center justify-between gap-3'>
                            <h1 id='yahoo-connection-title' className='m-0 leading-tight text-balance'>
                                {title}
                            </h1>
                            {account}
                        </div>
                        {showConnect && (
                            <p className='m-0 max-w-[65ch] text-pretty text-muted-foreground'>
                                Sign in with read-only access to find your leagues and compare builds for your roster.
                            </p>
                        )}
                    </div>
                    {notice && (
                        <p className='m-0' role='status'>
                            {notice}
                        </p>
                    )}
                    {(checking || sessionExpired) && (
                        <p className='m-0 text-muted-foreground' role='status'>
                            Checking Yahoo connection…
                        </p>
                    )}
                    {showConnect && (
                        <div className='flex flex-wrap items-center gap-x-4 gap-y-2'>
                            <Button type='button' disabled={connecting} onClick={() => void connect()}>
                                {connecting ? 'Opening Yahoo…' : 'Sign in with Yahoo'}
                            </Button>
                            <Link
                                to='/how-it-works'
                                hash='yahoo-data'
                                className='flex min-h-11 items-center text-sm text-primary underline underline-offset-4'
                            >
                                How we use Yahoo data
                            </Link>
                        </div>
                    )}
                    {signedIn && !signingOut && (
                        <>
                            {leagues.isPending && (
                                <p className='m-0 text-muted-foreground' role='status'>
                                    Loading your leagues…
                                </p>
                            )}
                            {leagues.isError && (
                                <div className='flex flex-wrap items-center gap-3'>
                                    <p className='m-0' role='status'>
                                        Couldn’t load your leagues.
                                    </p>
                                    <Button type='button' variant='outline' onClick={() => void leagues.refetch()}>
                                        Try again
                                    </Button>
                                </div>
                            )}
                            {leagues.data && (
                                <LeaguePicker
                                    leagues={leagues.data}
                                    selected={selectedLeague}
                                    onSelect={selectLeague}
                                />
                            )}
                        </>
                    )}
                </div>
                {showConnect && profile && <SavedBuildPanel profile={profile} />}
            </section>
            {signedIn && leagues.data && <YahooAttribution />}
        </PageShell>
    );
}
