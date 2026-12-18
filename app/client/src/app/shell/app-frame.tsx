import { AppFooter, AppHeader } from '@/shared/ui/app-chrome';
import { useHydrated, useRouterState } from '@tanstack/react-router';
import type { ReactNode } from 'react';

export function AppFrame({ children }: { children: ReactNode }) {
    const routeId = useRouterState({ select: (state) => state.matches.at(-1)?.routeId });
    const focused = routeId === '/onboard';
    // Pages serves the home shell without global navigation for direct visits to /team and /draft.
    // Onboarding has its own prerendered header and must retain it during hydration.
    const hydrated = useHydrated();
    const showDraftNavigation = hydrated && routeId === '/draft';

    return (
        <div className='flex min-h-dvh flex-col'>
            {(focused || showDraftNavigation) && <AppHeader focused={focused} />}
            <div className='flex flex-1 flex-col'>{children}</div>
            {showDraftNavigation && <AppFooter />}
        </div>
    );
}
