import { type RankedPlayer } from '@draft-duck/core';
import { useEffect, useRef, useState } from 'react';
import type { DraftProfile } from '@draft-duck/core';

export function usePlayerDetails(profile: DraftProfile, players: RankedPlayer[], placeholder: boolean) {
    const [playerDetailsOpen, setPlayerDetailsOpen] = useState(false);
    const [selectedDetails, setSelectedDetails] = useState<{
        playerId: string;
        profile: typeof profile;
    } | null>(null);
    const settingsButtonRef = useRef<HTMLButtonElement>(null);
    const detailTriggerRef = useRef<HTMLButtonElement | null>(null);

    // Close immediately when the saved profile changes so previous rankings are never explained with new weights.
    useEffect(() => {
        if (!selectedDetails || selectedDetails.profile === profile) return;
        setPlayerDetailsOpen(false);
        setSelectedDetails(null);
        const frame = window.requestAnimationFrame(restorePlayerDetailFocus);
        return () => window.cancelAnimationFrame(frame);
    }, [profile, selectedDetails]);

    const selectedPlayer =
        selectedDetails?.profile === profile && !placeholder
            ? (players.find((player) => player.playerId === selectedDetails.playerId) ?? null)
            : null;

    // Store the real name-button trigger so dismissal can restore focus after filtering or view changes.
    function handlePlayerSelect(player: RankedPlayer, trigger: HTMLButtonElement) {
        if (placeholder) return;
        detailTriggerRef.current = trigger;
        setSelectedDetails({ playerId: player.playerId, profile });
        setPlayerDetailsOpen(true);
    }

    // Focus the original name when it still exists, or the persistent settings control if the row disappeared.
    function restorePlayerDetailFocus() {
        const trigger = detailTriggerRef.current;
        if (trigger?.isConnected) trigger.focus();
        else settingsButtonRef.current?.focus();
        detailTriggerRef.current = null;
    }

    // Keep the player selected until Vaul finishes closing so its exit animation can remain mounted.
    function handlePlayerDrawerOpenChange(open: boolean) {
        setPlayerDetailsOpen(open);
    }

    // Clear closed content and restore focus only after Vaul's exit animation completes.
    function handlePlayerDrawerAnimationEnd(open: boolean) {
        if (open || !selectedDetails) return;
        setSelectedDetails(null);
        window.requestAnimationFrame(restorePlayerDetailFocus);
    }

    return {
        playerDetailsOpen,
        settingsButtonRef,
        selectedPlayer,
        handlePlayerSelect,
        handlePlayerDrawerOpenChange,
        handlePlayerDrawerAnimationEnd
    };
}
