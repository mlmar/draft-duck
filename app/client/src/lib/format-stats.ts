import type { CatKey, DataMode, PlayerSeason, RankedPlayer, YahooCategory, YahooMatchupResult } from '@draft-duck/core';

// Percents are stored 0-1. Null shot rates have no attempts.

export function formatCatStat(player: Pick<PlayerSeason, CatKey>, cat: CatKey): string {
    if (cat === 'fgPct' || cat === 'ftPct') {
        const rate = player[cat];
        if (rate === null) return '-';
        return `${(rate * 100).toFixed(1)}%`;
    }
    return player[cat].toFixed(1);
}

export function formatDisplayedCatStat(
    player: RankedPlayer,
    cat: CatKey,
    mode: DataMode,
    rankingMode: DataMode
): string {
    const stats =
        player.rawStatsByMode?.[mode] ??
        (player.rawStatsByMode === undefined && mode === rankingMode ? player : undefined);
    return stats ? formatCatStat(stats, cat) : '-';
}

// Format only at render time so comparisons and rank shading use the original values.
const statPrecision = { maximumFractionDigits: 1, roundingMode: 'trunc' } as const;
const statFormat = new Intl.NumberFormat(undefined, statPrecision);
const gapFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const percentFormat = new Intl.NumberFormat(undefined, { ...statPrecision, style: 'percent' });
const deltaFormat = new Intl.NumberFormat(undefined, { ...statPrecision, signDisplay: 'exceptZero' });
const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });

export function isPercent(category?: YahooCategory) {
    return category?.key === 'fgPct' || category?.key === 'ftPct' || category?.label.includes('%') === true;
}

export function statValue(category: YahooCategory, value: number | null | undefined) {
    if (value == null) return 'Unavailable';
    return isPercent(category) ? percentFormat.format(value) : statFormat.format(value);
}

export function shortDate(date: string | null) {
    if (!date) return null;
    const parsed = new Date(date);
    return Number.isNaN(parsed.getTime()) ? null : dateFormat.format(parsed);
}

export function statDelta(value: number) {
    return deltaFormat.format(value);
}

/** Describe the advantage from the manager’s side, including lower-is-better categories. */
export function matchupMargin(category: YahooCategory, margin: number | null) {
    if (margin === null) return 'Gap unavailable';
    if (margin === 0) return 'Tied';

    const percent = isPercent(category);
    const amount = Math.abs(margin) * (percent ? 100 : 1);
    const value = amount < 0.1 ? '<0.1' : gapFormat.format(amount);
    const quantity = percent ? `${value} pp` : value;
    if (category.direction === 'lower') {
        return margin > 0 ? `Ahead with ${quantity} fewer` : `Behind with ${quantity} more`;
    }

    return `${margin > 0 ? 'Ahead' : 'Behind'} by ${quantity}`;
}

/** Match the weekly summary's quarter-range and half-range thresholds. */
export function matchupBackground(
    outcome: YahooMatchupResult['outcome'] | undefined,
    rangeShare: number | null | undefined
) {
    if (rangeShare == null || (outcome !== 'ahead' && outcome !== 'behind')) return undefined;
    if (rangeShare <= 0.25) return 'var(--heat-close)';

    const end = outcome === 'ahead' ? 'var(--heat-good)' : 'var(--heat-bad)';
    if (rangeShare >= 0.5) return end;

    const intensity = (rangeShare - 0.25) * 400;
    return `color-mix(in oklch, var(--heat-close), ${end} ${intensity}%)`;
}
