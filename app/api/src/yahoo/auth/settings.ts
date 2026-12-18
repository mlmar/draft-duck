import { opaqueToken } from '@draft-duck/core';
import { z } from 'zod';

export const AUTH_PATH = '/auth/yahoo';
export const CALLBACK_PATH = `${AUTH_PATH}/callback`;
export const ATTEMPT_SECONDS = 600;
export const startQuery = z.object({ claim: opaqueToken });
export const callbackQuery = z.object({
    state: opaqueToken,
    code: z.string().min(1).max(2_048).optional(),
    error: z.string().min(1).max(128).optional()
});
export type CallbackResult = { yahooTicket: string } | { yahooError: 'denied' | 'expired' | 'unavailable' };
export type CallbackQuery = z.infer<typeof callbackQuery>;
