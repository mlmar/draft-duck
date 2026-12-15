import type {
    YahooAnalysisView,
    YahooCategory,
    YahooCategoryChange,
    YahooDropCandidate,
    YahooLabPlayerSample,
    YahooMatchup,
    YahooMatchupResult,
    YahooPickupCandidate,
    YahooProduction,
    YahooRecommendation,
    YahooRecommendations,
    YahooRosterBuild,
    YahooSeason,
    YahooSeasonRank,
    YahooTeamLabSnapshot,
    YahooTeamStats,
    YahooValues
} from './league-data.ts';
import { profileWeight } from './profile.ts';
import { mean } from './stats.ts';
import type { CatKey, DraftProfile } from './types.ts';

type ShootingKey = keyof YahooProduction['shooting'];
type ShootingVolume = NonNullable<YahooProduction['shooting'][ShootingKey]>;
type ScoringCategory = { category: YahooCategory; weight: number; target: boolean };
type RosterProduction = { teamKey: string; name: string; players: YahooProduction[]; partial: boolean };
type Percentile = { percentile: number; comparableTeams: number };
type SwapContext = {
    view: YahooAnalysisView;
    profile: DraftProfile;
    userTeamKey: string;
    season?: YahooSeason;
    matchup?: YahooMatchup;
};
type SwapCandidates = {
    roster: YahooDropCandidate[];
    pickups: YahooPickupCandidate[];
    drops: YahooDropCandidate[];
    availabilityComplete?: boolean;
    isEligiblePair?: (pickup: YahooPickupCandidate, drop: YahooDropCandidate) => boolean;
};
type SwapInput = SwapContext & SwapCandidates;
type CoverageReasons = NonNullable<YahooRecommendations['coverageReasons']>;
type PreparedSwapAdvice =
    { result: YahooRecommendations } | { recommend: (candidates: SwapCandidates) => YahooRecommendations };
type MeasuredSwap = {
    pickup: YahooPickupCandidate;
    drop: YahooDropCandidate;
    changes: Map<string, YahooCategoryChange>;
};

const RECOMMENDATION_LIMIT = 5;
const RANGE_SHARE_EPSILON = 1e-10;

/** Honor explicit punts and disabled categories even when an older profile stores a positive intensity. */
export function yahooBuildWeight(profile: DraftProfile, key: CatKey): number {
    if (!profile.enabledCats.includes(key) || profile.stances[key] === 'punt') return 0;

    return profileWeight(profile, key);
}

