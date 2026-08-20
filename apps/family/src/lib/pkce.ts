import { createHash, randomBytes } from 'node:crypto';

export const PKCE_COOKIE = 'haven-pkce-verifier';
export const PKCE_TTL_SECONDS = 10 * 60;

export function generatePkcePair(): { verifier: string; challenge: string } {
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
}

export function pkceCookieOptions(secure: boolean) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure,
    path: '/',
    maxAge: PKCE_TTL_SECONDS,
  };
}
