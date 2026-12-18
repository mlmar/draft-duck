import { leagueKeyPattern as LEAGUE_KEY, playerKeyPattern as PLAYER_KEY } from '@draft-duck/core';
import { invalidYahooResponse } from './transport.ts';

export { LEAGUE_KEY, PLAYER_KEY };

export const TEAM_KEY = /^\d+\.l\.\d+\.t\.\d+$/;
export type Fields = Record<string, unknown>;

export function object(value: unknown): Fields | null {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;

    return value as Fields;
}

/** Yahoo JSON represents resource fields as a metadata array followed by subresource objects. */
export function fields(value: unknown): Fields {
    if (!Array.isArray(value)) return object(value) ?? {};

    const members = value.flatMap((item: unknown) => (Array.isArray(item) ? item : [item]));
    return Object.fromEntries(members.flatMap((member: unknown) => Object.entries(object(member) ?? {})));
}

export function fieldsWithIndexedEntry(value: unknown): Fields {
    const resource = fields(value);

    // Yahoo can put a subresource under an indexed entry alongside the metadata.
    return { ...fields(resource['0']), ...resource };
}

/** Collections use numeric keys and a separate count, or arrays for nested stat lists. */
export function collection(value: unknown, key: string): Fields[] {
    let members: unknown[];
    if (Array.isArray(value)) {
        members = value;
    } else {
        const data = object(value);
        if (!data) return [];

        members = Object.entries(data)
            .filter(([index]) => /^\d+$/.test(index))
            .map(([, entry]) => entry);

        if (Object.hasOwn(data, key)) members.push(data);
    }

    return members.map((member) => fields(fields(member)[key]));
}

export function requiredCollection(value: unknown, key: string, { allowMalformedEntries = false } = {}): Fields[] {
    const raw = object(value);
    const entries = collection(value, key);
    const unrecognized = !entries.length && !Array.isArray(value) && numeric(raw?.count) !== 0;
    const malformed = !allowMalformedEntries && entries.some((entry) => !Object.keys(entry).length);
    if (unrecognized || malformed) throw invalidYahooResponse();

    return entries;
}

export function string(value: unknown) {
    if (typeof value === 'string') return value.trim() || null;
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
    return null;
}

export function numeric(value: unknown) {
    const raw = string(value);
    if (!raw || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)) return null;

    const number = Number(raw);
    return Number.isFinite(number) ? number : null;
}

export function flag(value: unknown): boolean | null {
    if (value === true || value === 1 || value === '1') return true;
    if (value === false || value === 0 || value === '0') return false;
    return null;
}

export function requiredKey(value: unknown, pattern: RegExp): string {
    const key = string(value);
    if (!key || !pattern.test(key)) throw invalidYahooResponse();
    return key;
}

export function requiredName(value: unknown): string {
    const name = string(value);
    if (!name) throw invalidYahooResponse();
    return name;
}