function valueFor(values: YahooValues, categoryId: string): number | null {
    const value = values[categoryId];
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function directionalDelta(category: YahooCategory, delta: number): number {
    return category.direction === 'lower' ? -delta : delta;
}

/** Leave an ambiguous team out of comparisons entirely, even if only one row has values. */
function uniqueTeamRows<Team extends { teamKey: string }>(teams: Team[]) {
    const byKey = new Map<string, Team | null>();
    for (const team of teams) {
        byKey.set(team.teamKey, byKey.has(team.teamKey) ? null : team);
    }
    return [...byKey.values()].filter((team) => team !== null);
}

function materialThreshold(category: YahooCategory): number {
    return category.key === 'fgPct' || category.key === 'ftPct' ? 0.0005 : 0.05;
}

/** Rank comparable team values independently in each category. */
export function rankSeasonCategories(categories: YahooCategory[], teams: YahooTeamStats[]): YahooSeasonRank[] {
    return categories.flatMap((category) => {
        const comparable = teams
            .flatMap((team) => {
                const value = valueFor(team.values, category.id);
                return value === null ? [] : [{ teamKey: team.teamKey, value }];
            })
            .sort((left, right) => directionalDelta(category, right.value - left.value));

        // Competition ranking keeps the same rank on ties and skips the occupied positions afterward.
        let rank = 0;
        let previous: number | undefined;
        return comparable.map(({ teamKey, value }, index) => {
            if (value !== previous) rank = index + 1;

            previous = value;
            return { categoryId: category.id, teamKey, rank };
        });
    });
}

/** Convert competition ranks to percentiles using the midpoint of each tied group. */
export function categoryRankPercentiles(ranks: YahooSeasonRank[]) {
    const byCategory = new Map<string, Map<number, string[]>>();
    for (const { categoryId, teamKey, rank } of ranks) {
        const groups = byCategory.get(categoryId) ?? new Map<number, string[]>();
        const tiedTeams = groups.get(rank) ?? [];
        tiedTeams.push(teamKey);
        groups.set(rank, tiedTeams);
        byCategory.set(categoryId, groups);
    }

    const result = new Map<string, Map<string, Percentile>>();
    for (const [categoryId, groups] of byCategory) {
        const comparableTeams = [...groups.values()].reduce((total, teams) => total + teams.length, 0);
        const category = new Map<string, Percentile>();
        for (const [rank, teams] of groups) {
            const midpoint = rank - 1 + (teams.length - 1) / 2;
            const percentile = comparableTeams === 1 ? 50 : (1 - midpoint / (comparableTeams - 1)) * 100;
            for (const teamKey of teams) category.set(teamKey, { percentile, comparableTeams });
        }
        result.set(categoryId, category);
    }
    return result;
}

/** Compare current roster composition using Yahoo per-game samples for every team. */
export function analyzeYahooRosterBuild(
    categories: YahooCategory[],
    rosters: RosterProduction[],
    userTeamKey: string
): YahooRosterBuild {
    const mapped = categories.filter(({ key }) => key !== null);
    const teams = rosters.map(({ teamKey, name, players, partial }) => ({
        teamKey,
        name,
        partial,
        values: Object.fromEntries(mapped.map((category) => [category.id, rosterCategoryRate(category, players)]))
    }));

    return rankRosterBuild(mapped, teams, userTeamKey);
}

export type YahooRosterOpportunity = {
    category: YahooCategory;
    ownRate: number | null;
    peerMedian: number | null;
    peerCount: number;
    totalPeers: number;
    shortfall: number | null;
    relativeShortfall: number | null;
};

/** Measure today's roster against other rosters on the same Yahoo season basis. */
export function compareYahooRosterOpportunities(
    build: YahooRosterBuild,
    categories: YahooCategory[],
    userTeamKey: string
): YahooRosterOpportunity[] {
    const teams = uniqueTeamRows(build.teams);
    const ownTeam = teams.find(({ teamKey }) => teamKey === userTeamKey);
    const peers = teams.filter(({ teamKey, partial }) => teamKey !== userTeamKey && !partial);
    const totalPeers = new Set(build.teams.map(({ teamKey }) => teamKey).filter((key) => key !== userTeamKey)).size;

    const rows = categories.flatMap((category) => {
        if (!category.key) return [];

        const ownRate = valueFor(ownTeam?.values ?? {}, category.id);
        const rates = peers
            .flatMap(({ values }) => {
                const rate = valueFor(values, category.id);
                return rate === null ? [] : [rate];
            })
            .sort((left, right) => left - right);
        const row: YahooRosterOpportunity = {
            category,
            ownRate,
            peerCount: rates.length,
            totalPeers,
            peerMedian: null,
            shortfall: null,
            relativeShortfall: null
        };

        if (!ownTeam || ownTeam.partial || ownRate === null || rates.length < 3) return [row];

        const middle = Math.floor(rates.length / 2);
        const peerMedian = rates.length % 2 ? rates[middle]! : rates[middle - 1]! / 2 + rates[middle]! / 2;
        const gap = directionalDelta(category, peerMedian - ownRate);
        if (!Number.isFinite(gap)) return [row];

        const shortfall = Math.max(0, gap);
        const spread = rates[rates.length - 1]! - rates[0]!;
        const relativeShortfall = Number.isFinite(spread) && spread > 0 ? shortfall / spread : null;
        return [
            {
                ...row,
                peerMedian,
                shortfall,
                relativeShortfall: Number.isFinite(relativeShortfall) ? relativeShortfall : null
            }
        ];
    });

    return rows.sort((left, right) => {
        if (left.relativeShortfall === null) return right.relativeShortfall === null ? 0 : 1;
        if (right.relativeShortfall === null) return -1;
        return left.relativeShortfall - right.relativeShortfall;
    });
}

/** Weight the manager’s league percentiles by the saved priorities. */
export function scoreYahooRosterFit(
    categories: YahooCategory[],
    build: YahooRosterBuild | undefined,
    profile: DraftProfile
) {
    const evidence = categories.flatMap(({ id, key, label }) => {
        if (!key) return [];
        const weight = yahooBuildWeight(profile, key);
        if (weight <= 0) return [];

        const percentile = build?.strengths[id] ?? null;
        const peers = (build?.ranks ?? []).filter(({ categoryId }) => categoryId === id).map(({ teamKey }) => teamKey);
        return [{ id, label, weight, percentile, peers }];
    });

    if (
        !build ||
        !evidence.length ||
        evidence.some(({ percentile, peers }) => percentile === null || peers.length < 2)
    ) {
        return { score: null, verdict: 'Fit unavailable', coverage: 'unavailable' as const, evidence };
    }

    const weightSum = evidence.reduce((sum, { weight }) => sum + weight, 0);
    const score = evidence.reduce((sum, { weight, percentile }) => sum + weight * (percentile ?? 0), 0) / weightSum;
    const partialTeams = new Set(build.teams.filter(({ partial }) => partial).map(({ teamKey }) => teamKey));
    const partial = evidence.some(
        ({ peers }) => peers.length !== build.teams.length || peers.some((key) => partialTeams.has(key))
    );
    let verdict = 'Moderate fit';
    if (score >= 200 / 3) verdict = 'Strong fit';
    else if (score <= 100 / 3) verdict = 'Poor fit';

    return { score, verdict, coverage: partial ? ('partial' as const) : ('complete' as const), evidence };
}

/** Replace only the manager's row, using the same peer values for every scenario. */
export function analyzeYahooRosterScenario(
    { actual, categories, roster, userTeamKey }: YahooTeamLabSnapshot,
    replacements: ReadonlyMap<string, YahooLabPlayerSample>
): YahooRosterBuild {
    if (!replacements.size) return actual;

    const mapped = categories.filter(({ key }) => key !== null);
    let partial = false;
    const players = roster.flatMap(({ playerKey, position, included, sample }) => {
        if (!included) {
            partial ||= position === null;
            return [];
        }

        const replacement = replacements.get(playerKey);
        if (replacement?.status === 'ready') return [replacement.production];
        if (replacement) {
            // An unmeasured pickup must not improve the scenario by disappearing from the calculation.
            partial = true;
            return [{ values: {}, shooting: {} }];
        }
        if (sample.status === 'ready') return [sample.production];

        partial ||= sample.status === 'missing';
        return [];
    });
    const values = Object.fromEntries(mapped.map((category) => [category.id, rosterCategoryRate(category, players)]));
    const teams = actual.teams.map((team) => (team.teamKey === userTeamKey ? { ...team, partial, values } : team));

    return rankRosterBuild(mapped, teams, userTeamKey);
}

function rankRosterBuild(
    categories: YahooCategory[],
    teams: YahooRosterBuild['teams'],
    userTeamKey: string
): YahooRosterBuild {
    const observedRanks = rankSeasonCategories(categories, teams);
    const percentiles = categoryRankPercentiles(observedRanks);
    const ranks = observedRanks.filter(({ categoryId }) => (percentiles.get(categoryId)?.size ?? 0) >= 2);

    let measured = 0;
    let complete = teams.every(({ partial }) => !partial);
    const strengths: YahooValues = {};

    for (const { id } of categories) {
        const rank = percentiles.get(id)?.get(userTeamKey);
        strengths[id] = null;
        if (!rank || rank.comparableTeams < 2) {
            complete = false;
            continue;
        }

        strengths[id] = rank.percentile;
        measured++;
        if (rank.comparableTeams !== teams.length) complete = false;
    }

    let coverage: YahooRosterBuild['coverage'] = complete ? 'complete' : 'partial';
    if (measured === 0) coverage = 'unavailable';

    return { strengths, coverage, teams, ranks };
}

function rosterCategoryRate({ id, key }: YahooCategory, players: YahooProduction[]) {
    if (key === 'fgPct' || key === 'ftPct') {
        const volume = rosterShooting(players, key);
        return volume ? volume.made / volume.attempted : null;
    }

    // Average across the roster so an open slot by itself cannot raise turnover strength.
    const values = players.map((player) => valueFor(player.values, id));
    if (!values.length || !values.every((value) => value !== null)) return null;
    return mean(values);
}

/** Compare the selected manager's credited matchup line with their one scheduled opponent. */
export function compareMatchupCategories(
    categories: YahooCategory[],
    teams: YahooTeamStats[],
    userTeamKey: string
): YahooMatchupResult[] {
    const ownTeam = teams.find((team) => team.teamKey === userTeamKey);
    const opponent = teams.find((team) => team.teamKey !== userTeamKey);

    return categories.map((category) => {
        const categoryId = category.id;
        if (teams.length !== 2 || !ownTeam || !opponent) return { categoryId, outcome: 'unavailable' };

        const ownValue = valueFor(ownTeam.values, categoryId);
        const opponentValue = valueFor(opponent.values, categoryId);
        if (ownValue === null || opponentValue === null) return { categoryId, outcome: 'unavailable' };

        const lead = directionalDelta(category, ownValue - opponentValue);
        if (lead === 0) return { categoryId, outcome: 'tied' };

        return { categoryId, outcome: lead > 0 ? 'ahead' : 'behind' };
    });
}

type MatchupGapBand = 'close-deficit' | 'large-deficit' | 'narrow-lead' | 'wide-lead';

function matchupGapBand(outcome: YahooMatchupResult['outcome'], rangeShare: number | null): MatchupGapBand | null {
    if (rangeShare === null || (outcome !== 'ahead' && outcome !== 'behind')) return null;

    // Fractional shooting rates can land a few ulps either side of a cutoff.
    if (rangeShare <= 0.25 + RANGE_SHARE_EPSILON) return outcome === 'behind' ? 'close-deficit' : 'narrow-lead';
    if (rangeShare >= 0.5 - RANGE_SHARE_EPSILON) return outcome === 'behind' ? 'large-deficit' : 'wide-lead';
    return null;
}

/** Compare credited gaps with the same week's spread, independently of build priorities. */
export function compareYahooMatchupGaps(matchup: YahooMatchup, userTeamKey: string) {
    const own = matchup.teams.find(({ teamKey }) => teamKey === userTeamKey);
    const opponent = matchup.teams.find(({ teamKey }) => teamKey !== userTeamKey);
    const outcomes = new Map(matchup.results.map(({ categoryId, outcome }) => [categoryId, outcome]));
    const weekly = matchup.weeklyRanks;
    const weeklyTeams =
        matchup.week !== null &&
        Number.isInteger(matchup.week) &&
        matchup.week > 0 &&
        weekly?.coverage !== 'unavailable'
            ? uniqueTeamRows(weekly?.teams ?? [])
            : [];

    return matchup.categories.map((category) => {
        const outcome = outcomes.get(category.id) ?? 'unavailable';
        const ownValue = valueFor(own?.values ?? {}, category.id);
        const rivalValue = valueFor(opponent?.values ?? {}, category.id);
        const rawMargin =
            matchup.coverage === 'unavailable' || outcome === 'unavailable' || ownValue === null || rivalValue === null
                ? null
                : directionalDelta(category, ownValue - rivalValue);

        const margin = Number.isFinite(rawMargin) ? rawMargin : null;
        const values = new Map<string, number>();
        for (const { teamKey, values: weeklyValues } of weeklyTeams) {
            const value = valueFor(weeklyValues, category.id);
            if (value !== null) values.set(teamKey, value);
        }

        let rangeShare: number | null = null;
        if (
            category.key &&
            margin !== null &&
            values.size >= 4 &&
            own &&
            opponent &&
            values.get(own.teamKey) === ownValue &&
            values.get(opponent.teamKey) === rivalValue
        ) {
            const spread = Math.max(...values.values()) - Math.min(...values.values());
            if (spread > 0 && Number.isFinite(spread)) rangeShare = Math.abs(margin) / spread;
        }

        return {
            category,
            outcome,
            margin,
            measuredTeams: values.size,
            rangeShare,
            band: matchupGapBand(outcome, rangeShare)
        };
    });
}

function adviceResult(
    recommendations: YahooRecommendation[],
    reasons: CoverageReasons,
    emptyReason?: YahooRecommendations['emptyReason']
): YahooRecommendations {
    return {
        recommendations,
        coverage: reasons.length ? 'partial' : 'complete',
        ...(reasons.length > 0 && { coverageReasons: reasons }),
        ...(emptyReason && { emptyReason })
    };
}

/** Resolve the build's targets before requiring any player or availability data. */
export function prepareYahooSwapAdvice({
    view,
    profile,
    userTeamKey,
    season,
    matchup
}: SwapContext): PreparedSwapAdvice {
    const context = view === 'season' ? season : matchup;
    if (!context || context.coverage === 'unavailable') {
        return { result: { recommendations: [], coverage: 'unavailable' } };
    }

    const reasons: CoverageReasons = [];
    const targetIds = targetCategories(view, userTeamKey, season, matchup);
    const categories = context.categories.flatMap((category): ScoringCategory[] => {
        const key = category.key;
        if (!key) return [];

        const weight = yahooBuildWeight(profile, key);
        return [{ category, weight, target: weight > 0 && targetIds.has(category.id) }];
    });

    // Coverage in a punted or unsupported category cannot affect this build's advice.
    if (
        context.coverage === 'partial' &&
        categories.some(
            ({ category, weight }) =>
                weight > 0 && context.teams.some((team) => valueFor(team.values, category.id) === null)
        )
    ) {
        reasons.push('credited-results');
    }

    if (categories.every(({ weight }) => weight <= 0)) {
        return { result: adviceResult([], reasons, 'no-weighted-categories') };
    }
    if (categories.every(({ target }) => !target)) {
        return { result: adviceResult([], reasons, 'no-targets') };
    }

    return { recommend: (candidates) => evaluateYahooSwaps(candidates, categories, reasons) };
}

export function recommendYahooSwaps(input: SwapInput): YahooRecommendations {
    const advice = prepareYahooSwapAdvice(input);
    if ('result' in advice) return advice.result;
    return advice.recommend(input);
}

/** Rank legal swaps by weighted movement in current weaknesses, accounting for losses across the build. */
function evaluateYahooSwaps(
    { pickups, drops, roster, availabilityComplete = true, isEligiblePair }: SwapCandidates,
    categories: ScoringCategory[],
    contextReasons: CoverageReasons
): YahooRecommendations {
    const reasons = [...contextReasons];
    if (!availabilityComplete) reasons.push('availability');

    // Normalize roster identity once, then compare only the candidates cleared by the Yahoo adapter.
    const team = new Map(roster.map((player) => [player.playerKey, player]));
    const droppable = new Map(drops.filter((drop) => team.has(drop.playerKey)).map((drop) => [drop.playerKey, drop]));
    if (!droppable.size) return adviceResult([], reasons, 'no-drops');

    const available = new Map(
        pickups.filter((pickup) => !team.has(pickup.playerKey)).map((pickup) => [pickup.playerKey, pickup])
    );
    if (!available.size) return adviceResult([], reasons, 'no-pickups');

    const shooting = { fgPct: rosterShooting(team.values(), 'fgPct'), ftPct: rosterShooting(team.values(), 'ftPct') };
    const measured: MeasuredSwap[] = [];
    for (const pickup of available.values()) {
        for (const drop of droppable.values()) {
            const rosterPlayer = team.get(drop.playerKey);
            if (!rosterPlayer || (isEligiblePair && !isEligiblePair(pickup, drop))) continue;

            const changes = new Map<string, YahooCategoryChange>();
            for (const { category } of categories) {
                const change = measureChange(category, pickup, rosterPlayer, shooting);
                if (change) changes.set(category.id, change);
            }
            measured.push({ pickup, drop: rosterPlayer, changes });
        }
    }
    if (!measured.length) return adviceResult([], reasons, 'no-compatible-pairs');

    // Compare different stat units relative to the usual movement in the same set of legal swaps.
    const scales = new Map<string, number>();
    let hasMeasuredTarget = false;
    let missingInputs = false;
    for (const { category, weight, target } of categories) {
        if (weight <= 0) continue;

        const squares = measured.flatMap(({ changes }) => {
            const change = changes.get(category.id);
            return change ? [change.delta ** 2] : [];
        });
        if (squares.length < measured.length) missingInputs = true;
        if (target && squares.length) hasMeasuredTarget = true;

        // Use a minimum scale so rounding-sized changes are not amplified in small player pools.
        scales.set(category.id, Math.max(Math.sqrt(mean(squares)), 10 * materialThreshold(category)));
    }
    if (missingInputs) reasons.push('player-stats');
    if (!hasMeasuredTarget) return { recommendations: [], coverage: 'unavailable', coverageReasons: reasons };

    const recommendations = measured
        .flatMap((swap) => {
            const evaluated = scoreSwap(swap, categories, scales);
            return evaluated ? [evaluated] : [];
        })
        .sort(
            (left, right) =>
                right.score - left.score ||
                left.recommendation.pickup.playerKey.localeCompare(right.recommendation.pickup.playerKey) ||
                left.recommendation.drop.playerKey.localeCompare(right.recommendation.drop.playerKey)
        )
        .slice(0, RECOMMENDATION_LIMIT)
        .map(({ recommendation }) => recommendation);

    if (!recommendations.length) return adviceResult([], reasons, 'no-positive-swaps');
    return adviceResult(recommendations, reasons);
}

/** The season cutoff uses all league teams, so missing opponents cannot create a false weakness. */
function targetCategories(view: YahooAnalysisView, teamKey: string, season?: YahooSeason, matchup?: YahooMatchup) {
    if (view === 'season' && season) {
        const midpoint = Math.ceil(season.teams.length / 2);
        return new Set(
            season.ranks
                .filter((row) => row.teamKey === teamKey && row.rank > midpoint)
                .map(({ categoryId }) => categoryId)
        );
    }
    return new Set(matchup?.results.filter(({ outcome }) => outcome === 'behind').map(({ categoryId }) => categoryId));
}

function validVolume(volume: ShootingVolume | undefined): volume is ShootingVolume {
    return Boolean(
        volume &&
        Number.isFinite(volume.made) &&
        Number.isFinite(volume.attempted) &&
        volume.made >= 0 &&
        volume.attempted >= volume.made
    );
}

/** Aggregate known makes and attempts over the full roster, including players ineligible to drop. */
function rosterShooting(roster: Iterable<YahooProduction>, key: ShootingKey): ShootingVolume | null {
    let made = 0;
    let attempted = 0;
    for (const player of roster) {
        const volume = player.shooting[key];
        if (!validVolume(volume)) return null;

        made += volume.made;
        attempted += volume.attempted;
    }
    return attempted > 0 && Number.isFinite(attempted) ? { made, attempted } : null;
}

/** Count changes compare player rates. Shooting changes replace the player's volume in the roster ratio. */
function measureChange(
    category: YahooCategory,
    pickup: YahooPickupCandidate,
    drop: YahooDropCandidate,
    shooting: Record<ShootingKey, ShootingVolume | null>
): YahooCategoryChange | null {
    const categoryId = category.id;
    let before = valueFor(drop.values, categoryId);
    let after = valueFor(pickup.values, categoryId);
    const key = category.key;

    if (key === 'fgPct' || key === 'ftPct') {
        const baseline = shooting[key];
        const incoming = pickup.shooting[key];
        const outgoing = drop.shooting[key];
        if (!baseline || !validVolume(incoming) || !validVolume(outgoing)) return null;

        const attempted = baseline.attempted - outgoing.attempted + incoming.attempted;
        if (attempted <= 0) return null;

        before = baseline.made / baseline.attempted;
        after = (baseline.made - outgoing.made + incoming.made) / attempted;
    }

    if (before === null || after === null) return null;

    const delta = after - before;
    return Number.isFinite(delta) ? { categoryId, label: category.label, before, after, delta } : null;
}

/** Only target improvements earn credit. Material losses still appear when a weight is zero. */
function scoreSwap(swap: MeasuredSwap, categories: ScoringCategory[], scales: Map<string, number>) {
    let score = 0;
    const improvements: YahooCategoryChange[] = [];
    const tradeoffs: YahooCategoryChange[] = [];
    for (const { category, target, weight } of categories) {
        const change = swap.changes.get(category.id);
        if (!change) continue;

        const delta = directionalDelta(category, change.delta);
        const material = Math.abs(delta) >= materialThreshold(category);
        const scale = scales.get(category.id);
        if (scale && weight > 0 && (target || delta < 0)) score += (delta / scale) * weight;

        if (material && target && delta > 0) improvements.push(change);
        if (material && delta < 0) tradeoffs.push(change);
    }
    // Treat insignificant floating-point residue on a balanced swap as a zero score.
    if (score <= Number.EPSILON || !improvements.length) return null;

    const recommendation: YahooRecommendation = { pickup: swap.pickup, drop: swap.drop, improvements, tradeoffs };
    return { score, recommendation };
}
