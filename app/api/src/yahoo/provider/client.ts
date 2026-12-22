import { YahooLeagueError } from '../errors.ts';
import {
    type YahooLabPlayerSample,
    type YahooLabSearchPlayer,
    type YahooLeague,
    type YahooLeagueOption,
    type YahooMatchup,
    type YahooPickupCandidate,
    type YahooRoster,
    type YahooSeason,
    type YahooSeasonStatSource
} from '@draft-duck/core';
import { createYahooRead, invalidYahooResponse } from './transport.ts';

import {
    LEAGUE_KEY,
    TEAM_KEY,
    PLAYER_KEY,
    type Fields,
    object,
    fields,
    fieldsWithIndexedEntry,
    collection,
    requiredCollection,
    string,
    numeric,
    flag,
    requiredKey,
    requiredName
} from './parsing.ts';
import { type StatDefinition, type MemberLeague, definitions } from './categories.ts';
import { playerStats, player, production, normalizePlayerProduction } from './players.ts';
import {
    byeSchedule,
    teamStats,
    getYahooCoverage,
    inScoreboardWeek,
    scoreboardRanks,
    validateTeams
} from './scoreboards.ts';

const NBA_GAMES = 'users;use_login=1/games;game_codes=nba';
const PAGE_SIZE = 25;
const MAX_PLAYER_PAGES = 36;

function scoringWeek(value: unknown) {
    const week = numeric(value);
    return week !== null && Number.isInteger(week) && week >= 1 && week <= 53 ? week : null;
}

/** Keep a verified opening week even when the league has no completed results yet. */
function scoringCalendar(league: Fields, finished: boolean) {
    const start = scoringWeek(league.start_week);
    const current = scoringWeek(league.current_week);
    const end = league.end_week == null ? current : scoringWeek(league.end_week);

    if (!start || !current || !end || current < start || end < start) return {};
    if (finished && end > current) return {};
    if (!finished && end < current) return {};

    // Yahoo can still identify the final scoring week as current after the season ends.
    const last = finished ? end : current - 1;
    const weeks: number[] = [];
    for (let week = start; week <= last; week++) weeks.push(week);

    return { startWeek: start, weeks };
}

/** Normalize Yahoo league reads within the lifetime of one incoming API request. */
export class YahooLeagueClient {
    private readonly readYahoo: ReturnType<typeof createYahooRead>;

    constructor(accessToken: string, fetcher: typeof fetch = fetch, signal?: AbortSignal) {
        this.readYahoo = createYahooRead(accessToken, fetcher, signal);
    }

    private async read(resource: string) {
        const body = await this.readYahoo(resource);
        const content = object(object(body)?.fantasy_content);
        if (!content) throw invalidYahooResponse();

        return content;
    }

    private async nbaChildren(resource: 'teams' | 'leagues') {
        const content = await this.read(`${NBA_GAMES}/${resource}`);
        return requiredCollection(content.users, 'user')
            .flatMap((user) => requiredCollection(user.games, 'game'))
            .filter((game) => game.code === 'nba' && /^\d+$/.test(string(game.game_key) ?? ''))
            .flatMap((game) => requiredCollection(game[resource], resource === 'teams' ? 'team' : 'league'));
    }

    /** Identify the current season from Yahoo's game key, even when the user only has archived leagues. */
    async list(): Promise<YahooLeagueOption[]> {
        const [ownedLeagues, gameContent] = await Promise.all([this.nbaChildren('leagues'), this.read('game/nba')]);
        const currentGame = fields(gameContent.game);
        const currentGameKey = requiredKey(currentGame.game_key, /^\d+$/);
        if (currentGame.code !== 'nba') throw invalidYahooResponse();

        const leagues = new Map<string, YahooLeagueOption>();
        for (const league of ownedLeagues) {
            const leagueKey = requiredKey(league.league_key, LEAGUE_KEY);
            const isCurrentSeason = leagueKey.startsWith(`${currentGameKey}.l.`);
            leagues.set(leagueKey, {
                leagueKey,
                name: requiredName(league.name),
                season: string(league.season) ?? (isCurrentSeason ? string(currentGame.season) : null),
                isCurrentSeason
            });
        }

        return [...leagues.values()].sort((first, second) => {
            const difference = Number(second.leagueKey.split('.')[0]) - Number(first.leagueKey.split('.')[0]);
            return difference || first.name.localeCompare(second.name);
        });
    }

