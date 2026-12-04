import {
    analyzeYahooRosterBuild,
    isYahooReserveSlot,
    rankSeasonCategories,
    type CatKey,
    type YahooCategory,
    type YahooCoverage,
    type YahooDropCandidate,
    type YahooLabPlayerSample,
    type YahooLabSearchPlayer,
    type YahooLeague,
    type YahooLeagueOption,
    type YahooMatchup,
    type YahooPickupCandidate,
    type YahooProduction,
    type YahooRoster,
    type YahooRosterPlayer,
    type YahooSeason,
    type YahooSeasonStatSource,
    type YahooTeamLabSnapshot,
    type YahooTeamStats
} from '@draft-duck/core';
import { setTimeout as delay } from 'node:timers/promises';

const API_ROOT = 'https://fantasysports.yahooapis.com/fantasy/v2/';
const NBA_GAMES = 'users;use_login=1/games;game_codes=nba';
const PAGE_SIZE = 25;
const MAX_PLAYER_PAGES = 36;
const PLAYER_STAT_BATCH_SIZE = 10;
const PLAYER_STAT_CONCURRENCY = 2;
const REQUEST_TIMEOUT_MS = 25_000;
const READ_TIMEOUT_MS = 8_000;
const RETRY_DELAYS_MS = [250, 500];
const LEAGUE_KEY = /^\d+\.l\.\d+$/;
const TEAM_KEY = /^\d+\.l\.\d+\.t\.\d+$/;
const PLAYER_KEY = /^\d+\.p\.\d+$/;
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
type PlayerStats = { reported: Fields; stats: Map<string, string | number> };
type Player = PlayerStats & { roster: YahooRosterPlayer };
type PlayerProduction = { player: YahooDropCandidate; sample: 'ready' | 'no-games' | 'missing' };

export const yahooLeagueKeyPattern = LEAGUE_KEY;
export const yahooPlayerKeyPattern = PLAYER_KEY;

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

function unavailableYahoo() {
    return new YahooLeagueError(503, 'YAHOO_UNAVAILABLE', 'Yahoo is temporarily unavailable. Try again shortly.');
}

