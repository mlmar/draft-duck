// Public surface for the core package. Apps import from here, not the files below.
export type { ArchetypeId, CatKey, CatStance, DataMode, DraftProfile, PlayerSeason, RankedPlayer } from './types.ts';
export { ARCHETYPE_IDS, CAT_KEYS, CAT_LABELS, DATA_MODES } from './types.ts';
export {
    analyzeYahooRosterBuild,
    analyzeYahooRosterScenario,
    categoryRankPercentiles,
    compareMatchupCategories,
    prepareYahooSwapAdvice,
    rankSeasonCategories,
    recommendYahooSwaps,
    yahooBuildWeight
} from './league-analysis.ts';
export { isYahooReserveSlot } from './league-data.ts';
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
} from './league-data.ts';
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
} from './named-builds.ts';
export type { NamedBuild, NamedBuildId } from './named-builds.ts';
export { ordinal, overallPick, overallPicksForDraft } from './draft-slot.ts';
export type { OverallPickInput } from './draft-slot.ts';
export { fitMarks, needCatFit, needCats, puntCats, whyCopy } from './need-fit.ts';
export type { FitMark } from './need-fit.ts';
export type { PlayerStatsProvider } from './provider.ts';
export { CsvProvider, DEFAULT_MIN_GAMES } from './csv-provider.ts';
export type { CsvProviderOptions } from './csv-provider.ts';
export { draftProfileSchema, rankRequestSchema, profileWeight, LEAGUE_SIZE_MIN, LEAGUE_SIZE_MAX } from './profile.ts';
export type { RankRequest } from './profile.ts';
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
} from './tuners.ts';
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
} from './walk-questions.ts';
export type { WalkChoice, WalkChoiceId, WalkQuestion } from './walk-questions.ts';
export { DEFAULT_OPERATOR_WEIGHTS } from './operator-weights.ts';
export { DEFAULT_AVAILABILITY_FLOOR } from './ranker-config.ts';
export { mean, std, zScore } from './stats.ts';
export { rank } from './ranker.ts';
export type { RankOptions } from './ranker.ts';
export { rankWithDataModeSignals } from './rank-modes.ts';
export type { PlayerUniverses } from './rank-modes.ts';
export { identitySuggestionHook } from './suggestion-hook.ts';
export type { SuggestionHook } from './suggestion-hook.ts';
export { partitionByRound } from './partition.ts';
export type { RoundSection } from './partition.ts';
export {
    TEAM_ROSTER_STORAGE_KEY,
    TEAM_ROSTER_VERSION,
    aggregateTeamStrength,
    appendTeamLabRow,
    applyTeamLabPreview,
    createTeamLabState,
    createTeamRosterRecord,
    displayedTeamLabPlayerIds,
    isTeamLabRowSwapped,
    parseTeamRosterRecord,
    rankTeamLabUniverse,
    resetTeamLabPreview,
    serializeTeamRosterRecord,
    setTeamLabCandidate,
    setTeamLabRosterPlayer,
    swapTeamLabRow,
    toggleTeamLabBulkSwap
} from './team-lab.ts';
export type {
    TeamLabRow,
    TeamLabState,
    TeamRawTotals,
    TeamRosterParseResult,
    TeamRosterRecord,
    TeamStrengthResult
} from './team-lab.ts';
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
} from './cat-highlight.ts';
export type {
    CatHighlightInput,
    CatHighlightMode,
    CatHighlightResult,
    CatHighlightStrategy,
    HeatRamp
} from './cat-highlight.ts';
