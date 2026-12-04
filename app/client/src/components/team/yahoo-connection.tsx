// Official white wordmark published by Yahoo Fantasy Basketball. Keep its colors and aspect ratio.
import yahooFantasyWordmark from '@/assets/yahoo-fantasy-wordmark.png';
import {
    DEFAULT_WORKSPACE_SELECTION,
    isYahooSessionExpired,
    LeagueWorkspace,
    YAHOO_QUERIES,
    yahooQueryLifetime
} from '@/components/team/league-workspace';
import { Button } from '@/components/ui/button';
import { deleteYahooSession, exchangeYahooTicket, loadYahooLeagues, YahooApiError, yahooStartUrl } from '@/lib/api';
import type { DraftProfile, YahooLeagueOption } from '@draft-duck/core';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { useCallback, useEffect, useRef, useState } from 'react';

const CLAIM_KEY = 'dd.yahooClaim';
const SESSION_KEY = 'dd.yahooSession';
const EXPIRED_MESSAGE = 'Your Yahoo session expired. Connect again to load your leagues.';
const HANDOFF_MESSAGE = 'This Yahoo connection has expired or started in another tab. Connect again to continue.';
const UNAVAILABLE_MESSAGE = 'Yahoo connection is unavailable. Try again in a moment.';

function base64url(bytes: Uint8Array) {
    return btoa(String.fromCharCode(...bytes))
        .replaceAll('+', '-')
        .replaceAll('/', '_')
        .replace(/=+$/, '');
}

