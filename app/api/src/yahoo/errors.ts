export class YahooLeagueError extends Error {
    constructor(
        readonly statusCode: 400 | 401 | 403 | 422 | 502 | 503,
        readonly code: string,
        message: string
    ) {
        super(message);
    }
}
