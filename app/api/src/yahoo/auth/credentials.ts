import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';

export const credentialsSchema = z.object({
    accessToken: z.string().min(1),
    refreshToken: z.string().min(1),
    accessExpiresAt: z.number().int().positive()
});

export type YahooCredentials = z.infer<typeof credentialsSchema>;
export const sha256 = (value: string) => createHash('sha256').update(value).digest('base64url');
export const newToken = () => randomBytes(32).toString('base64url');

export function seal(key: Buffer, context: string, value: string) {
    const nonce = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, nonce);
    cipher.setAAD(Buffer.from(context));

    const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
    return [
        'v1',
        nonce.toString('base64url'),
        cipher.getAuthTag().toString('base64url'),
        ciphertext.toString('base64url')
    ].join('.');
}

export function unseal(key: Buffer, context: string, envelope: string) {
    const [version, nonce, tag, ciphertext, ...extra] = envelope.split('.');
    if (version !== 'v1' || !nonce || !tag || !ciphertext || extra.length) {
        throw new Error('Invalid Yahoo credential envelope');
    }

    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(nonce, 'base64url'), { authTagLength: 16 });
    decipher.setAAD(Buffer.from(context));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(ciphertext, 'base64url')), decipher.final()]).toString('utf8');
}
