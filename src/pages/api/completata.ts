import type { APIRoute } from 'astro';
import { getEntry } from 'astro:content';
import { setDone } from '../../lib/auth/accounts.js';
import { getDb } from '../../lib/auth/db.js';

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const id = String((await request.formData()).get('lezione') ?? '');
  const lesson = await getEntry('lezioni', id);
  if (!lesson || lesson.data.laboratorio) return new Response('Lezione inesistente', { status: 404 });
  setDone(getDb(), locals.user!.id, id, 'letta');
  return redirect(`/corsi/${id.split('/')[0]}/`, 303);
};
