import {
    analyzeYahooRosterBuild,
    type CatKey,
    type YahooCategory,
    type YahooCoverage,
    type YahooDropCandidate,
    type YahooLeague,
    type YahooLeagueOption,
    type YahooMatchup,
    type YahooPickupCandidate,
    type YahooProduction,
    type YahooRoster,
    type YahooRosterPlayer,
    type YahooSeason,
    type YahooTeamStats
} from '@draft-duck/core';

const API_ROOT = 'https://fantasysports.yahooapis.com/fantasy/v2/';
const NBA_GAMES = 'users;use_login=1/games;game_codes=nba';
const PAGE_SIZE = 25;
const MAX_PLAYER_PAGES = 36;
const ROSTER_READ_CONCURRENCY = 4;
const LEAGUE_KEY = /^\d+\.l\.\d+$/;
const TEAM_KEY = /^\d+\.l\.\d+\.t\.\d+$/;
const PLAYER_KEY = /^\d+\.p\.\d+$/;
const RESERVE_SLOTS = new Set(['IL', 'IL+', 'IR', 'IR+', 'NA']);
const CATEGORY_KEYS = new Map<string, CatKey>([
    ['PTS', 'pts'],
    ['POINTS', 'pts'],
    ['REB', 'trb'],
    ['TOTALREBOUNDS', 'trb'],
    ['AST', 'ast'],
    ['ASSISTS', 'ast'],
    ['ST', 'stl'],
    ['STL', 'stl'],
    ['STEALS', 'stl'],
    ['BLK', 'blk'],
    ['BLOCKEDSHOTS', 'blk'],
    ['3PM', 'fg3'],
    ['3PTM', 'fg3'],
    ['3PTMADE', 'fg3'],
    ['3POINTSHOTSMADE', 'fg3'],
    ['FG3M', 'fg3'],
    ['FG%', 'fgPct'],
    ['FIELDGOALPERCENTAGE', 'fgPct'],
    ['FIELDGOALSPERCENTAGE', 'fgPct'],
    ['FT%', 'ftPct'],
    ['FREETHROWPERCENTAGE', 'ftPct'],
    ['FREETHROWSPERCENTAGE', 'ftPct'],
    ['TO', 'tov'],
    ['TOV', 'tov'],
    ['TURNOVERS', 'tov']
]);

type Fields = Record<string, unknown>;
type StatDefinition = {
    id: string;
    label: string;
    officialName: string | null;
    key: CatKey | null;
    direction: 'higher' | 'lower';
    scoring: boolean;
};
type MemberLeague = Omit<YahooLeague, 'teams'> & {
    expectedTeams: number | null;
    statDefinitions: StatDefinition[];
    finished: boolean;
};
type Player = { roster: YahooRosterPlayer; totals: Fields; stats: Map<string, string | number> };
type PlayerProduction = { player: YahooDropCandidate; sample: 'ready' | 'no-games' | 'missing' };

export const yahooLeagueKeyPattern = LEAGUE_KEY;

export class YahooLeagueError extends Error {
    constructor(
        readonly statusCode: 400 | 401 | 403 | 422 | 502 | 503,
        readonly code: string,
        message: string
    ) {
        super(message);
    }
}

function invalidYahooResponse() {
    return new YahooLeagueError(502, 'YAHOO_UPSTREAM', 'Yahoo returned an unexpected league response.');
}

function object(value: unknown): Fields | null {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;

    return value as Fields;
}

/** Yahoo JSON represents resource fields as a metadata array followed by subresource objects. */
function fields(value: unknown): Fields {
    if (!Array.isArray(value)) return object(value) ?? {};

    const members = value.flatMap((item: unknown) => (Array.isArray(item) ? item : [item]));
    return Object.fromEntries(members.flatMap((member: unknown) => Object.entries(object(member) ?? {})));
}

