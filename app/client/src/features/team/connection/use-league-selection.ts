import { DEFAULT_WORKSPACE_SELECTION } from '../workspace/views';
import { useYahooConnect } from '@/features/team/connection/use-yahoo-connect';
import { loadYahooLeagues } from '@/features/team/api/yahoo';
import { isYahooSessionExpired, YAHOO_QUERIES, yahooQueryLifetime } from '@/features/team/api/yahoo-query';
import { useQuery } from '@tanstack/react-query';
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

export function useLeagueSelection() {
    const triedInitialSelection = useRef(false);
    const focusSelectedLeague = useRef(false);
    const [selectedLeague, setSelectedLeague] = useState('');
    // A league switch resets league data and scenarios. The active view remains selected.
    const [selection, setSelection] = useState(DEFAULT_WORKSPACE_SELECTION);

    const resetSelection = useCallback(() => {
        rememberLeague(null);
        triedInitialSelection.current = false;
        focusSelectedLeague.current = false;
        setSelectedLeague('');
        setSelection(DEFAULT_WORKSPACE_SELECTION);
    }, []);
    const connection = useYahooConnect(resetSelection);
    const { bearer, checking, signingOut, expireSession } = connection;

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
        triedInitialSelection.current = true;
        focusSelectedLeague.current = true;
        setSelectedLeague(key);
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

    return {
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
    };
}