    /** Always authorize against the signed-in user's own NBA teams before querying the selected league. */
    async authorize(leagueKey: string): Promise<MemberLeague> {
        const teamKeys = (await this.nbaChildren('teams'))
            .map((team) => requiredKey(team.team_key, TEAM_KEY))
            .filter((teamKey) => teamKey.startsWith(`${leagueKey}.t.`));
        const ownedTeams = new Set(teamKeys);
        const [userTeamKey] = ownedTeams;
        if (!userTeamKey) {
            throw new YahooLeagueError(403, 'YAHOO_MEMBERSHIP', 'This Yahoo league is not assigned to your account.');
        }
        if (ownedTeams.size > 1) {
            throw new YahooLeagueError(
                422,
                'YAHOO_TEAM_AMBIGUOUS',
                'Yahoo returned more than one team for this account in the league.'
            );
        }

        const content = await this.read(`league/${leagueKey}/settings`);
        const league = fields(content.league);
        const settings = fields(league.settings);
        if (league.league_key !== leagueKey) throw invalidYahooResponse();

        const scoringType = string(settings.scoring_type ?? league.scoring_type);
        if (!scoringType) throw invalidYahooResponse();
        if (scoringType !== 'head' && scoringType !== 'headone') {
            throw new YahooLeagueError(422, 'YAHOO_FORMAT', 'Draft Duck supports Yahoo head-to-head category leagues.');
        }

        const statDefinitions = definitions(fields(settings.stat_categories).stats);
        const categories = statDefinitions
            .filter((stat) => stat.scoring)
            .map(({ id, key, label, direction }) => ({
                id,
                key,
                label,
                direction
            }));
        if (!categories.length || categories.length !== new Set(categories.map((category) => category.id)).size) {
            throw invalidYahooResponse();
        }

        const rosterPositions = collection(settings.roster_positions, 'roster_position').flatMap((row) => {
            const position = string(row.position);
            const count = numeric(row.count);
            return position && count !== null && Number.isInteger(count) && count > 0 ? [{ position, count }] : [];
        });

        const finished = flag(league.is_finished) === true;

        return {
            ...scoringCalendar(league, finished),
            leagueKey,
            userTeamKey,
            categories,
            rosterPositions,
            statDefinitions,
            finished,
            name: requiredName(league.name),
            season: string(league.season),
            expectedTeams: numeric(league.num_teams)
        };
    }

    async rosters(league: MemberLeague): Promise<YahooLeague> {
        const content = await this.read(`league/${league.leagueKey}/teams/roster`);
        const resource = fields(content.league);
        if (resource.league_key !== league.leagueKey) throw invalidYahooResponse();

        const teams: YahooRoster[] = requiredCollection(resource.teams, 'team').map((team) => {
            const roster = fieldsWithIndexedEntry(team.roster);
            const players = requiredCollection(roster.players, 'player').map((data) => player(data, roster).roster);
            if (new Set(players.map((entry) => entry.playerKey)).size !== players.length) throw invalidYahooResponse();

            return {
                teamKey: requiredKey(team.team_key, TEAM_KEY),
                name: requiredName(team.name),
                players
            };
        });
        validateTeams(teams, league);

        const { leagueKey, name, season, userTeamKey, categories, rosterPositions } = league;
        return { leagueKey, name, season, userTeamKey, categories, rosterPositions, teams, weeks: league.weeks };
    }

    async season(league: MemberLeague): Promise<Omit<YahooSeason, 'ranks'>> {
        const content = await this.read(`league/${league.leagueKey}/teams/stats`);
        const resource = fields(content.league);
        if (resource.league_key !== league.leagueKey) throw invalidYahooResponse();

        const teams = requiredCollection(resource.teams, 'team').map((team) => teamStats(team, league, 'season'));
        validateTeams(teams, league);

        return { categories: league.categories, teams, coverage: getYahooCoverage(league.categories, teams) };
    }

