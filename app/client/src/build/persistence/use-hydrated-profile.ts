import { useDraftProfileStore } from '@/build/persistence/draft-profile';
import { useEffect } from 'react';

// Keep prerender and first render identical. All consumers share one synchronous storage read after mount.
export function useHydratedProfile() {
    const { profile, hydrated, hydrate } = useDraftProfileStore();

    useEffect(hydrate, [hydrate]);

    return { hydrated, profile };
}
