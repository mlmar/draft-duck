import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useDraftProfileStore as store } from './draft-profile';

const key = 'dd.draftProfile';
const legacy = { leagueSize: 12, draftType: 'snake', draftRounds: 13, enabledCats: ['pts'] };
const storage = { getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn() };

beforeEach(() => {
    vi.stubGlobal('window', {});
    vi.stubGlobal('localStorage', storage);
    storage.getItem.mockReturnValue(JSON.stringify(legacy));
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetAllMocks();
    store.setState(store.getInitialState(), true);
});

it('hydrates legacy data once across consumers and keeps the plain JSON format', () => {
    store.getState().hydrate();
    store.getState().hydrate();

    expect(storage.getItem).toHaveBeenCalledExactlyOnceWith(key);
    expect(store.getState().profile).toEqual({ ...legacy, dataMode: 'perGame', stances: {} });
    expect(storage.setItem).not.toHaveBeenCalled();

    const next = { ...store.getState().profile!, draftSlot: 5 };
    store.getState().setProfile(next);

    expect(storage.setItem).toHaveBeenCalledWith(key, expect.any(String));
    expect(JSON.parse(storage.setItem.mock.calls[0]![1])).toEqual(next);
});

it.each(['{', '{}'])('drops invalid stored data %s', (raw) => {
    storage.getItem.mockReturnValue(raw);
    store.getState().hydrate();

    expect(storage.removeItem).toHaveBeenCalledWith(key);
    expect(store.getState()).toMatchObject({ hydrated: true, profile: null });
});

it('finishes hydration without deleting an unreadable build', () => {
    storage.getItem.mockImplementation(() => {
        throw new Error('Blocked');
    });
    store.getState().hydrate();

    expect(store.getState()).toMatchObject({ hydrated: true, profile: null });
    expect(storage.removeItem).not.toHaveBeenCalled();
});

it('keeps failed or invalid edits invisible to subscribers and preserves the last save', () => {
    store.getState().hydrate();
    const { profile, setProfile, clearProfile } = store.getState();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    const blocked = () => {
        throw new Error('Blocked');
    };
    storage.setItem.mockImplementation(blocked);
    storage.removeItem.mockImplementation(blocked);

    try {
        expect(() => setProfile({ ...profile!, enabledCats: [] })).toThrow();
        expect(storage.setItem).not.toHaveBeenCalled();

        expect(() => setProfile({ ...profile!, draftSlot: 3 })).toThrow('Blocked');
        expect(() => clearProfile()).toThrow('Blocked');
        expect(storage.setItem).toHaveBeenCalledTimes(1);
        expect(listener).not.toHaveBeenCalled();
        expect(store.getState().profile).toBe(profile);
    } finally {
        unsubscribe();
    }
});