function fieldsWithIndexedEntry(value: unknown): Fields {
    const resource = fields(value);

    // Yahoo can put a subresource under an indexed entry alongside the metadata.
    return { ...fields(resource['0']), ...resource };
}

/** Collections use numeric keys and a separate count, or arrays for nested stat lists. */
function collection(value: unknown, key: string): Fields[] {
    let members: unknown[];
    if (Array.isArray(value)) {
        members = value;
    } else {
        const data = object(value);
        if (!data) return [];

        members = Object.entries(data)
            .filter(([index]) => /^\d+$/.test(index))
            .map(([, entry]) => entry);

        if (Object.hasOwn(data, key)) members.push(data);
    }

    return members.map((member) => fields(fields(member)[key]));
}

function requiredCollection(value: unknown, key: string): Fields[] {
    const raw = object(value);
    const entries = collection(value, key);
    const unrecognized = !entries.length && !Array.isArray(value) && numeric(raw?.count) !== 0;
    const malformed = entries.some((entry) => !Object.keys(entry).length);
    if (unrecognized || malformed) throw invalidYahooResponse();

    return entries;
}

function string(value: unknown) {
    if (typeof value === 'string') return value.trim() || null;
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
    return null;
}

function numeric(value: unknown) {
    const raw = string(value);
    if (!raw || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)) return null;

    const number = Number(raw);
    return Number.isFinite(number) ? number : null;
}

function flag(value: unknown): boolean | null {
    if (value === true || value === 1 || value === '1') return true;
    if (value === false || value === 0 || value === '0') return false;
    return null;
}

function requiredKey(value: unknown, pattern: RegExp): string {
    const key = string(value);
    if (!key || !pattern.test(key)) throw invalidYahooResponse();
    return key;
}

function requiredName(value: unknown): string {
    const name = string(value);
    if (!name) throw invalidYahooResponse();
    return name;
}

const labelKey = (label: string) => label.toUpperCase().replace(/[^A-Z0-9%/]/g, '');

function definitions(stats: unknown): StatDefinition[] {
    return collection(stats, 'stat').flatMap((stat) => {
        const id = string(stat.stat_id);
        const label = string(stat.display_name) ?? string(stat.name);
        if (!id || !/^\d+$/.test(id) || !label) return [];

        const officialName = string(stat.name);
        const key = CATEGORY_KEYS.get(labelKey(label)) ?? CATEGORY_KEYS.get(labelKey(officialName ?? '')) ?? null;
        const order = string(stat.sort_order);
        const direction = order === '0' || (order === null && key === 'tov') ? 'lower' : 'higher';

        return [
            {
                id,
                label,
                officialName,
                key,
                direction,
                scoring: flag(stat.is_only_display_stat) !== true && flag(stat.enabled) !== false
            }
        ];
    });
}

function statValues(stats: unknown) {
    const values = new Map<string, string | number>();
    for (const stat of collection(fieldsWithIndexedEntry(stats).stats, 'stat')) {
        const id = string(stat.stat_id);
        const value = stat.value;
        if (id && (typeof value === 'string' || typeof value === 'number')) values.set(id, value);
    }
    return values;
}

function percentage(value: string | number | undefined) {
    const raw = string(value);
    if (!raw) return null;

    const hasPercentSign = raw.endsWith('%');
    const numericValue = numeric(hasPercentSign ? raw.slice(0, -1) : raw);
    if (numericValue === null || numericValue < 0 || numericValue > 100) return null;
    if (hasPercentSign || numericValue > 1) return numericValue / 100;
    return numericValue;
}

function creditedValues(categories: YahooCategory[], stats: Map<string, string | number>) {
    return Object.fromEntries(
        categories.map(({ id, key, label }) => {
            const value = stats.get(id);
            return [id, key === 'fgPct' || key === 'ftPct' || label.includes('%') ? percentage(value) : numeric(value)];
        })
    );
}

