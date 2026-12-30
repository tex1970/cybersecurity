import { defineMiddleware } from 'astro:middleware';
import { readSession } from './lib/auth/accounts.js';
import { getDb } from './lib/auth/db.js';
import { SESSION_COOKIE } from './lib/auth/cookie';

// Il catalogo dei corsi è pubblico; tutto ciò che sta sotto richiede l'accesso.
// Si guarda la rotta che risponderà, non l'indirizzo scritto nella richiesta:
// così varianti come /%63orsi/ o // non possono aggirare il controllo.
const PRIVATE = /^\/(corsi\/\[|media\/|api\/)/;

export const onRequest = defineMiddleware(async (context, next) => {
  const token = context.cookies.get(SESSION_COOKIE)?.value;
  context.locals.user = token ? readSession(getDb(), token) : null;

  if (PRIVATE.test(context.routePattern) && !context.locals.user) {
    if (!context.routePattern.startsWith('/corsi/')) return new Response('Accesso richiesto', { status: 401 });
    return context.redirect(`/accedi/?torna=${encodeURIComponent(context.url.pathname)}`);
  }

  const response = await next();
  // Le pagine cambiano con chi le guarda: nessuna cache condivisa deve conservarle.
  if (!response.headers.has('cache-control')) response.headers.set('cache-control', 'private, no-store');
  return response;
});