function returnMessage(error: string | null) {
    if (error === 'denied') return 'Yahoo access was declined. You can connect again when you’re ready.';
    if (error === 'expired') return HANDOFF_MESSAGE;
    return UNAVAILABLE_MESSAGE;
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

/** Restore the tab's Yahoo session, then hand the selected league to its workspace. */
export function YahooConnection({ profile }: { profile: DraftProfile }) {
    const router = useRouter();
    const queryClient = useQueryClient();
    const started = useRef(false);
    const [bearer, setBearer] = useState<string | null>(null);
    const [checking, setChecking] = useState(true);
    const [connecting, setConnecting] = useState(false);
    const [signingOut, setSigningOut] = useState(false);
    const [notice, setNotice] = useState('');
    const [selectedLeague, setSelectedLeague] = useState('');
    // Keep navigation in the connection so a league switch resets only league data.
    const [selection, setSelection] = useState(DEFAULT_WORKSPACE_SELECTION);

    const leagues = useQuery({
        ...yahooQueryLifetime,
        queryKey: [...YAHOO_QUERIES, 'leagues'],
        queryFn: ({ signal }) => loadYahooLeagues(bearer ?? '', signal),
        enabled: bearer !== null && !checking && !signingOut
    });
    const sessionExpired = isYahooSessionExpired(leagues.error);
    const activeLeague = leagues.data?.find((league) => league.leagueKey === selectedLeague);

    const clearSession = useCallback(
        (message: string) => {
            try {
                sessionStorage.removeItem(SESSION_KEY);
                sessionStorage.removeItem(CLAIM_KEY);
            } catch {
                // Clear the in-memory workspace even if the browser blocks storage access.
            }

            setBearer(null);
            setSelectedLeague('');
            setSelection(DEFAULT_WORKSPACE_SELECTION);
            setNotice(message);
            queryClient.removeQueries({ queryKey: YAHOO_QUERIES });
        },
        [queryClient]
    );
    const expireSession = useCallback(() => clearSession(EXPIRED_MESSAGE), [clearSession]);

    useEffect(() => {
        if (started.current) return;
        started.current = true;

        async function restoreSession() {
            const returned = new URLSearchParams(window.location.hash.slice(1));
            const ticket = returned.get('yahooTicket');
            const error = returned.get('yahooError');
            const fromYahoo = returned.has('yahooTicket') || returned.has('yahooError');
            if (fromYahoo) {
                // Remove the one-time handoff before making the exchange request.
                router.history.replace(`${window.location.pathname}${window.location.search}`);
                router.history.flush();
            }

            try {
                setBearer(sessionStorage.getItem(SESSION_KEY));
                const claim = sessionStorage.getItem(CLAIM_KEY);
                sessionStorage.removeItem(CLAIM_KEY);
                if (!fromYahoo) return;

                if (error) {
                    setNotice(returnMessage(error));
                    return;
                }
                if (!ticket || !claim) {
                    setNotice(HANDOFF_MESSAGE);
                    return;
                }

                const result = await exchangeYahooTicket(ticket, claim);
                sessionStorage.setItem(SESSION_KEY, result.bearer);
                queryClient.removeQueries({ queryKey: YAHOO_QUERIES });
                setBearer(result.bearer);
            } catch (failure) {
                setNotice(
                    failure instanceof YahooApiError && failure.status === 401 ? HANDOFF_MESSAGE : UNAVAILABLE_MESSAGE
                );
            } finally {
                setChecking(false);
            }
        }

        void restoreSession();
    }, [queryClient, router]);

    useEffect(() => {
        if (sessionExpired) expireSession();
    }, [expireSession, sessionExpired]);

    useEffect(() => {
        // Returning from Yahoo with Back may restore the page from the browser's cache.
        function resetConnectButton(event: PageTransitionEvent) {
            if (!event.persisted) return;

            sessionStorage.removeItem(CLAIM_KEY);
            setConnecting(false);
        }

        window.addEventListener('pageshow', resetConnectButton);
        return () => window.removeEventListener('pageshow', resetConnectButton);
    }, []);

    async function connect() {
        setNotice('');
        setConnecting(true);

        try {
            const claim = base64url(crypto.getRandomValues(new Uint8Array(32)));
            const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(claim));
            sessionStorage.setItem(CLAIM_KEY, claim);
            window.location.assign(yahooStartUrl(base64url(new Uint8Array(digest))));
        } catch {
            setConnecting(false);
            setNotice(UNAVAILABLE_MESSAGE);
        }
    }

    async function signOut() {
        if (!bearer) return;
        setNotice('');
        setSigningOut(true);

        try {
            await deleteYahooSession(bearer);
            clearSession('Signed out of Draft Duck’s Yahoo connection.');
        } catch {
            setNotice('Couldn’t sign out. Try signing out again.');
        } finally {
            setSigningOut(false);
        }
    }

    return (
        <>
            <section
                aria-labelledby='yahoo-connection-title'
                className='rounded-xl border border-border bg-card p-4 sm:p-5'
            >
                <div className='flex flex-col items-start gap-4 sm:flex-row sm:justify-between'>
                    <div className='min-w-0'>
                        <h2 id='yahoo-connection-title' className='mt-0 mb-1 text-lg font-semibold'>
                            {bearer && !checking ? 'Your leagues' : 'Yahoo Fantasy'}
                        </h2>
                        {!bearer && !checking && (
                            <p className='my-0 text-muted-foreground'>Connect your account to find your leagues.</p>
                        )}
                        {checking && (
                            <p className='my-0 text-muted-foreground' role='status'>
                                Checking Yahoo connection…
                            </p>
                        )}
                        {notice && (
                            <p className='mt-2 mb-0' role='status'>
                                {notice}
                            </p>
                        )}
                    </div>
                    {!checking && bearer && (
                        <Button type='button' variant='outline' disabled={signingOut} onClick={() => void signOut()}>
                            {signingOut ? 'Signing out…' : 'Sign out'}
                        </Button>
                    )}
                    {!checking && !bearer && (
                        <Button type='button' disabled={connecting} onClick={() => void connect()}>
                            {connecting ? 'Opening Yahoo…' : 'Sign in with Yahoo'}
                        </Button>
                    )}
                </div>

                {bearer && !checking && !signingOut && !sessionExpired && (
                    <div className='mt-4 flex flex-col gap-4'>
                        {leagues.isPending && (
                            <p className='my-0 text-muted-foreground' role='status'>
                                Loading your leagues…
                            </p>
                        )}
                        {leagues.isError && (
                            <div className='flex flex-wrap items-center gap-3'>
                                <p className='my-0' role='status'>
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
                                onSelect={setSelectedLeague}
                            />
                        )}
                        {leagues.data && (
                            <a
                                href='https://basketball.fantasysports.yahoo.com/'
                                className='flex w-fit min-h-11 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground'
                                rel='noreferrer'
                            >
                                <span className='rounded bg-foreground px-2 py-1.5'>
                                    <img
                                        src={yahooFantasyWordmark}
                                        alt=''
                                        width='227'
                                        height='32'
                                        className='block h-4 w-auto'
                                    />
                                </span>
                                Fantasy data provided by Yahoo Fantasy
                            </a>
                        )}
                    </div>
                )}
            </section>
            {bearer && activeLeague && !checking && !signingOut && !sessionExpired && (
                <LeagueWorkspace
                    key={activeLeague.leagueKey}
                    selectedLeague={activeLeague}
                    bearer={bearer}
                    profile={profile}
                    selection={selection}
                    onSelectionChange={setSelection}
                    onExpired={expireSession}
                />
            )}
        </>
    );
}
