import { overallPicksForDraft, partitionByRound, type DraftProfile, type RankedPlayer } from '@draft-duck/core';
import { applyDisplayCap } from '@/features/draft/model/display-cap';

// Retain authoritative rank and round order when filtering board players.
export function boardPlayerGroups(
    players: RankedPlayer[],
    profile: DraftProfile,
    options: { query: string; yourPicksOnly: boolean; assist: boolean; showRest: boolean }
) {
    const query = options.query.trim().toLowerCase();
    const filter = (rows: RankedPlayer[]) =>
        query ? rows.filter((player) => player.name.toLowerCase().includes(query)) : rows;

    // Use the full board before filtering so search never renumbers picks or rounds.
    const boardRounds = Math.ceil(players.length / profile.leagueSize);
    const yourPicks = new Set(overallPicksForDraft(profile, boardRounds));

    if (options.yourPicksOnly && profile.draftSlot) {
        const picks = players.filter((player) => yourPicks.has(player.rank));
        return { groups: [{ id: 'picks', players: filter(picks) }], hiddenCount: 0, yourPicks };
    }

    const groups = options.assist
        ? partitionByRound(players, profile.leagueSize, profile.draftRounds)
              .map((section) => ({
                  id: `round-${section.round}`,
                  label: `Round ${section.round}`,
                  players: filter(section.players)
              }))
              .filter((group) => group.players.length > 0)
        : [{ id: 'board', players: filter(players) }];

    const capped = applyDisplayCap(groups, {
        cap: profile.leagueSize * profile.draftRounds,
        lift: Boolean(query) || options.showRest,
        clipLastGroup: options.assist
    });

    return { ...capped, yourPicks };
}
