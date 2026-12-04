import { cn } from 'cn';
import type { ReactNode } from 'react';

export function StatPlaceholder({ className }: { className?: string }) {
    return (
        <span aria-hidden='true' className={cn('inline-block h-2.5 w-8 rounded-sm bg-muted align-middle', className)} />
    );
}

/** Leave room for pending, coverage, and retry messages above a stable table. */
export function LeagueStatus({ children }: { children?: ReactNode }) {
    return <div className='mb-2 flex min-h-16 items-center text-sm text-muted-foreground sm:min-h-12'>{children}</div>;
}

export function LeagueDetailsPlaceholder() {
    return (
        <section
            aria-busy='true'
            aria-label='League details'
            className='grid gap-5 rounded-xl border border-border bg-card p-4 sm:p-5'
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
