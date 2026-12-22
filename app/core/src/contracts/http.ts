import { z } from 'zod';
import { CAT_KEYS, DATA_MODES, type RankedPlayer } from '../types.ts';
import { draftProfileSchema } from '../profile/schema.ts';
import type {
    YahooLabPlayerSample,
    YahooLabSearchPlayer,
    YahooLeague,
    YahooLeagueOption,
    YahooSeason,
    YahooMatchup,
    YahooTeamLabSnapshot,
    YahooRecommendations
} from '../league/types.ts';

const categoryStats = z.object({
    pts: z.number(),
    trb: z.number(),
    ast: z.number(),
    stl: z.number(),
    blk: z.number(),
    fg3: z.number(),
    fgPct: z.number().nullable(),
    ftPct: z.number().nullable(),
    tov: z.number()
});
const scores = z.partialRecord(z.enum(CAT_KEYS), z.number());
const rankedPlayer = categoryStats.extend({
    playerId: z.string(),
    name: z.string(),
    team: z.string(),
    pos: z.string(),
    age: z.number(),
    games: z.number(),
    mp: z.number(),
    fg3a: z.number(),
    fg: z.number(),
    fga: z.number(),
    ft: z.number(),
    fta: z.number(),
    rank: z.number(),
    fitRank: z.number(),
    consensusRank: z.number(),
    composite: z.number(),
    z: scores,
    contributions: scores.optional(),
    rawStatsByMode: z.partialRecord(z.enum(DATA_MODES), categoryStats).optional(),
    upsideSignal: z.enum(['sleeper', 'dud']).optional(),
    notes: z.string().optional()
}) satisfies z.ZodType<RankedPlayer>;
export const rankResponseSchema = z.object({ players: z.array(rankedPlayer) });

export const opaqueToken = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const sessionRequest = z.object({ ticket: opaqueToken, claim: opaqueToken });
export const sessionResponse = z.object({
    bearer: opaqueToken,
    expiresAt: z.string().refine((value) => Number.isFinite(Date.parse(value)))
});
export const yahooFailure = z.object({ code: z.string() });
export const leagueKeyPattern = /^\d+\.l\.\d+$/;
export const playerKeyPattern = /^\d+\.p\.\d+$/;
export const leagueParams = z.object({ leagueKey: z.string().max(32).regex(leagueKeyPattern) });
export const recommendationsBody = z.object({ view: z.enum(['season', 'matchup']), profile: draftProfileSchema });
export const playerSearchBody = z.object({ name: z.string().trim().min(2).max(80) });
const source = z.enum(['season', 'average_season']);
export const playerStatsBody = z.object({
    playerKey: z.string().max(32).regex(playerKeyPattern),
    season: z.string().regex(/^\d{4}$/),
    source
});

const leagueOption = z.object({
    leagueKey: z.string(),
    name: z.string(),
    season: z.string().nullable().optional(),
    isCurrentSeason: z.boolean().optional()
});
const player = z.object({ playerKey: z.string(), name: z.string(), eligiblePositions: z.array(z.string()) });
const rosterPlayer = player.extend({ position: z.string().nullable(), canDrop: z.boolean() });
const categories = z.array(
    z.object({
        id: z.string(),
        label: z.string(),
        key: z.enum(CAT_KEYS).nullable(),
        direction: z.enum(['higher', 'lower'])
    })
);
const values = z.record(z.string(), z.number().nullable());
const volume = z.object({ made: z.number(), attempted: z.number() });
const production = z.object({ values, shooting: z.object({ fgPct: volume.optional(), ftPct: volume.optional() }) });
const team = z.object({ teamKey: z.string(), name: z.string() });
const coverage = z.enum(['complete', 'partial', 'unavailable']);
const ranks = z.array(z.object({ categoryId: z.string(), teamKey: z.string(), rank: z.number() }));
const results = z.object({
    categories,
    coverage,
    teams: z.array(team.extend({ values, shooting: production.shape.shooting.optional() }))
});
const record = z.object({ wins: z.number(), losses: z.number(), ties: z.number() });
export const seriesResponse = z.object({ meetings: record, categories: record }).nullable();
const season = results.extend({ ranks });
const sample = z.discriminatedUnion('status', [
    z.object({ status: z.literal('ready'), production }),
    z.object({ status: z.enum(['missing', 'no-games']) })
]);
const candidate = production.extend({ playerKey: z.string(), name: z.string(), positions: z.array(z.string()) });
const changes = z.array(
    z.object({ categoryId: z.string(), label: z.string(), delta: z.number(), before: z.number(), after: z.number() })
);

type Responses = {
    leagues: { leagues: YahooLeagueOption[] };
    details: YahooLeague;
    season: YahooSeason;
    matchup: YahooMatchup;
    snapshot: YahooTeamLabSnapshot;
    search: { players: YahooLabSearchPlayer[] };
    stats: YahooLabPlayerSample;
    advice: YahooRecommendations;
};

export const yahooResponses = {
    leagues: z.object({ leagues: z.array(leagueOption) }),
    details: leagueOption.extend({
        season: z.string().nullable(),
        userTeamKey: z.string(),
        categories,
        weeks: z.array(z.number().int().positive()).optional(),
        rosterPositions: z.array(z.object({ position: z.string(), count: z.number() })),
        teams: z.array(team.extend({ players: z.array(rosterPlayer) })),
        addDropEnabled: z.boolean().optional()
    }),
    season,
    matchup: results.extend({
        week: z.number().nullable(),
        startsOn: z.string().nullable(),
        endsOn: z.string().nullable(),
        results: z.array(
            z.object({ categoryId: z.string(), outcome: z.enum(['ahead', 'behind', 'tied', 'unavailable']) })
        ),
        weeklyRanks: season.optional()
    }),
    snapshot: z.object({
        userTeamKey: z.string(),
        categories,
        season: z.string(),
        source,
        roster: z.array(rosterPlayer.extend({ included: z.boolean(), sample })),
        actual: z.object({
            coverage,
            strengths: values,
            ranks,
            teams: z.array(team.extend({ values, partial: z.boolean() }))
        })
    }),
    search: z.object({
        players: z.array(player.extend({ ownership: z.enum(['rostered', 'free-agent', 'waiver']).nullable() }))
    }),
    stats: sample,
    advice: z.object({
        coverage,
        recommendations: z.array(
            z.object({
                drop: candidate,
                pickup: candidate.extend({
                    availability: z.enum(['free-agent', 'waiver']),
                    waiverDate: z.string().nullable()
                }),
                improvements: changes,
                tradeoffs: changes
            })
        ),
        coverageReasons: z.array(z.enum(['credited-results', 'availability', 'player-stats'])).optional(),
        emptyReason: z
            .enum([
                'no-weighted-categories',
                'no-targets',
                'no-drops',
                'no-pickups',
                'no-compatible-pairs',
                'no-positive-swaps'
            ])
            .optional()
    })
} satisfies { [K in keyof Responses]: z.ZodType<Responses[K]> };
