import type { YahooLeagueClient } from '../provider/client.ts';
import type { MemberLeague } from '../provider/categories.ts';
import { isYahooReserveSlot, type YahooDropCandidate, type YahooPickupCandidate } from '@draft-duck/core';
import { production, canFillSlot } from '../provider/players.ts';

/** Supply measured roster and availability inputs, with slot rules for each possible drop. */
export async function swaps(yahoo: YahooLeagueClient, league: MemberLeague) {
    const [players, metadata] = await Promise.all([
        yahoo.rosterPlayers(league.userTeamKey),
        yahoo.playerStatDefinitions(league)
    ]);
    const [freeAgents, waivers] = await Promise.all([
        yahoo.available(league, 'FA', metadata),
        yahoo.available(league, 'W', metadata)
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
