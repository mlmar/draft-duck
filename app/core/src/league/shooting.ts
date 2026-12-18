import type { YahooProduction } from './types.ts';

export type ShootingKey = keyof YahooProduction['shooting'];
export type ShootingVolume = NonNullable<YahooProduction['shooting'][ShootingKey]>;
export function validVolume(volume: ShootingVolume | undefined): volume is ShootingVolume {
    return Boolean(
        volume &&
        Number.isFinite(volume.made) &&
        Number.isFinite(volume.attempted) &&
        volume.made >= 0 &&
        volume.attempted >= volume.made
    );
}

/** Aggregate known makes and attempts over the full roster, including players ineligible to drop. */
export function rosterShooting(roster: Iterable<YahooProduction>, key: ShootingKey): ShootingVolume | null {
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
