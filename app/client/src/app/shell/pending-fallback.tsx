import { LoadingCopy } from '@/shared/ui/loading-copy';
import { PageShell } from '@/shared/ui/page-shell';

// Shown in the SPA shell and while a client-only route such as /draft hydrates.
export function PendingFallback() {
    return (
        <PageShell className='justify-center'>
            <LoadingCopy />
        </PageShell>
    );
}
