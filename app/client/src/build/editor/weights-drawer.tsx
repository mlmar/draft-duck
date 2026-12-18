import { CategoryPriorityEditor } from '@/build/editor/category-priority-editor';
import { Button } from '@/shared/ui/button';
import { Drawer, DrawerContent, DrawerTitle, DrawerTrigger } from '@/shared/ui/drawer';
import { useMediaQuery } from '@/shared/hooks/use-media-query';
import type { BuildDraft } from '@/build/model/build-draft';
import { cn } from '@/shared/utils';
import { useEffect, useState } from 'react';
import type { ReactElement } from 'react';

type WeightsDrawerProps = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    value: BuildDraft;
    onApply: (next: BuildDraft) => void | string;
    trigger?: ReactElement;
    applyButtonClassName?: string;
};

export function WeightsDrawer({
    open,
    onOpenChange,
    value,
    onApply,
    trigger,
    applyButtonClassName
}: WeightsDrawerProps) {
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

    // A save failure stays in the drawer so the manager can retry the staged weights.
    function apply() {
        const saveError = onApply(workingValue);
        if (saveError) {
            setError(saveError);
            return;
        }

        changeOpen(false);
    }

    return (
        <Drawer open={open} onOpenChange={changeOpen} direction={isDesktop ? 'right' : 'bottom'} autoFocus={!!trigger}>
            {trigger && <DrawerTrigger asChild>{trigger}</DrawerTrigger>}
            <DrawerContent aria-labelledby='onboard-weights-title' aria-describedby={undefined}>
                <div className='shrink-0 border-b border-border px-4 py-3'>
                    <DrawerTitle id='onboard-weights-title'>Edit weights</DrawerTitle>
                </div>
                <div className='min-h-0 flex-1 overflow-y-auto px-4 py-6'>
                    <CategoryPriorityEditor
                        value={workingValue}
                        onChange={(next) => {
                            setWorkingValue(next);
                            setError('');
                        }}
                    />
                </div>
                <div className='shrink-0 border-t border-border px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]'>
                    {error && (
                        <p role='alert' className='mt-0 mb-3 text-sm text-destructive'>
                            {error}
                        </p>
                    )}
                    <div className='flex gap-3'>
                        <Button type='button' variant='outline' className='flex-1' onClick={() => changeOpen(false)}>
                            Cancel
                        </Button>
                        <Button type='button' className={cn('flex-1', applyButtonClassName)} onClick={apply}>
                            Apply
                        </Button>
                    </div>
                </div>
            </DrawerContent>
        </Drawer>
    );
}
