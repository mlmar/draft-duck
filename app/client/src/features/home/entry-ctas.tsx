import { LinkButton } from '@/shared/ui/link-button';
import { useHydratedProfile } from '@/build/persistence/use-hydrated-profile';
import { restoreSummary } from '@draft-duck/core';
import { ArrowRight } from 'lucide-react';

// Wait for the saved build before offering a shortcut to Team.
export function EntryCtas() {
    const { hydrated, profile } = useHydratedProfile();

    if (!hydrated || !profile) return null;

    return (
        <div className='panel-inset mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-secondary py-3'>
            <div className='grid gap-1'>
                <span className='text-sm text-muted-foreground'>Your Build</span>
                <span className='font-semibold'>{restoreSummary(profile)}</span>
            </div>
            <LinkButton to='/team'>
                Continue to Team <ArrowRight aria-hidden='true' />
            </LinkButton>
        </div>
    );
}
