import { cn } from 'cn';
import type { ReactNode } from 'react';

export function StatPlaceholder({ className }: { className?: string }) {
    return (
        <span aria-hidden='true' className={cn('inline-block h-2.5 w-8 rounded-sm bg-muted align-middle', className)} />
    );
}

/** Keep pending, coverage, and retry messages together above the results. */
export function LeagueStatus({ children }: { children?: ReactNode }) {
    return <div className='mb-3 flex min-h-6 items-center text-sm text-muted-foreground empty:hidden'>{children}</div>;
}

export function LeagueDetailsPlaceholder() {
    return (
        <section
            aria-busy='true'
            aria-label='League details'
            className='grid gap-5 py-4 sm:py-5 md:panel-surface md:panel-inset'
        >
            <p role='status' className='m-0 text-sm text-muted-foreground'>
                Loading league…
            </p>
            {[1, 2, 3].map((row) => (
                <StatPlaceholder key={row} className='h-5 w-full' />
            ))}
        </section>
    );
}
