import type { AstroCookies } from 'astro';

// Il prefisso __Host- obbliga il browser ad accettare il cookie solo via HTTPS e solo da questo sito.
export const SESSION_COOKIE = '__Host-sessione';
const options = { path: '/', secure: true, httpOnly: true, sameSite: 'lax' } as const;

export const setSessionCookie = (cookies: AstroCookies, token: string) =>
  cookies.set(SESSION_COOKIE, token, { ...options, maxAge: 30 * 24 * 3600 });
export const clearSessionCookie = (cookies: AstroCookies) => cookies.delete(SESSION_COOKIE, options);

/** Dopo l'accesso si torna solo a pagine di questo sito, mai a indirizzi esterni. */
export function safeReturn(value: unknown) {
  if (typeof value !== 'string' || !/^\/(?![/\\])[\w\-/]*$/.test(value)) return '/corsi/';
  return value;
}
