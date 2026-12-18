import type { PlayerUniverses } from '@draft-duck/core';
import { CsvProvider } from '@draft-duck/core/csv';
import { fileURLToPath } from 'node:url';

// Load each view once per boot. CSV_PATH is the legacy per-game override only.
export async function loadPlayerUniverses(): Promise<PlayerUniverses> {
    const dataPath = (filename: string) => fileURLToPath(new URL(`../../../data/${filename}`, import.meta.url));
    const [perGame, per36, totals] = await Promise.all([
        new CsvProvider(process.env.CSV_PATH ?? dataPath('25_26_per_game.csv')).load(),
        new CsvProvider(dataPath('25_26_per_36.csv')).load(),
        new CsvProvider(dataPath('25_26_totals.csv')).load()
    ]);

    return { perGame, per36, totals };
}