    /** Read the manager's pairing and optionally rank the other teams from the same scoreboard. */
    async matchup(
        league: MemberLeague,
        { includeWeeklyRanks = false, week: requested }: { includeWeeklyRanks?: boolean; week?: number } = {}
    ): Promise<
        Omit<YahooMatchup, 'results'> & { categoryWinners?: Map<string, string | null>; scheduled?: Set<string> }
    > {
        const suffix = requested ? `;week=${requested}` : '';
        const content = await this.read(`league/${league.leagueKey}/scoreboard${suffix}`);
        const resource = fields(content.league);
        if (resource.league_key !== league.leagueKey) throw invalidYahooResponse();

        const scoreboard = fieldsWithIndexedEntry(resource.scoreboard);
        const scoreboardWeek = numeric(scoreboard.week);
        const matchups =
            scoreboard.matchups === undefined
                ? []
                : requiredCollection(scoreboard.matchups, 'matchup', { allowMalformedEntries: true }).map(
                      fieldsWithIndexedEntry
                  );
        const isOwnedPairing = (matchup: Fields) =>
            collection(matchup.teams, 'team').some((team) => team.team_key === league.userTeamKey);
        const currentMatchups = matchups.filter((matchup) => inScoreboardWeek(matchup, scoreboardWeek));
        const currentOwned = currentMatchups.filter(isOwnedPairing);
        const [matchup] = currentOwned;
        if (currentOwned.length > 1) throw invalidYahooResponse();

        // A stale owned pairing can coexist with a valid current scoreboard when the manager has a bye.
        if (!matchup && matchups.some(isOwnedPairing)) {
            const hasCurrentPairing = currentMatchups.some((entry) =>
                collection(entry.teams, 'team').some((team) => {
                    const key = string(team.team_key);
                    return key && TEAM_KEY.test(key) && key.startsWith(`${league.leagueKey}.t.`);
                })
            );
            if (!hasCurrentPairing) throw invalidYahooResponse();
        }

        const week = scoreboardWeek ?? numeric(matchup?.week);
        // Historical reads must match the selected week. Some older pairings omit status.
        const unfinished = matchup?.status && matchup.status !== 'postevent';
        if (requested && (week !== requested || !currentMatchups.length || unfinished)) {
            throw invalidYahooResponse();
        }

        // Keep the pairing visible before play without presenting placeholder zeros as scores.
        const teams = collection(matchup?.teams, 'team').map((team) =>
            teamStats(matchup?.status === 'preevent' ? { ...team, team_stats: undefined } : team, league, 'week', week)
        );
        const teamKeys = new Set(teams.map((team) => team.teamKey));
        if (
            matchup &&
            (teams.length !== 2 ||
                teamKeys.size !== 2 ||
                [...teamKeys].some((key) => !key.startsWith(`${league.leagueKey}.t.`)))
        ) {
            throw invalidYahooResponse();
        }

        const weeklyRanks = includeWeeklyRanks
            ? scoreboardRanks(league, matchups, week, requested !== undefined)
            : undefined;

        const scheduled = requested ? byeSchedule(league, currentMatchups) : undefined;
        const winner = string(matchup?.winner_team_key);
        const categoryWinners = new Map<string, string | null>();

        // The default scoreboard can also be a completed matchup, including the final week.
        const completed = requested !== undefined || matchup?.status === 'postevent' || league.finished;
        if (completed && matchup) {
            if (winner && !teamKeys.has(winner)) throw invalidYahooResponse();

            for (const stat of collection(matchup.stat_winners, 'stat_winner')) {
                const id = string(stat.stat_id);
                const key = string(stat.winner_team_key);
                if (!id) continue;

                if (flag(stat.is_tied)) categoryWinners.set(id, null);
                else if (key && teamKeys.has(key)) categoryWinners.set(id, key);
            }
        }

        return {
            categories: league.categories,
            teams,
            coverage: getYahooCoverage(league.categories, teams),
            week,
            startsOn: string(matchup?.week_start),
            endsOn: string(matchup?.week_end),
            categoryWinners,
            ...(requested && {
                hasBye: scheduled !== undefined,
                scheduled,
                winner: winner ?? undefined,
                tied: flag(matchup?.is_tied) === true
            }),
            ...(weeklyRanks && { weeklyRanks })
        };
    }

    async rosterPlayers(teamKey: string) {
        const content = await this.read(`team/${teamKey}/roster/players/stats`);
        const team = fields(content.team);
        if (team.team_key !== teamKey) throw invalidYahooResponse();

        const roster = fieldsWithIndexedEntry(team.roster);
        const entries = requiredCollection(roster.players, 'player');
        const players = entries.map((data) => player(data, roster));
        if (new Set(players.map(({ roster }) => roster.playerKey)).size !== players.length)
            throw invalidYahooResponse();
        return players;
    }

    async playerStatDefinitions(league: MemberLeague) {
        const gameKey = league.leagueKey.split('.')[0];
        const content = await this.read(`game/${gameKey}/stat_categories`);
        const game = fields(content.game);
        return [...league.statDefinitions, ...definitions(fields(game.stat_categories).stats)];
    }

    async readPlayerStatsBatch(
        league: MemberLeague,
        playerKeys: string[],
        metadata: StatDefinition[],
        source: YahooSeasonStatSource
    ) {
        const requested = new Set(playerKeys);
        const players = `players;player_keys=${[...requested].join(',')}`;
        const gameKey = league.leagueKey.split('.')[0];
        const resource =
            source === 'average_season' ? `${players}/stats;type=average_season` : `game/${gameKey}/${players}/stats`;
        const samples = new Map<string, YahooLabPlayerSample>();
        const content = await this.read(resource);
        const data = source === 'average_season' ? content : fieldsWithIndexedEntry(content.game);
        const rows = requiredCollection(data.players, 'player', { allowMalformedEntries: true });

        // Duplicate rows are ambiguous even if only one of them has usable stats.
        const seen = new Set<string>();
        for (const entry of rows) {
            const row = fieldsWithIndexedEntry(entry);
            const key = string(row.player_key);
            if (!key || !requested.has(key)) continue;

            if (seen.has(key)) {
                samples.delete(key);
                continue;
            }

            seen.add(key);
            const normalized = normalizePlayerProduction(playerStats(row.player_stats), league, metadata, source);
            if (normalized.status !== 'missing') samples.set(key, normalized);
        }

        return samples;
    }

