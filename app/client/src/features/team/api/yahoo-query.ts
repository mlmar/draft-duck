import { YahooApiError } from '@/features/team/api/yahoo';

export const YAHOO_QUERIES = ['yahoo'] as const;
export const yahooPrivateQuery = {
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false
} as const;

export const yahooQueryLifetime = { ...yahooPrivateQuery, staleTime: Infinity } as const;

export function isYahooSessionExpired(error: unknown) {
    return error instanceof YahooApiError && error.status === 401;
}
