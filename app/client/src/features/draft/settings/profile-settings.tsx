import { CategoryPriorityEditor } from '@/build/editor/category-priority-editor';
import { LeagueSettings } from '@/features/draft/settings/league-settings';
import { PresetSettings } from '@/features/draft/settings/preset-settings';
import { DATA_MODE_LABELS } from '@/features/draft/model/display-stats';
import type { BuildDraft } from '@/build/model/build-draft';
import { DATA_MODES } from '@draft-duck/core';

type ProfileSettingsProps = {
    value: BuildDraft;
    onChange: (next: BuildDraft) => void;
};

// One priority editor links presets and precise weights.
export function ProfileSettings({ value, onChange }: ProfileSettingsProps) {
    return (
        <div className='grid gap-8'>
            <div className='grid gap-2'>
                <h2 className='mb-0 text-lg font-medium md:text-lg'>Ranking basis</h2>
                <select
                    id='ranking-data-mode'
                    aria-label='Ranking basis'
                    className='h-11 w-full md:max-w-sm rounded-lg border border-input bg-transparent pl-3 pr-10 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50'
                    value={value.dataMode}
                    onChange={(event) =>
                        onChange({ ...value, dataMode: event.target.value as (typeof DATA_MODES)[number] })
                    }
                >
                    {DATA_MODES.map((mode) => (
                        <option key={mode} value={mode}>
                            {DATA_MODE_LABELS[mode]}
                        </option>
                    ))}
                </select>
                <p className='mb-0 text-sm text-muted-foreground'>
                    Upside and Streaky markers compare per-36 rates with per-game and totals rankings for this season.
                </p>
            </div>
            <div className='grid gap-3'>
                <h2 className='mb-0 text-lg font-medium md:text-lg'>League</h2>
                <LeagueSettings value={value} onChange={onChange} />
            </div>
            <div className='grid gap-3 border-t border-border pt-6'>
                <h2 className='mb-0 text-lg font-medium md:text-lg'>Categories</h2>
                <PresetSettings value={value} onChange={onChange} />
            </div>
            <div className='grid gap-3 border-t border-border pt-6'>
                <h2 className='mb-0 text-lg font-medium md:text-lg'>Category priorities</h2>
                <CategoryPriorityEditor value={value} onChange={onChange} />
            </div>
        </div>
    );
}
