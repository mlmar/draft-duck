import { Button } from '@/shared/ui/button';
import { DrawerTrigger } from '@/shared/ui/drawer';
import { useDraftProfileStore } from '@/build/persistence/draft-profile';
import { type CatKey, type DraftProfile, type YahooCategory } from '@draft-duck/core';

const SAVE_ERROR = 'Couldn’t save your build. Try again.';

/** Only chart enabled categories scored by this league. */
export function chartCategories(categories: YahooCategory[], enabledCats: readonly CatKey[]) {
    const remaining = new Set(enabledCats);
    return categories.flatMap(({ key }) => (key && remaining.delete(key) ? [key] : []));
}

export function useSaveBuild() {
    const setProfile = useDraftProfileStore((state) => state.setProfile);

    return (next: DraftProfile) => (setProfile(next) ? SAVE_ERROR : undefined);
}

export function CompareBuildsButton() {
    return (
        <DrawerTrigger asChild>
            <Button type='button'>Compare builds</Button>
        </DrawerTrigger>
    );
}