function findStat(stats: Map<string, string | number>, definitions: StatDefinition[], labels: readonly string[]) {
    for (const stat of definitions) {
        if (labels.includes(labelKey(stat.label)) || labels.includes(labelKey(stat.officialName ?? ''))) {
            const value = stats.get(stat.id);
            if (value !== undefined) return value;
        }
    }
}

/** Yahoo exposes shooting volume through individual stats or a display-only made/attempted pair. */
function shootingTotals(
    stats: Map<string, string | number>,
    metadata: StatDefinition[],
    divisor = 1
): YahooProduction['shooting'] {
    const result: YahooProduction['shooting'] = {};
    const shots = [
        { key: 'fgPct', made: ['FGM'], attempted: ['FGA'], combined: ['FGM/A', 'FGM/FGA'] },
        { key: 'ftPct', made: ['FTM'], attempted: ['FTA'], combined: ['FTM/A', 'FTM/FTA'] }
    ] as const;

    for (const shot of shots) {
        let made = numeric(findStat(stats, metadata, shot.made));
        let attempted = numeric(findStat(stats, metadata, shot.attempted));

        if (made === null || attempted === null) {
            const compound = string(findStat(stats, metadata, shot.combined));
            const [partMade, partAttempted] = compound?.split('/') ?? [];
            made = numeric(partMade);
            attempted = numeric(partAttempted);
        }

        if (made !== null && attempted !== null && made >= 0 && attempted >= made) {
            result[shot.key] = { made: made / divisor, attempted: attempted / divisor };
        }
    }
    return result;
}

function player(data: Fields, roster: Fields): Player {
    const selected = fields(data.selected_position);
    const position = string(selected.position);
    const metadata = fields(data.name);
    const positions: unknown[] = Array.isArray(data.eligible_positions) ? data.eligible_positions : [];
    const eligiblePositions = positions.flatMap((entry) => {
        const eligiblePosition = string(fields(entry).position ?? entry);
        return eligiblePosition ? [eligiblePosition] : [];
    });

    // Unknown drop status, injured-list positions, and Yahoo lock markers rule out a suggested drop.
    const canDrop =
        flag(data.is_undroppable) === false &&
        flag(data.is_locked) !== true &&
        flag(selected.is_locked) !== true &&
        flag(data.is_editable) !== false &&
        flag(roster.is_editable) !== false &&
        position !== null &&
        !RESERVE_SLOTS.has(position.toUpperCase());

    return {
        roster: {
            playerKey: requiredKey(data.player_key, PLAYER_KEY),
            name: requiredName(metadata.full ?? data.name),
            position,
            eligiblePositions,
            canDrop
        },
        totals: fieldsWithIndexedEntry(data.player_stats),
        stats: statValues(data.player_stats)
    };
}

/** A missing game count or unexpected split cannot be used as a per-game sample. */
function production(entry: Player, league: MemberLeague, metadata: StatDefinition[]): PlayerProduction {
    const base = {
        playerKey: entry.roster.playerKey,
        name: entry.roster.name,
        positions: entry.roster.eligiblePositions
    };
    const season = string(entry.totals.season);
    const split = string(entry.totals.coverage_type);
    const games = numeric(findStat(entry.stats, metadata, ['GP', 'GAMESPLAYED']));
    const expectedPeriod = (!split || split === 'season') && (!season || !league.season || season === league.season);

    if (!expectedPeriod || games === null || !Number.isInteger(games) || games < 1) {
        return {
            player: { ...base, values: {}, shooting: {} },
            sample: expectedPeriod && games === 0 ? 'no-games' : 'missing'
        };
    }

    const values = creditedValues(league.categories, entry.stats);
    for (const category of league.categories) {
        const value = values[category.id];
        if (
            value !== undefined &&
            value !== null &&
            category.key !== 'fgPct' &&
            category.key !== 'ftPct' &&
            !category.label.includes('%')
        ) {
            values[category.id] = value / games;
        }
    }

    return { player: { ...base, values, shooting: shootingTotals(entry.stats, metadata, games) }, sample: 'ready' };
}

