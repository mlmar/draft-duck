import { rankPlayers } from '@/features/draft/api/rank';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { DraftProfile } from '@draft-duck/core';

export function useDraftRankings(profile: DraftProfile, hydrated: boolean) {
    return useQuery({
        queryKey: ['rank', profile],
        queryFn: () => rankPlayers(profile),
        enabled: hydrated,
        placeholderData: keepPreviousData
    });
}
