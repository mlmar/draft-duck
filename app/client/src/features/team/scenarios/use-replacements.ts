import {
    type YahooLabPlayerSample,
    type YahooLabSearchPlayer,
    type YahooLeague,
    type YahooTeamLabSnapshot
} from '@draft-duck/core';
import { useCallback, useState } from 'react';

type Replacement = { player: YahooLabSearchPlayer; sample: YahooLabPlayerSample };
export function useReplacements(roster: YahooLeague['teams'][number]['players'], snapshot?: YahooTeamLabSnapshot) {
    const [replacements, setReplacements] = useState(() => new Map<string, Replacement>());
    const [target, setTarget] = useState<{ playerKey: string; name: string } | null>(null);
    // A player can replace only one slot. Leave this slot's current replacement selectable.
    const excluded = new Set(roster.map(({ playerKey }) => playerKey));
    for (const [playerKey, replacement] of replacements) {
        if (playerKey !== target?.playerKey) excluded.add(replacement.player.playerKey);
    }

    const selectPlayer = useCallback(
        (player: YahooLabSearchPlayer, sample: YahooLabPlayerSample) => {
            if (!target || !snapshot || snapshot.roster.some((entry) => entry.playerKey === player.playerKey)) return;

            // Recheck the current edits when a replacement's stats arrive.
            setReplacements((current) => {
                const duplicate = [...current].some(
                    ([key, replacement]) =>
                        key !== target.playerKey && replacement.player.playerKey === player.playerKey
                );
                if (duplicate) return current;

                return new Map(current).set(target.playerKey, { player, sample });
            });
            setTarget(null);
        },
        [snapshot, target]
    );

    function undo(playerKey: string) {
        setReplacements((current) => {
            const next = new Map(current);
            next.delete(playerKey);
            return next;
        });
    }

    function resetReplacements() {
        setReplacements(new Map());
        setTarget(null);
    }
    return { replacements, target, setTarget, excluded, selectPlayer, undo, resetReplacements };
}