function retryAfterMs(header: string | null) {
    if (header === null) return 0;
    if (/^\d+$/.test(header)) return Number(header) * 1_000;

    const date = Date.parse(header);
    return Number.isFinite(date) ? Math.max(0, date - Date.now()) : 0;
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

function requiredCollection(value: unknown, key: string, { allowMalformedEntries = false } = {}): Fields[] {
    const raw = object(value);
    const entries = collection(value, key);
    const unrecognized = !entries.length && !Array.isArray(value) && numeric(raw?.count) !== 0;
    const malformed = !allowMalformedEntries && entries.some((entry) => !Object.keys(entry).length);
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

/** Preserve Yahoo's scoring direction and map familiar categories to Draft Duck keys. */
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

function playerStats(data: unknown): PlayerStats {
    return { reported: fieldsWithIndexedEntry(data), stats: statValues(data) };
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

/** Keep the selected roster slot separate from positions the player can fill. */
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
        !isYahooReserveSlot(position);

    return {
        roster: {
            playerKey: requiredKey(data.player_key, PLAYER_KEY),
            name: requiredName(metadata.full ?? data.name),
            position,
            eligiblePositions,
            canDrop
        },
        ...playerStats(data.player_stats)
    };
}

function production(entry: Player, league: MemberLeague, metadata: StatDefinition[]): PlayerProduction {
    const sample = normalizePlayerProduction(entry, league, metadata);
    return {
        player: {
            playerKey: entry.roster.playerKey,
            name: entry.roster.name,
            positions: entry.roster.eligiblePositions,
            ...(sample.status === 'ready' ? sample.production : { values: {}, shooting: {} })
        },
        sample: sample.status
    };
}

/** Only season totals need a games-played divisor. An unlabeled batch cannot establish the stat period. */
function normalizePlayerProduction(
    { reported, stats }: PlayerStats,
    league: MemberLeague,
    metadata: StatDefinition[],
    batchSource?: YahooSeasonStatSource
): YahooLabPlayerSample {
    const missing = { status: 'missing' } as const;
    const season = string(reported.season);
    const split = string(reported.coverage_type);
    const expectedSplit = split === (batchSource ?? 'season');
    const expectedSeason = league.season !== null && season === league.season;
    const wrongPeriod = batchSource
        ? !expectedSplit || !expectedSeason
        : (split !== null && !expectedSplit) || (season !== null && league.season !== null && !expectedSeason);
    if (wrongPeriod) return missing;

    const reportedGames = findStat(stats, metadata, ['GP', 'GAMESPLAYED']);
    const games = numeric(reportedGames);
    if (games === 0) return { status: 'no-games' };

    const averages = batchSource === 'average_season';
    const validGames = games !== null && Number.isInteger(games) && games > 0;
    if (!validGames && (!averages || reportedGames !== undefined)) return missing;

    const divisor = averages ? 1 : (games ?? 1);
    const values = creditedValues(league.categories, stats);
    const shooting = shootingTotals(stats, metadata, divisor);
    const hasProduction =
        Object.values(values).some((value) => value !== null && value > 0) ||
        Object.values(shooting).some(({ attempted }) => attempted > 0);
    // Without GP, an empty or all-zero average can be Yahoo's placeholder for a player who never appeared.
    if (!validGames && !hasProduction) return missing;

    for (const category of league.categories) {
        const value = values[category.id];
        if (
            value !== undefined &&
            value !== null &&
            category.key !== 'fgPct' &&
            category.key !== 'ftPct' &&
            !category.label.includes('%')
        ) {
            values[category.id] = value / divisor;
        }
    }

    return { status: 'ready', production: { values, shooting } };
}

function matchesStatPeriod(reported: Fields, league: MemberLeague, coverage: 'season' | 'week', week?: number | null) {
    const sourceCoverage = string(reported.coverage_type);
    const sourceSeason = string(reported.season);
    const sourceWeek = numeric(reported.week);
    const wrongCoverage = sourceCoverage !== null && sourceCoverage !== coverage;
    const wrongSeason = sourceSeason !== null && league.season !== null && sourceSeason !== league.season;
    const wrongWeek =
        coverage === 'week' && week !== undefined && week !== null && sourceWeek !== null && sourceWeek !== week;

    return !wrongCoverage && !wrongSeason && !wrongWeek;
}

function teamStats(
    team: Fields,
    league: MemberLeague,
    coverage: 'season' | 'week',
    week?: number | null
): YahooTeamStats {
    const reported = fieldsWithIndexedEntry(team.team_stats);
    // A response for another scoring window cannot establish a credited result for this view.
    const stats = matchesStatPeriod(reported, league, coverage, week)
        ? statValues(reported)
        : new Map<string, string | number>();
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

function inScoreboardWeek(matchup: Fields, week: number | null) {
    if (week === null) return true;

    const reportedWeek = numeric(matchup.week);
    if (reportedWeek !== null) return reportedWeek === week;

    // An undated pairing inherits the scoreboard week unless its stat rows identify a different week.
    const teamWeeks = collection(matchup.teams, 'team')
        .map((team) => numeric(fieldsWithIndexedEntry(team.team_stats).week))
        .filter((teamWeek) => teamWeek !== null);
    return teamWeeks.length === 0 || teamWeeks.includes(week);
}

/** A scoreboard can omit teams on a bye, or contain results for different scoring weeks. */
function scoreboardRanks(league: MemberLeague, matchups: Fields[], week: number | null): YahooSeason {
    const { categories, expectedTeams, leagueKey } = league;
    if (week === null || !Number.isInteger(week) || week < 1) {
        return { categories, teams: [], ranks: [], coverage: 'unavailable' };
    }

    const teamsByKey = new Map<string, YahooTeamStats | null>();
    let partial = false;
    for (const matchup of matchups) {
        if (!inScoreboardWeek(matchup, week)) {
            partial = true;
            continue;
        }

        const pairing = collection(matchup.teams, 'team');
        if (!pairing.length) partial = true;

        for (const team of pairing) {
            const key = string(team.team_key);
            const reported = fieldsWithIndexedEntry(team.team_stats);
            if (
                !key ||
                !TEAM_KEY.test(key) ||
                !key.startsWith(`${leagueKey}.t.`) ||
                !string(team.name) ||
                !matchesStatPeriod(reported, league, 'week', week)
            ) {
                partial = true;
                continue;
            }

            const stats = teamStats(team, league, 'week', week);
            if (getYahooCoverage(categories, [stats]) === 'unavailable') {
                partial = true;
                continue;
            }

            if (teamsByKey.has(key)) {
                // Conflicting credited rows make this team's totals ambiguous for the league-wide ranking.
                teamsByKey.set(key, null);
                partial = true;
                continue;
            }

            teamsByKey.set(key, stats);
        }
    }

    const teams = [...teamsByKey.values()].filter((team) => team !== null);
    const coverage = getYahooCoverage(categories, teams);
    const missingTeams = expectedTeams !== null && teams.length !== expectedTeams;
    return {
        categories,
        teams,
        ranks: rankSeasonCategories(categories, teams),
        coverage: coverage === 'complete' && (partial || missingTeams) ? 'partial' : coverage
    };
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
        .filter((position) => !isYahooReserveSlot(position));
    if (slot === 'BN' || slot === 'UTIL') return eligible.length > 0;
    if (slot === 'G') return eligible.some((position) => position === 'PG' || position === 'SG' || position === 'G');
    if (slot === 'F') return eligible.some((position) => position === 'SF' || position === 'PF' || position === 'F');
    return eligible.includes(slot);
}

/** Normalize Yahoo league reads within the lifetime of one incoming API request. */
export class YahooLeagueClient {
    // All constituent reads share a deadline, so paging cannot hold a route open indefinitely.
    private readonly deadline = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
    private readonly expiresAt = performance.now() + REQUEST_TIMEOUT_MS;
    private throttledUntil = 0;

    constructor(
        private readonly accessToken: string,
        private readonly fetcher: typeof fetch = fetch
    ) {}

    private async waitToRead(backoff: number | null) {
        if (backoff === null) throw unavailableYahoo();

        const retryAt = performance.now() + backoff;
        // A concurrent read can extend Yahoo's cooldown while this read is waiting.
        while (true) {
            const now = performance.now();
            const readAt = Math.max(retryAt, this.throttledUntil);
            if (this.deadline.aborted || Math.max(now, readAt) >= this.expiresAt) throw unavailableYahoo();
            if (readAt <= now) return;

            try {
                await delay(readAt - now, undefined, { signal: this.deadline });
            } catch {
                throw unavailableYahoo();
            }
        }
    }

    /** Retry transient reads within the shared deadline and surface revoked access immediately. */
    private async read(resource: string) {
        const url = new URL(resource, API_ROOT);
        url.searchParams.set('format', 'json');

        await this.waitToRead(0);
        for (const backoff of [...RETRY_DELAYS_MS, null]) {
            const signal = AbortSignal.any([this.deadline, AbortSignal.timeout(READ_TIMEOUT_MS)]);
            let response: Response;
            try {
                response = await this.fetcher(url, {
                    headers: { Authorization: `Bearer ${this.accessToken}`, Accept: 'application/json' },
                    redirect: 'error',
                    signal
                });
            } catch (error) {
                if (!signal.aborted && !(error instanceof TypeError)) throw invalidYahooResponse();
                await this.waitToRead(backoff);
                continue;
            }

            if (response.status === 401) {
                throw new YahooLeagueError(401, 'YAHOO_RECONNECT', 'Reconnect your Yahoo account to continue.');
            }

            if (response.status === 429 || response.status >= 500) {
                const wait = retryAfterMs(response.headers.get('Retry-After'));
                this.throttledUntil = Math.max(this.throttledUntil, performance.now() + wait);
                await response.body?.cancel().catch(() => undefined);
                await this.waitToRead(backoff);
                continue;
            }

            if (!response.ok) throw invalidYahooResponse();

            let body: unknown;
            try {
                body = await response.json();
            } catch {
                if (!signal.aborted) throw invalidYahooResponse();
                await this.waitToRead(backoff);
                continue;
            }

            const content = object(object(body)?.fantasy_content);
            if (!content) throw invalidYahooResponse();

            return content;
        }

        throw unavailableYahoo();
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

        return { categories: league.categories, teams, coverage: getYahooCoverage(league.categories, teams) };
    }

    /** Read the manager's pairing and optionally rank the other teams from the same scoreboard. */
    async matchup(league: MemberLeague, { includeWeeklyRanks = false } = {}): Promise<Omit<YahooMatchup, 'results'>> {
        const content = await this.read(`league/${league.leagueKey}/scoreboard`);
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
            endsOn: string(matchup?.week_end),
            ...(includeWeeklyRanks && { weeklyRanks: scoreboardRanks(league, matchups, week) })
        };
    }

    private async rosterPlayers(teamKey: string) {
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

    private async playerStatDefinitions(league: MemberLeague) {
        const gameKey = league.leagueKey.split('.')[0];
        const content = await this.read(`game/${gameKey}/stat_categories`);
        const game = fields(content.game);
        return [...league.statDefinitions, ...definitions(fields(game.stat_categories).stats)];
    }

    private async readPlayerStatsBatch(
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

    private async seasonPlayerStats(league: MemberLeague, playerKeys: string[], metadata: StatDefinition[]) {
        const batches: string[][] = [];
        for (let start = 0; start < playerKeys.length; start += PLAYER_STAT_BATCH_SIZE) {
            batches.push(playerKeys.slice(start, start + PLAYER_STAT_BATCH_SIZE));
        }

        // Bulk scoring can still use other batches after an upstream failure.
        const readBatch = async (batch: string[], source: YahooSeasonStatSource) => {
            try {
                return await this.readPlayerStatsBatch(league, batch, metadata, source);
            } catch (error) {
                if (error instanceof YahooLeagueError && error.statusCode === 503) return null;
                if (error instanceof YahooLeagueError && error.statusCode === 502)
                    return new Map<string, YahooLabPlayerSample>();
                throw error;
            }
        };

        const [first, ...remaining] = batches;
        let source: YahooSeasonStatSource = 'average_season';
        if (!first) return { source, samples: new Map<string, YahooLabPlayerSample>() };

        // Select one source for the whole comparison so every roster is measured on the same basis.
        let samples = await readBatch(first, source);
        if (samples) {
            const shootingKeys = league.categories
                .map(({ key }) => key)
                .filter((key) => key === 'fgPct' || key === 'ftPct');
            const shootingCoverage = (rows: Map<string, YahooLabPlayerSample>) => {
                const values = [...rows.values()];
                return shootingKeys.filter((key) =>
                    values.some((sample) => sample.status === 'ready' && sample.production.shooting[key] !== undefined)
                ).length;
            };

            const measured = shootingCoverage(samples);
            if (samples.size === 0 || measured < shootingKeys.length) {
                const totals = await readBatch(first, 'season');
                const preservesSamples = totals && [...samples.keys()].every((key) => totals.has(key));
                if (totals?.size && preservesSamples && (samples.size === 0 || shootingCoverage(totals) > measured)) {
                    source = 'season';
                    samples = totals;
                }
            }
        }

        const combined = new Map(samples);
        for (let start = 0; start < remaining.length; start += PLAYER_STAT_CONCURRENCY) {
            const group = remaining.slice(start, start + PLAYER_STAT_CONCURRENCY);
            const results = await Promise.all(group.map((batch) => readBatch(batch, source)));
            for (const result of results) {
                for (const [key, sample] of result ?? []) combined.set(key, sample);
            }
        }

        return { source, samples: combined };
    }

    /** Join eligible roster slots to one sample per player, shared across teams if needed. */
    private async currentRosterBuild(league: MemberLeague) {
        const [{ teams }, metadata] = await Promise.all([this.rosters(league), this.playerStatDefinitions(league)]);
        const active = new Set<string>();
        for (const { players } of teams) {
            for (const { playerKey, position } of players) {
                if (position && !isYahooReserveSlot(position)) active.add(playerKey);
            }
        }

        const { samples, source } = await this.seasonPlayerStats(league, [...active], metadata);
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

    async rosterBuild(league: MemberLeague) {
        return (await this.currentRosterBuild(league)).actual;
    }

    /** Include the manager's samples so the client can compare scenarios against a fixed league snapshot. */
    async teamLab(league: MemberLeague): Promise<YahooTeamLabSnapshot> {
        const { categories, season, userTeamKey } = league;
        if (season === null) {
            throw new YahooLeagueError(422, 'YAHOO_SEASON_UNKNOWN', 'Yahoo did not return the league season.');
        }

        const { teams, samples, source, actual } = await this.currentRosterBuild(league);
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

    /** Supply measured roster and availability inputs, with slot rules for each possible drop. */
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
            if (slot && isYahooReserveSlot(slot)) continue;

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
