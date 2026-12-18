import { opaqueToken, sessionRequest } from '@draft-duck/core';
import type { FastifyInstance } from 'fastify';

import {
    AUTH_PATH,
    CALLBACK_PATH,
    ATTEMPT_SECONDS,
    startQuery,
    callbackQuery,
    type CallbackResult
} from './settings.ts';
import { sha256 } from './credentials.ts';
import { type YahooAuthOptions, YahooSessionError } from './service.ts';

function callbackCookieName(state: string, secure: boolean) {
    const prefix = secure ? '__Secure-' : '';
    return `${prefix}dd_yahoo_${sha256(state).slice(0, 24)}`;
}

function callbackCookie(name: string, value: string, maxAge: number, secure: boolean) {
    return `${name}=${value}; Max-Age=${maxAge}; Path=${CALLBACK_PATH}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
}

function readCookie(header: string | undefined, name: string) {
    const prefix = `${name}=`;
    return header
        ?.split(';')
        .map((part) => part.trim())
        .find((part) => part.startsWith(prefix))
        ?.slice(prefix.length);
}

function teamReturn(teamUrl: URL, result: CallbackResult) {
    const target = new URL(teamUrl);
    target.hash = new URLSearchParams(result).toString();
    return target.href;
}

export async function registerYahooAuthRoutes(app: FastifyInstance, options: YahooAuthOptions) {
    const { service, teamUrl, secureCookies = false } = options;

    await app.register(async (auth) => {
        auth.addHook('onRequest', async (_request, reply) => {
            reply.header('Cache-Control', 'no-store').header('Referrer-Policy', 'no-referrer');
        });

        auth.setErrorHandler((error, _request, reply) => {
            if (error instanceof YahooSessionError) {
                return reply.code(error.statusCode).send({ error: error.message });
            }
            if (
                error instanceof Error &&
                'statusCode' in error &&
                (error.statusCode === 400 || error.statusCode === 413)
            ) {
                return reply.code(error.statusCode).send({ error: 'Invalid Yahoo request' });
            }
            return reply.code(503).send({ error: 'Yahoo connection unavailable' });
        });

        auth.get(`${AUTH_PATH}/start`, async (request, reply) => {
            if (!teamUrl) throw new YahooSessionError(503);
            if (!service) return reply.redirect(teamReturn(teamUrl, { yahooError: 'unavailable' }));

            const query = startQuery.safeParse(request.query);
            if (!query.success) return reply.redirect(teamReturn(teamUrl, { yahooError: 'expired' }));

            try {
                const { state, cookieSecret, url } = await service.start(query.data.claim);
                const cookieName = callbackCookieName(state, secureCookies);
                reply.header('Set-Cookie', callbackCookie(cookieName, cookieSecret, ATTEMPT_SECONDS, secureCookies));
                return reply.redirect(url.href);
            } catch {
                return reply.redirect(teamReturn(teamUrl, { yahooError: 'unavailable' }));
            }
        });

        auth.get(CALLBACK_PATH, async (request, reply) => {
            if (!teamUrl) throw new YahooSessionError(503);
            if (!service) return reply.redirect(teamReturn(teamUrl, { yahooError: 'unavailable' }));

            const query = callbackQuery.safeParse(request.query);
            if (!query.success) return reply.redirect(teamReturn(teamUrl, { yahooError: 'expired' }));

            const cookieName = callbackCookieName(query.data.state, secureCookies);
            const cookieSecret = opaqueToken.safeParse(readCookie(request.headers.cookie, cookieName));
            reply.header('Set-Cookie', callbackCookie(cookieName, '', 0, secureCookies));
            if (!cookieSecret.success) return reply.redirect(teamReturn(teamUrl, { yahooError: 'expired' }));

            try {
                const result = await service.callback(query.data, cookieSecret.data);
                return reply.redirect(teamReturn(teamUrl, result));
            } catch {
                return reply.redirect(teamReturn(teamUrl, { yahooError: 'unavailable' }));
            }
        });

        auth.post(`${AUTH_PATH}/session`, { bodyLimit: 2048 }, async (request, reply) => {
            if (!service) throw new YahooSessionError(503);

            const body = sessionRequest.safeParse(request.body);
            if (!body.success) return reply.code(400).send({ error: 'Invalid Yahoo session request' });

            return service.redeem(body.data.ticket, body.data.claim);
        });

        auth.delete(`${AUTH_PATH}/session`, async (request, reply) => {
            if (!service) throw new YahooSessionError(503);

            await service.signOut(request.headers.authorization);
            return reply.code(204).send();
        });
    });
}
