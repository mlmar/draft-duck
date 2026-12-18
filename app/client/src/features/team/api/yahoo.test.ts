import { afterEach, expect, it, vi } from 'vitest';
import { exchangeYahooTicket } from './session';
import { loadYahooLeagues, loadYahooLabPlayerStats } from './yahoo';

afterEach(() => vi.unstubAllGlobals());

it('does not accept an invalid deadline or a malformed private payload', async () => {
    const fetch = vi
        .fn()
        .mockResolvedValueOnce(Response.json({ bearer: 'a'.repeat(43), expiresAt: 'invalid' }))
        .mockResolvedValueOnce(Response.json({ leagues: [{}] }))
        .mockResolvedValueOnce(Response.json({ status: 'ready' }));
    vi.stubGlobal('fetch', fetch);
    const signal = new AbortController().signal;

    await expect(exchangeYahooTicket('ticket', 'claim')).rejects.toMatchObject({ status: 502 });
    await expect(loadYahooLeagues('token', signal)).rejects.toMatchObject({ status: 502 });
    await expect(
        loadYahooLabPlayerStats('token', 'league', 'player', { season: '2026', source: 'season' }, signal)
    ).rejects.toMatchObject({ status: 502 });
});

it('retains typed failures and propagates the cancellation signal', async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ code: 'YAHOO_FORMAT' }, { status: 422 }));
    vi.stubGlobal('fetch', fetch);
    const signal = new AbortController().signal;

    await expect(loadYahooLeagues('token', signal)).rejects.toMatchObject({ status: 422, code: 'YAHOO_FORMAT' });
    expect(fetch).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ signal, cache: 'no-store' }));
});
