import type { RankedPlayer } from '@draft-duck/core';

export type PlayerTableGroup = {
    id: string;
    label?: string;
    players: RankedPlayer[];
};

// +/- is the highlight score as text. Raw shows the selected dataset's stats. Heat uses the same score either way.
export type CatValueMode = 'raw' | 'plusMinus';