    async searchPlayers(league: MemberLeague, name: string): Promise<YahooLabSearchPlayer[]> {
        const content = await this.read(
            `league/${league.leagueKey}/players;search=${encodeURIComponent(name)};count=20;out=ownership`
        );
        const resource = fieldsWithIndexedEntry(content.league);
        if (resource.league_key !== league.leagueKey) throw invalidYahooResponse();

        const gamePrefix = `${league.leagueKey.split('.')[0]}.p.`;
        const players = new Map<string, YahooLabSearchPlayer>();
        for (const row of requiredCollection(resource.players, 'player', { allowMalformedEntries: true })) {
            const entry = fieldsWithIndexedEntry(row);
            const key = string(entry.player_key);
            if (!key || !PLAYER_KEY.test(key) || !key.startsWith(gamePrefix) || players.has(key)) continue;

            const fullName = string(fields(entry.name).full ?? entry.name);
            if (!fullName) continue;

            const { eligiblePositions } = player(entry, {}).roster;
            const ownershipType = string(fields(entry.ownership).ownership_type)?.toLowerCase();
            const ownership = {
                freeagents: 'free-agent',
                waivers: 'waiver',
                team: 'rostered'
            } as const;
            const label = Object.hasOwn(ownership, ownershipType ?? '')
                ? ownership[ownershipType as keyof typeof ownership]
                : null;

            players.set(key, { playerKey: key, name: fullName, eligiblePositions, ownership: label });
            if (players.size === 20) break;
        }

        return [...players.values()];
    }

    async teamLabPlayerStats(
        league: MemberLeague,
        playerKey: string,
        season: string,
        source: YahooSeasonStatSource
    ): Promise<YahooLabPlayerSample> {
        const gamePrefix = `${league.leagueKey.split('.')[0]}.p.`;
        if (!playerKey.startsWith(gamePrefix) || league.season !== season) {
            throw new YahooLeagueError(400, 'INVALID_PLAYER', 'Choose a player from this Yahoo league season.');
        }

        const metadata = await this.playerStatDefinitions(league);
        const samples = await this.readPlayerStatsBatch(league, [playerKey], metadata, source);
        return samples.get(playerKey) ?? { status: 'missing' };
    }

    /** Read only candidates Yahoo currently places in each league availability pool. */
    async available(league: MemberLeague, status: 'FA' | 'W', metadata: StatDefinition[]) {
        const candidates = new Map<string, YahooPickupCandidate>();
        const seen = new Set<string>();
        let complete = true;

        for (let page = 0; page < MAX_PLAYER_PAGES; page++) {
            const start = page * PAGE_SIZE;
            let content;
            try {
                content = await this.read(
                    `league/${league.leagueKey}/players;status=${status};start=${start};count=${PAGE_SIZE};out=stats,ownership`
                );
            } catch (error) {
                // Keep verified candidates when Yahoo throttles a scan. Auth and malformed responses still fail the read.
                if (!(error instanceof YahooLeagueError) || error.statusCode !== 503) throw error;
                return {
                    candidates: [...candidates.values()],
                    complete: false,
                    firstPageError: page === 0 ? error : undefined
                };
            }
            const resource = fields(content.league);
            if (resource.league_key !== league.leagueKey) throw invalidYahooResponse();

            const players = requiredCollection(resource.players, 'player');
            let newPlayers = 0;

            for (const entry of players) {
                const ownership = fields(entry.ownership);
                const availability = status === 'FA' ? 'free-agent' : 'waiver';
                const ownershipType = string(ownership.ownership_type)?.toLowerCase();
                if (ownershipType && ownershipType !== 'freeagents' && ownershipType !== 'waivers') {
                    complete = false;
                    continue;
                }
                if (
                    (ownershipType === 'waivers' && status === 'FA') ||
                    (ownershipType === 'freeagents' && status === 'W')
                ) {
                    complete = false;
                    continue;
                }

                const { player: candidate, sample } = production(player(entry, {}), league, metadata);
                if (seen.has(candidate.playerKey)) continue;

                seen.add(candidate.playerKey);
                newPlayers++;
                if (sample === 'no-games') continue;

                candidates.set(candidate.playerKey, {
                    ...candidate,
                    availability,
                    waiverDate: status === 'W' ? string(ownership.waiver_date) : null
                });
            }

            if (players.length < PAGE_SIZE) return { candidates: [...candidates.values()], complete };
            if (!newPlayers) break;
        }

        return { candidates: [...candidates.values()], complete: false };
    }
}
