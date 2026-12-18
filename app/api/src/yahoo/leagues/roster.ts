import { YahooLeagueError } from '../errors.ts';
import type { YahooLeagueClient } from '../provider/client.ts';
import type { MemberLeague } from '../provider/categories.ts';
import { isYahooReserveSlot, analyzeYahooRosterBuild, type YahooTeamLabSnapshot } from '@draft-duck/core';
import { collectPlayerSamples } from '../provider/player-samples.ts';
import { invalidYahooResponse } from '../provider/transport.ts';

/** Join eligible roster slots to one sample per player, shared across teams if needed. */
export async function currentRosterBuild(yahoo: YahooLeagueClient, league: MemberLeague) {
    const [{ teams }, metadata] = await Promise.all([yahoo.rosters(league), yahoo.playerStatDefinitions(league)]);
    const active = new Set<string>();
    for (const { players } of teams) {
        for (const { playerKey, position } of players) {
            if (position && !isYahooReserveSlot(position)) active.add(playerKey);
        }
    }

    const { samples, source } = await collectPlayerSamples([...active], league.categories, (batch, source) =>
        yahoo.readPlayerStatsBatch(league, batch, metadata, source)
    );
    const rosters = teams.map(({ teamKey, name, players: roster }) => {
        let partial = false;
        const players = roster.flatMap(({ playerKey, position }) => {
            if (position && isYahooReserveSlot(position)) return [];

            const sample = samples.get(playerKey);
            if (sample?.status === 'no-games') return [];
            if (!position || sample?.status !== 'ready') {
                partial = true;
                return [];
            }

            return [sample.production];
        });
        return { teamKey, name, players, partial };
    });

    const actual = analyzeYahooRosterBuild(league.categories, rosters, league.userTeamKey);
    return { teams, samples, source, actual };
}

/** Include the manager's samples so the client can compare scenarios against a fixed league snapshot. */
export async function teamLab(yahoo: YahooLeagueClient, league: MemberLeague): Promise<YahooTeamLabSnapshot> {
    const { categories, season, userTeamKey } = league;
    if (season === null) {
        throw new YahooLeagueError(422, 'YAHOO_SEASON_UNKNOWN', 'Yahoo did not return the league season.');
    }

    const { teams, samples, source, actual } = await currentRosterBuild(yahoo, league);
    const team = teams.find(({ teamKey }) => teamKey === userTeamKey);
    if (!team) throw invalidYahooResponse();

    const roster = team.players.map((entry) => {
        const position = entry.position?.toUpperCase();
        const included = !!position && !isYahooReserveSlot(position);
        const sample = included ? samples.get(entry.playerKey) : undefined;

        return { ...entry, included, sample: sample ?? { status: 'missing' as const } };
    });

    return { userTeamKey, categories, season, source, roster, actual };
}
