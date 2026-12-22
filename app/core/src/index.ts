// Public surface for the core package. Apps import from here, not the files below.
export type { ArchetypeId, CatKey, CatStance, DataMode, DraftProfile, PlayerSeason, RankedPlayer } from './types.ts';
export { ARCHETYPE_IDS, CAT_KEYS, CAT_LABELS, DATA_MODES } from './types.ts';
export {
    analyzeYahooRosterBuild,
    compareYahooRosterOpportunities,
    type YahooRosterOpportunity
} from './league/roster.ts';
export { analyzeYahooRosterScenario, measureRosterImpact } from './league/scenarios.ts';
export { categoryRankPercentiles, rankSeasonCategories, yahooBuildWeight } from './league/categories.ts';
export { compareMatchupCategories, compareYahooMatchupGaps } from './league/matchup.ts';
export { prepareYahooSwapAdvice, recommendYahooSwaps } from './league/advice.ts';
export { scoreYahooRosterFit, rosterStrength, comparableRosterFits } from './league/fit.ts';
export { isYahooReserveSlot } from './league/types.ts';
export type {
    YahooAnalysisView,
    YahooCategory,
    YahooCategoryChange,
    YahooCoverage,
    YahooDropCandidate,
    YahooLabPlayerSample,
    YahooLabSearchPlayer,
    YahooLeague,
    YahooLeagueOption,
    YahooMatchup,
    YahooMatchupResult,
    YahooPickupCandidate,
    YahooProduction,
    YahooRecommendation,
    YahooRecommendations,
    YahooRoster,
    YahooRosterBuild,
    YahooRosterPlayer,
    YahooSeason,
    YahooSeasonRank,
    YahooSeasonStatSource,
    YahooTeamLabSnapshot,
    YahooTeamStats,
    YahooValues
} from './league/types.ts';
export {
    ARCHETYPE_LABELS,
    NAMED_BUILD_IDS,
    NAMED_BUILDS,
    archetypeLabel,
    isNamedBuildId,
    isNamedBuildVisible,
    namedBuildHelper,
    profileHeadline,
    restoreSummary,
    stanceSummary,
    stancesForArchetype
} from './profile/named-builds.ts';
export type { NamedBuild, NamedBuildId } from './profile/named-builds.ts';
export { ordinal, overallPick, overallPicksForDraft } from './draft/draft-slot.ts';
export type { OverallPickInput } from './draft/draft-slot.ts';
export { fitMarks, needCatFit, needCats, puntCats, whyCopy } from './ranking/need-fit.ts';
export type { FitMark } from './ranking/need-fit.ts';
export type { PlayerStatsProvider } from './ranking/provider.ts';
export {
    draftProfileSchema,
    rankRequestSchema,
    profileWeight,
    LEAGUE_SIZE_MIN,
    LEAGUE_SIZE_MAX
} from './profile/schema.ts';
export type { RankRequest } from './profile/schema.ts';
export {
    TUNER_COMPLEMENT,
    TUNER_MAX,
    TUNER_NEED,
    TUNER_NEUTRAL,
    TUNER_PUNT,
    applyCatStance,
    applyCatTuner,
    clampTuner,
    complementCats,
    complementsOfPunt,
    formatTuner,
    hasCustomCat,
    presetTuner,
    resolveTuner,
    sameTuner,
    stancesMatchNamed,
    tunersForArchetype,
    tunersForStances
} from './profile/tuners.ts';
export {
    PLAYER_WALK_IDS,
    STATIC_WALK_IDS,
    WALK_LERP_ALPHA,
    WALK_QUESTIONS,
    isWalkQuestionEligible,
    lerpTuners,
    nearestNamedBuild,
    buildFromWalkAnswers,
    pickWalkQuestions,
    previewFromAnswers,
    tunerVector,
    walkQuestion
} from './profile/walk-questions.ts';
export type { WalkChoice, WalkChoiceId, WalkQuestion } from './profile/walk-questions.ts';
export { DEFAULT_OPERATOR_WEIGHTS } from './ranking/operator-weights.ts';
export { DEFAULT_AVAILABILITY_FLOOR } from './ranking/ranker-config.ts';
export { mean, std, zScore } from './stats/stats.ts';
export { rank } from './ranking/ranker.ts';
export type { RankOptions } from './ranking/ranker.ts';
export { rankWithDataModeSignals } from './ranking/rank-modes.ts';
export type { PlayerUniverses } from './ranking/rank-modes.ts';
export { identitySuggestionHook } from './ranking/suggestion-hook.ts';
export type { SuggestionHook } from './ranking/suggestion-hook.ts';
export { partitionByRound } from './draft/partition.ts';
export type { RoundSection } from './draft/partition.ts';
export {
    CAT_HIGHLIGHT_MODES,
    CAT_HIGHLIGHT_STRATEGIES,
    DEFAULT_CAT_HIGHLIGHT_MODE,
    HEAT_CLAMP,
    HEAT_DEAD_ZONE,
    catHighlightStrategy,
    formatSignedScore,
    heatFromScore,
    leagueZHighlight,
    teamNeedHighlight
} from './ranking/cat-highlight.ts';
export type {
    CatHighlightInput,
    CatHighlightMode,
    CatHighlightResult,
    CatHighlightStrategy,
    HeatRamp
} from './ranking/cat-highlight.ts';

export {
    type RosterAction,
    yahooPlayerImpact,
    yahooPlayerPriorityIds,
    prioritizeRoster,
    categoryBuildPriority,
    rankRosterPresets,
    summarizeRosterFit
} from './league/strategy.ts';
export {
    rankResponseSchema,
    sessionRequest,
    sessionResponse,
    opaqueToken,
    leagueKeyPattern,
    playerKeyPattern,
    leagueParams,
    recommendationsBody,
    playerSearchBody,
    playerStatsBody,
    seriesResponse,
    yahooResponses,
    yahooFailure
} from './contracts/http.ts';
export { seasonThrough, seasonSeries } from './league/history.ts';
