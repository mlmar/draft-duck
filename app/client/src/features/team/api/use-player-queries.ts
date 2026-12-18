import { loadYahooLabPlayerStats, searchYahooPlayers } from '@/features/team/api/yahoo';
import { YAHOO_QUERIES, yahooPrivateQuery } from '@/features/team/api/yahoo-query';
import type { YahooTeamLabSnapshot } from '@draft-duck/core';
import { useQuery } from '@tanstack/react-query';

export function usePlayerQueries(
    bearer: string,
    leagueKey: string,
    snapshot: Pick<YahooTeamLabSnapshot, 'season' | 'source'>,
    searchName: string,
    selectedKey: string
) {
    const search = useQuery({
        ...yahooPrivateQuery,
        queryKey: [...YAHOO_QUERIES, leagueKey, 'team-lab-search', searchName],
        queryFn: ({ signal }) => searchYahooPlayers(bearer, leagueKey, searchName, signal),
        enabled: !!searchName,
        retry: false
    });

    const stats = useQuery({
        ...yahooPrivateQuery,
        queryKey: [...YAHOO_QUERIES, leagueKey, 'team-lab-player', snapshot.season, snapshot.source, selectedKey],
        queryFn: ({ signal }) => loadYahooLabPlayerStats(bearer, leagueKey, selectedKey, snapshot, signal),
        enabled: !!selectedKey,
        retry: false
    });
    return { search, stats };
}
