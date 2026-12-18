import type {
    YahooAnalysisView,
    YahooCategory,
    YahooCategoryChange,
    YahooDropCandidate,
    YahooMatchup,
    YahooPickupCandidate,
    YahooRecommendation,
    YahooRecommendations,
    YahooSeason
} from './types.ts';
import { mean } from '../stats/stats.ts';
import type { DraftProfile } from '../types.ts';
import { yahooBuildWeight, valueFor, directionalDelta } from './categories.ts';
import { type ShootingKey, type ShootingVolume, validVolume, rosterShooting } from './shooting.ts';

type ScoringCategory = { category: YahooCategory; weight: number; target: boolean };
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
function materialThreshold(category: YahooCategory): number {
    return category.key === 'fgPct' || category.key === 'ftPct' ? 0.0005 : 0.05;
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