function teamStats(
    team: Fields,
    league: MemberLeague,
    coverage: 'season' | 'week',
    week?: number | null
): YahooTeamStats {
    const reported = fieldsWithIndexedEntry(team.team_stats);
    const sourceCoverage = string(reported.coverage_type);
    const sourceSeason = string(reported.season);
    const sourceWeek = numeric(reported.week);
    const wrongCoverage = sourceCoverage !== null && sourceCoverage !== coverage;
    const wrongSeason = sourceSeason !== null && league.season !== null && sourceSeason !== league.season;
    const wrongWeek =
        coverage === 'week' && week !== undefined && week !== null && sourceWeek !== null && sourceWeek !== week;

    // A response for another scoring window cannot establish a credited result for this view.
    const stats = wrongCoverage || wrongSeason || wrongWeek ? new Map<string, string | number>() : statValues(reported);
    return {
        teamKey: requiredKey(team.team_key, TEAM_KEY),
        name: requiredName(team.name),
        values: creditedValues(league.categories, stats),
        shooting: shootingTotals(stats, league.statDefinitions)
    };
}

function getYahooCoverage(categories: YahooCategory[], teams: YahooTeamStats[]): YahooCoverage {
    let available = 0;

    for (const team of teams) {
        for (const category of categories) {
            const value = team.values[category.id];
            if (value !== undefined && value !== null) available++;
        }
    }

    if (!available) return 'unavailable';
    return available === categories.length * teams.length ? 'complete' : 'partial';
}

function validateTeams(teams: { teamKey: string }[], league: MemberLeague) {
    const keys = new Set(teams.map((team) => team.teamKey));
    if (keys.size !== teams.length || (league.expectedTeams !== null && teams.length !== league.expectedTeams)) {
        throw invalidYahooResponse();
    }
    if (!keys.has(league.userTeamKey) || [...keys].some((key) => !key.startsWith(`${league.leagueKey}.t.`))) {
        throw invalidYahooResponse();
    }
}

function canFillSlot(slot: string, positions: string[]) {
    const eligible = positions
        .map((position) => position.toUpperCase())
        .filter((position) => !RESERVE_SLOTS.has(position));
    if (slot === 'BN' || slot === 'UTIL') return eligible.length > 0;
    if (slot === 'G') return eligible.some((position) => position === 'PG' || position === 'SG' || position === 'G');
    if (slot === 'F') return eligible.some((position) => position === 'SF' || position === 'PF' || position === 'F');
    return eligible.includes(slot);
}

export class YahooLeagueClient {
    // All constituent reads share a deadline, so paging cannot hold a route open indefinitely.
    private readonly deadline = AbortSignal.timeout(25_000);

    constructor(
        private readonly accessToken: string,
        private readonly fetcher: typeof fetch = fetch
    ) {}

    private async read(resource: string) {
        const url = new URL(resource, API_ROOT);
        url.searchParams.set('format', 'json');

        try {
            const response = await this.fetcher(url, {
                headers: { Authorization: `Bearer ${this.accessToken}`, Accept: 'application/json' },
                redirect: 'error',
                signal: AbortSignal.any([this.deadline, AbortSignal.timeout(8_000)])
            });

            if (response.status === 401) {
                throw new YahooLeagueError(401, 'YAHOO_RECONNECT', 'Reconnect your Yahoo account to continue.');
            }

            if (response.status === 429 || response.status >= 500) {
                throw new YahooLeagueError(
                    503,
                    'YAHOO_UNAVAILABLE',
                    'Yahoo is temporarily unavailable. Try again shortly.'
                );
            }

            if (!response.ok) throw invalidYahooResponse();

            const content = object(object(await response.json())?.fantasy_content);
            if (!content) throw invalidYahooResponse();

            return content;
        } catch (error) {
            if (error instanceof YahooLeagueError) throw error;
            if (
                this.deadline.aborted ||
                (error instanceof Error && ['TimeoutError', 'AbortError'].includes(error.name))
            ) {
                throw new YahooLeagueError(
                    503,
                    'YAHOO_UNAVAILABLE',
                    'Yahoo is temporarily unavailable. Try again shortly.'
                );
            }

            throw invalidYahooResponse();
        }
    }

