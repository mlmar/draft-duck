import { type YahooLeague, type YahooRosterPlayer, type YahooTeamLabSnapshot } from '@draft-duck/core';

// Yahoo can change the roster between the details and comparison reads.
export function matchesRoster(details: YahooLeague, snapshot: YahooTeamLabSnapshot) {
    if (details.userTeamKey !== snapshot.userTeamKey || details.season !== snapshot.season) return false;

    const players = details.teams.find(({ teamKey }) => teamKey === details.userTeamKey)?.players;
    if (!players || players.length !== snapshot.roster.length) return false;

    const slots = (roster: YahooRosterPlayer[]) =>
        roster.map(({ playerKey, position }) => JSON.stringify([playerKey, position])).sort();
    const snapshotSlots = slots(snapshot.roster);
    return slots(players).every((slot, index) => slot === snapshotSlots[index]);
}
