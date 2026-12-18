import { draftProfileSchema, type DraftProfile } from '@draft-duck/core';
import { create } from 'zustand';

const STORAGE_KEY = 'dd.draftProfile';

type DraftProfileState = {
    hydrated: boolean;
    profile: DraftProfile | null;
    hydrate: () => void;
    setProfile: (profile: DraftProfile) => 'invalid' | 'storage' | undefined;
    clearProfile: () => void;
};

// A blocked read says nothing about the validity of the saved build.
function readProfile(): DraftProfile | null {
    let raw: string | null;
    try {
        raw = localStorage.getItem(STORAGE_KEY);
    } catch {
        return null;
    }

    if (raw === null) return null;

    try {
        const parsed = draftProfileSchema.safeParse(JSON.parse(raw));
        if (parsed.success) return parsed.data;
    } catch {
        // Malformed JSON follows the same cleanup path as a profile rejected by the schema.
    }

    try {
        localStorage.removeItem(STORAGE_KEY);
    } catch {
        // The browser may allow reads but block changes.
    }
    return null;
}

// Publish only successful writes so subscribers never see a build that failed to save.
export const useDraftProfileStore = create<DraftProfileState>()((set, get) => ({
    hydrated: false,
    profile: null,
    hydrate() {
        if (get().hydrated || typeof window === 'undefined') return;
        set({ profile: readProfile(), hydrated: true });
    },
    setProfile(profile) {
        const parsed = draftProfileSchema.safeParse(profile);
        if (!parsed.success) return 'invalid';
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed.data));
        } catch {
            return 'storage';
        }

        set({ profile: parsed.data, hydrated: true });
    },
    clearProfile() {
        localStorage.removeItem(STORAGE_KEY);
        set({ profile: null, hydrated: true });
    }
}));
