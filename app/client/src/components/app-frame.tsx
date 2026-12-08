import { AppFooter, AppHeader } from '@/components/app-chrome';
import { useRouterState } from '@tanstack/react-router';
import type { ReactNode } from 'react';

export function AppFrame({ children }: { children: ReactNode }) {
    const routeId = useRouterState({ select: (state) => state.matches.at(-1)?.routeId });
    const focused = routeId === '/onboard';
    const hasLocalNavigation =
        routeId === '/' || routeId === '/team' || routeId === '/how-it-works' || routeId === '/about';

    return (
        <div className='flex min-h-dvh flex-col'>
            {!hasLocalNavigation && <AppHeader focused={focused} />}
            <div className='flex flex-1 flex-col'>{children}</div>
            {!hasLocalNavigation && !focused && <AppFooter />}
        </div>
    );
}
