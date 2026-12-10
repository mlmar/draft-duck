// Official white wordmark published by Yahoo Fantasy Basketball. Keep its colors and aspect ratio.
import yahooFantasyWordmark from '@/assets/yahoo-fantasy-wordmark.png';
import { DEFAULT_WORKSPACE_SELECTION, LeagueWorkspace } from '@/components/team/league-workspace';
import { Button } from '@/components/ui/button';
import { useYahooConnect } from '@/hooks/use-yahoo-connect';
import { loadYahooLeagues } from '@/lib/api';
import { isYahooSessionExpired, YAHOO_QUERIES, yahooQueryLifetime } from '@/lib/yahoo-query';
import type { DraftProfile, YahooLeagueOption } from '@draft-duck/core';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ChevronsUpDown, Ellipsis } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

const LEAGUE_KEY = 'dd.yahooLeague';

function rememberLeague(key: string | null) {
    try {
        if (key) sessionStorage.setItem(LEAGUE_KEY, key);
        else sessionStorage.removeItem(LEAGUE_KEY);
    } catch {
        // A blocked preference must not prevent the league from opening.
    }
}

function rememberedLeague() {
    try {
        return sessionStorage.getItem(LEAGUE_KEY);
    } catch {
        return null;
    }
}

function LeaguePicker({
    leagues,
    selected,
    onSelect
}: {
    leagues: YahooLeagueOption[];
    selected: string;
    onSelect: (key: string) => void;
}) {
    if (!leagues.length) return <p className='my-0'>Yahoo returned no NBA leagues for this account.</p>;

    const hasSeasonInfo = leagues.every(({ isCurrentSeason }) => isCurrentSeason !== undefined);
    const current = leagues.filter(({ isCurrentSeason }) => isCurrentSeason === true);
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
            <div className='flex flex-wrap gap-2'>
                {options.map(({ leagueKey, name }) => (
                    <Button
                        key={leagueKey}
                        type='button'
                        variant={selected === leagueKey ? 'secondary' : 'outline'}
                        aria-pressed={selected === leagueKey}
                        onClick={() => onSelect(leagueKey)}
                        className='h-auto min-h-11 w-full justify-start py-2 text-left whitespace-normal sm:w-auto'
                    >
                        {name}
                    </Button>
                ))}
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
                <details className='border-t border-border pt-2'>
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

/** Select a league for the current Yahoo session and keep the workspace focused on it. */
export function YahooConnection({ profile }: { profile: DraftProfile }) {
    const triedInitialSelection = useRef(false);
    const focusSelectedLeague = useRef(false);
    const [selectedLeague, setSelectedLeague] = useState('');
    const [pickerOpen, setPickerOpen] = useState(false);
    // A league switch resets league data and scenarios. The active view remains selected.
    const [selection, setSelection] = useState(DEFAULT_WORKSPACE_SELECTION);

    const resetSelection = useCallback(() => {
        rememberLeague(null);
        triedInitialSelection.current = false;
        focusSelectedLeague.current = false;
        setSelectedLeague('');
        setPickerOpen(false);
        setSelection(DEFAULT_WORKSPACE_SELECTION);
    }, []);
    const { bearer, checking, connecting, signingOut, notice, connect, expireSession, signOut } =
        useYahooConnect(resetSelection);

    const leagues = useQuery({
        ...yahooQueryLifetime,
        queryKey: [...YAHOO_QUERIES, 'leagues'],
        queryFn: ({ signal }) => loadYahooLeagues(bearer ?? '', signal),
        enabled: bearer !== null && !checking && !signingOut
    });
    const sessionExpired = isYahooSessionExpired(leagues.error);
    const activeLeague = leagues.data?.find((league) => league.leagueKey === selectedLeague);

    useEffect(() => {
        if (sessionExpired) expireSession();
    }, [expireSession, sessionExpired]);

    useEffect(() => {
        if (triedInitialSelection.current || !bearer || checking || !leagues.data || sessionExpired) return;
        triedInitialSelection.current = true;

        const remembered = rememberedLeague();
        if (remembered && leagues.data.some(({ leagueKey }) => leagueKey === remembered)) {
            setSelectedLeague(remembered);
            return;
        }

        if (remembered) rememberLeague(null);
        const [current, anotherCurrent] = leagues.data.filter(({ isCurrentSeason }) => isCurrentSeason === true);
        if (current && !anotherCurrent && leagues.data.every(({ isCurrentSeason }) => isCurrentSeason !== undefined)) {
            setSelectedLeague(current.leagueKey);
        }
    }, [bearer, checking, leagues.data, sessionExpired]);

    useEffect(() => {
        if (!activeLeague || !focusSelectedLeague.current) return;

        focusSelectedLeague.current = false;
        document.getElementById('league-name')?.focus();
    }, [activeLeague]);

    function selectLeague(key: string) {
        if (key === selectedLeague) {
            setPickerOpen(false);
            document.getElementById('switch-league')?.focus();
            return;
        }

        triedInitialSelection.current = true;
        focusSelectedLeague.current = true;
        setSelectedLeague(key);
        setPickerOpen(false);
    }

    const onLeagueLoaded = useCallback(
        (key: string) => {
            if (key === selectedLeague) rememberLeague(key);
        },
        [selectedLeague]
    );

    const onLeagueUnavailable = useCallback(
        (key: string) => {
            if (key === selectedLeague && rememberedLeague() === key) rememberLeague(null);
        },
        [selectedLeague]
    );

    const signedIn = bearer !== null && !checking && !sessionExpired;
    const account = signedIn && (
        <details className='relative'>
            <summary
                className='flex size-11 cursor-pointer list-none items-center justify-center rounded-lg border border-border bg-card hover:bg-muted marker:hidden [&::-webkit-details-marker]:hidden'
                aria-label='Yahoo account'
            >
                <Ellipsis aria-hidden='true' className='size-5' />
            </summary>
            <div className='absolute top-full right-0 z-30 mt-1 rounded-lg border border-border bg-card p-1'>
                <Button type='button' variant='ghost' disabled={signingOut} onClick={() => void signOut()}>
                    {signingOut ? 'Signing out…' : 'Sign out'}
                </Button>
            </div>
        </details>
    );
    const picker = leagues.data && (
        <LeaguePicker leagues={leagues.data} selected={selectedLeague} onSelect={selectLeague} />
    );

    if (bearer && signedIn && activeLeague) {
        return (
            <>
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
                            <Button
                                id='switch-league'
                                type='button'
                                variant='ghost'
                                className='w-11 px-0 sm:w-auto sm:px-3'
                                aria-label='Switch league'
                                aria-expanded={pickerOpen}
                                aria-controls='switch-league-panel'
                                onClick={() => setPickerOpen((open) => !open)}
                            >
                                <ChevronsUpDown aria-hidden='true' />
                                <span className='hidden sm:inline'>Switch league</span>
                            </Button>
                            {account}
                        </>
                    }
                    leaguePicker={
                        <div
                            id='switch-league-panel'
                            className='panel-inset border-t border-border py-3'
                            hidden={!pickerOpen}
                        >
                            {picker}
                        </div>
                    }
                    notice={notice}
                />
                <YahooAttribution />
            </>
        );
    }

    let title = 'Connect Yahoo';
    if (checking || sessionExpired) title = 'Team';
    else if (signedIn) title = 'Choose your league';

    return (
        <>
            <section
                aria-labelledby='yahoo-connection-title'
                className='panel-surface panel-inset grid max-w-2xl gap-3 py-4 sm:py-5'
            >
                <div className='flex items-start justify-between gap-3'>
                    <h1 id='yahoo-connection-title' className='m-0 text-2xl leading-tight md:text-3xl'>
                        {title}
                    </h1>
                    {account}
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
                {!checking && !signedIn && !sessionExpired && (
                    <>
                        <p className='m-0 text-muted-foreground'>
                            Sign in with read-only access to find your leagues and see how your roster fits your build.
                        </p>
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
                    </>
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
                        {picker}
                    </>
                )}
            </section>
            {signedIn && leagues.data && <YahooAttribution />}
        </>
    );
}
