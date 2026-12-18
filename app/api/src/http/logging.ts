import type { FastifyRequest } from 'fastify';
export function serializeRequest(request: FastifyRequest) {
    // OAuth navigation carries one-time proof material in the request URL.
    let url = request.url;
    if (url.startsWith('/auth/yahoo/')) url = url.split('?')[0] ?? '/auth/yahoo';
    if (url.startsWith('/yahoo/')) {
        // League keys belong to private Yahoo accounts and are unnecessary for request logs.
        url = (url.split('?')[0] ?? '/yahoo').replace(/^(\/yahoo\/leagues\/)[^/]+/, '$1:leagueKey');
    }
    return { method: request.method, url, hostname: request.host, remoteAddress: request.ip };
}
