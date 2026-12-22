import type { CatKey } from '../types.ts';

export type YahooCoverage = 'complete' | 'partial' | 'unavailable';
export type YahooAnalysisView = 'season' | 'matchup';

export type YahooLeagueOption = {
    leagueKey: string;
    name: string;
    season?: string | null;
    isCurrentSeason?: boolean;
};

export type YahooCategory = {
    id: string;
    label: string;
    key: CatKey | null;
    direction: 'higher' | 'lower';
};

export type YahooRosterPlayer = {
    playerKey: string;
    name: string;
    position: string | null;
    eligiblePositions: string[];
    canDrop: boolean;
};

const reserveSlots = new Set(['IL', 'IL+', 'IR', 'IR+', 'NA']);

export function isYahooReserveSlot(position: string) {
    return reserveSlots.has(position.toUpperCase());
}

export type YahooRoster = {
    teamKey: string;
    name: string;
    players: YahooRosterPlayer[];
};

/** Category keys are Yahoo stat IDs. Strengths are 0–100 league percentiles. */
export type YahooRosterBuild = {
    strengths: YahooValues;
    coverage: YahooCoverage;
    teams: (Pick<YahooTeamStats, 'teamKey' | 'name' | 'values'> & { partial: boolean })[];
    ranks: YahooSeasonRank[];
};

export type YahooSeasonStatSource = 'season' | 'average_season';

export type YahooLabPlayerSample =
    { status: 'ready'; production: YahooProduction } | { status: 'no-games' | 'missing' };

export type YahooLabSearchPlayer = Pick<YahooRosterPlayer, 'playerKey' | 'name' | 'eligiblePositions'> & {
    ownership: 'rostered' | 'free-agent' | 'waiver' | null;
};

export type YahooTeamLabSnapshot = {
    userTeamKey: string;
    categories: YahooCategory[];
    season: string;
    source: YahooSeasonStatSource;
    roster: (YahooRosterPlayer & { included: boolean; sample: YahooLabPlayerSample })[];
    actual: YahooRosterBuild;
};

export type YahooLeague = YahooLeagueOption & {
    season: string | null;
    userTeamKey: string;
    categories: YahooCategory[];
    rosterPositions: { position: string; count: number }[];
    teams: YahooRoster[];
    weeks?: number[];
    addDropEnabled?: boolean;
};

/** Keys are Yahoo scoring stat IDs. Percentages are fractions and missing/rejected values are null. */
export type YahooValues = Record<string, number | null>;

export type YahooTeamStats = {
    teamKey: string;
    name: string;
    values: YahooValues;
    shooting?: YahooProduction['shooting'];
};

export type YahooSeasonRank = { categoryId: string; teamKey: string; rank: number };

export type YahooSeason = {
    categories: YahooCategory[];
    teams: YahooTeamStats[];
    ranks: YahooSeasonRank[];
    coverage: YahooCoverage;
};

export type YahooMatchupResult = {
    categoryId: string;
    outcome: 'ahead' | 'behind' | 'tied' | 'unavailable';
};

export type YahooMatchup = {
    categories: YahooCategory[];
    week: number | null;
    startsOn: string | null;
    endsOn: string | null;
    teams: YahooTeamStats[];
    results: YahooMatchupResult[];
    coverage: YahooCoverage;
    hasBye?: boolean;
    winner?: string;
    tied?: boolean;
    weeklyRanks?: YahooSeason;
};

/** Rate stats use existing categories by stat ID. Shooting volume supports ratio estimates. */
export type YahooProduction = {
    values: YahooValues;
    shooting: Partial<Record<'fgPct' | 'ftPct', { made: number; attempted: number }>>;
};

export type YahooDropCandidate = YahooProduction & {
    playerKey: string;
    name: string;
    positions: string[];
};

export type YahooPickupCandidate = YahooDropCandidate & {
    availability: 'free-agent' | 'waiver';
    waiverDate: string | null;
};

export type YahooCategoryChange = {
    categoryId: string;
    label: string;
    delta: number;
    before: number;
    after: number;
};

export type YahooRecommendation = {
    pickup: YahooPickupCandidate;
    drop: YahooDropCandidate;
    improvements: YahooCategoryChange[];
    tradeoffs: YahooCategoryChange[];
};

export type YahooRecommendations = {
    recommendations: YahooRecommendation[];
    coverage: YahooCoverage;
    coverageReasons?: ('credited-results' | 'availability' | 'player-stats')[];
    emptyReason?:
        | 'no-weighted-categories'
        | 'no-targets'
        | 'no-drops'
        | 'no-pickups'
        | 'no-compatible-pairs'
        | 'no-positive-swaps';
};
