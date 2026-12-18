import { ProfileSettings } from '@/features/draft/settings/profile-settings';
import { Button } from '@/shared/ui/button';
import { Drawer, DrawerClose, DrawerContent, DrawerTitle, DrawerDescription } from '@/shared/ui/drawer';
import { useMediaQuery } from '@/shared/hooks/use-media-query';
import type { BuildDraft } from '@/build/model/build-draft';
import { useEffect, useState } from 'react';

type SettingsDrawerProps = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    value: BuildDraft;
    updating: boolean;
    onApply: (value: BuildDraft) => void | string;
};

// Edits are local until Apply; Cancel preserves the active board and ranking basis.
export function SettingsDrawer({ open, onOpenChange, value, updating, onApply }: SettingsDrawerProps) {
    const isDesktop = useMediaQuery('(min-width: 768px)');
    const [workingValue, setWorkingValue] = useState(value);
    const [error, setError] = useState('');

    useEffect(() => {
        if (open) setWorkingValue(value);
    }, [open, value]);

    function changeOpen(next: boolean) {
        if (!next) setError('');
        onOpenChange(next);
    }

    function apply() {
        const saveError = onApply(workingValue);
        if (saveError) {
            setError(saveError);
            return;
        }

        changeOpen(false);
    }

    return (
        <Drawer open={open} onOpenChange={changeOpen} direction={isDesktop ? 'right' : 'bottom'}>
            <DrawerContent
                id='draft-settings'
                aria-labelledby='draft-settings-title'
                aria-describedby='draft-settings-description'
            >
                <div className='grid shrink-0 gap-1 border-b border-border px-5 py-4'>
                    <DrawerTitle id='draft-settings-title'>Build settings</DrawerTitle>
                    <DrawerDescription id='draft-settings-description'>
                        Configure your league and the stats used to rank players.
                    </DrawerDescription>
                    {updating ? (
                        <p role='status' className='mb-0 text-sm text-muted-foreground'>
                            Updating rankings…
                        </p>
                    ) : null}
                </div>
                <div className='min-h-0 flex-1 overflow-y-auto px-5 py-6'>
                    <ProfileSettings
                        value={workingValue}
                        onChange={(next) => {
                            setWorkingValue(next);
                            setError('');
                        }}
                    />
                </div>
                <div className='shrink-0 border-t border-border px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]'>
                    {error && (
                        <p role='alert' className='mt-0 mb-3 text-sm text-destructive'>
                            {error}
                        </p>
                    )}
                    <div className='flex gap-3'>
                        <DrawerClose asChild>
                            <Button type='button' variant='outline' className='flex-1'>
                                Cancel
                            </Button>
                        </DrawerClose>
                        <Button type='button' className='flex-1' onClick={apply}>
                            Apply
                        </Button>
                    </div>
                </div>
            </DrawerContent>
        </Drawer>
    );
}
