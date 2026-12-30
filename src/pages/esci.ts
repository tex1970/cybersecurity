import type { APIRoute } from 'astro';
import { endSession } from '../lib/auth/accounts.js';
import { clearSessionCookie, SESSION_COOKIE } from '../lib/auth/cookie';
import { getDb } from '../lib/auth/db.js';

export const POST: APIRoute = ({ cookies, redirect }) => {
  const token = cookies.get(SESSION_COOKIE)?.value;
  if (token) endSession(getDb(), token);
  clearSessionCookie(cookies);
  return redirect('/', 303);
};