    private async nbaChildren(resource: 'teams' | 'leagues') {
        const content = await this.read(`${NBA_GAMES}/${resource}`);
        return requiredCollection(content.users, 'user')
            .flatMap((user) => requiredCollection(user.games, 'game'))
            .filter((game) => game.code === 'nba' && /^\d+$/.test(string(game.game_key) ?? ''))
            .flatMap((game) => requiredCollection(game[resource], resource === 'teams' ? 'team' : 'league'));
    }

    async list(): Promise<YahooLeagueOption[]> {
        const leagues = new Map<string, YahooLeagueOption>();
        for (const league of await this.nbaChildren('leagues')) {
            const leagueKey = requiredKey(league.league_key, LEAGUE_KEY);
            leagues.set(leagueKey, { leagueKey, name: requiredName(league.name) });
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

        return {
            leagueKey,
            userTeamKey,
            categories,
            rosterPositions,
            statDefinitions,
            finished: flag(league.is_finished) === true,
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
        return { leagueKey, name, season, userTeamKey, categories, rosterPositions, teams };
    }

    async season(league: MemberLeague): Promise<Omit<YahooSeason, 'ranks'>> {
        const content = await this.read(`league/${league.leagueKey}/teams/stats`);
        const resource = fields(content.league);
        if (resource.league_key !== league.leagueKey) throw invalidYahooResponse();

        const teams = requiredCollection(resource.teams, 'team').map((team) => teamStats(team, league, 'season'));
        validateTeams(teams, league);

        // Preserve Yahoo's credited totals as received. Weekly reconstruction needs live reconciliation.
        return { categories: league.categories, teams, coverage: getYahooCoverage(league.categories, teams) };
    }

    async matchup(league: MemberLeague): Promise<Omit<YahooMatchup, 'results'>> {
        const content = await this.read(`league/${league.leagueKey}/scoreboard`);
        const resource = fields(content.league);
        if (resource.league_key !== league.leagueKey) throw invalidYahooResponse();

        const scoreboard = fieldsWithIndexedEntry(resource.scoreboard);
        const scoreboardWeek = numeric(scoreboard.week);
        const matchups = scoreboard.matchups === undefined ? [] : requiredCollection(scoreboard.matchups, 'matchup');
        const owned = matchups
            .map(fieldsWithIndexedEntry)
            .filter((matchup) =>
                collection(matchup.teams, 'team').some((team) => team.team_key === league.userTeamKey)
            );
        const [matchup] = owned;
        const matchupWeek = numeric(matchup?.week);
        if (owned.length > 1 || (matchupWeek !== null && scoreboardWeek !== null && matchupWeek !== scoreboardWeek)) {
            throw invalidYahooResponse();
        }

        const week = matchupWeek ?? scoreboardWeek;
        const teams = collection(matchup?.teams, 'team').map((team) => teamStats(team, league, 'week', week));
        const teamKeys = new Set(teams.map((team) => team.teamKey));
        if (
            matchup &&
            (teams.length !== 2 ||
                teamKeys.size !== 2 ||
                [...teamKeys].some((key) => !key.startsWith(`${league.leagueKey}.t.`)))
        ) {
            throw invalidYahooResponse();
        }

        return {
            categories: league.categories,
            teams,
            coverage: getYahooCoverage(league.categories, teams),
            week,
            startsOn: string(matchup?.week_start),
            endsOn: string(matchup?.week_end)
        };
    }

    private async rosterPlayers(teamKey: string) {
        const content = await this.read(`team/${teamKey}/roster/players/stats`);
        const team = fields(content.team);
        if (team.team_key !== teamKey) throw invalidYahooResponse();

        const roster = fieldsWithIndexedEntry(team.roster);
        const players = requiredCollection(roster.players, 'player').map((data) => player(data, roster));
        if (new Set(players.map(({ roster }) => roster.playerKey)).size !== players.length)
            throw invalidYahooResponse();
        return players;
    }

    private async playerStatDefinitions(league: MemberLeague) {
        const gameKey = league.leagueKey.split('.')[0];
        const content = await this.read(`game/${gameKey}/stat_categories`);
        const game = fields(content.game);
        return [...league.statDefinitions, ...definitions(fields(game.stat_categories).stats)];
    }

    async rosterBuild(league: MemberLeague) {
        const [{ teams }, metadata] = await Promise.all([this.rosters(league), this.playerStatDefinitions(league)]);
        const rosters = [];

        // League membership supplies the team keys. Batch reads under the shared provider deadline.
        for (let start = 0; start < teams.length; start += ROSTER_READ_CONCURRENCY) {
            const batch = teams.slice(start, start + ROSTER_READ_CONCURRENCY);
            const results = await Promise.all(
                batch.map(async ({ teamKey }) => {
                    const entries = await this.rosterPlayers(teamKey);
                    let partial = false;
                    const players = entries.flatMap((entry) => {
                        const position = entry.roster.position?.toUpperCase();
                        if (position && RESERVE_SLOTS.has(position)) return [];

                        const { sample, player } = production(entry, league, metadata);
                        if (sample === 'no-games') return [];

                        // Compare the sampled roster and mark coverage when a slot or season sample is missing.
                        if (!position || sample === 'missing') {
                            partial = true;
                            return [];
                        }
                        return [player];
                    });
                    return { teamKey, players, partial };
                })
            );
            rosters.push(...results);
        }

        return analyzeYahooRosterBuild(league.categories, rosters, league.userTeamKey);
    }

    /** Read only candidates Yahoo currently places in each league availability pool. */
    private async available(league: MemberLeague, status: 'FA' | 'W', metadata: StatDefinition[]) {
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

    async swaps(league: MemberLeague) {
        const [players, metadata] = await Promise.all([
            this.rosterPlayers(league.userTeamKey),
            this.playerStatDefinitions(league)
        ]);
        const [freeAgents, waivers] = await Promise.all([
            this.available(league, 'FA', metadata),
            this.available(league, 'W', metadata)
        ]);
        if (freeAgents.firstPageError && waivers.firstPageError) throw freeAgents.firstPageError;

        const roster: YahooDropCandidate[] = [];
        const drops: YahooDropCandidate[] = [];
        const dropSlots = new Map<string, string>();

        for (const entry of players) {
            const { position, canDrop } = entry.roster;
            const slot = position?.toUpperCase();
            if (slot && RESERVE_SLOTS.has(slot)) continue;

            const { sample, player } = production(entry, league, metadata);
            if (sample === 'no-games') continue;

            roster.push(player);
            if (canDrop && slot) {
                drops.push(player);
                dropSlots.set(player.playerKey, slot);
            }
        }

        const allPickups = [...freeAgents.candidates, ...waivers.candidates];
        const duplicatedAvailability = new Set<string>();
        const availabilityKeys = new Set<string>();
        for (const pickup of allPickups) {
            if (availabilityKeys.has(pickup.playerKey)) duplicatedAvailability.add(pickup.playerKey);
            availabilityKeys.add(pickup.playerKey);
        }

        const pickups = allPickups.filter((entry) => !duplicatedAvailability.has(entry.playerKey));
        const availabilityComplete = freeAgents.complete && waivers.complete && !duplicatedAvailability.size;

        return {
            roster,
            pickups,
            drops,
            availabilityComplete,
            isEligiblePair(pickup: YahooPickupCandidate, drop: YahooDropCandidate) {
                const slot = dropSlots.get(drop.playerKey);
                return slot !== undefined && canFillSlot(slot, pickup.positions);
            }
        };
    }
}
