import type { APIRoute } from 'astro';
import { getEntry } from 'astro:content';
import { setDone } from '../../lib/auth/accounts.js';
import { getDb } from '../../lib/auth/db.js';

const normalize = (text: string) => text.normalize('NFKC').trim().toLowerCase();

export const POST: APIRoute = async ({ request, locals }) => {
  // Solo JSON: un modulo su un altro sito non può inviarlo senza il permesso di questo server.
  if (!request.headers.get('content-type')?.startsWith('application/json')) return new Response(null, { status: 415 });
  const body = await request.json().catch(() => null);
  if (![body?.lezione, body?.domanda, body?.risposta].every((v) => typeof v === 'string' && v.length <= 200)) {
    return new Response(null, { status: 400 });
  }
  const lab = await getEntry('laboratori', body.lezione);
  const question = lab?.data.domande.find((d) => d.id === body.domanda);
  if (!question) return new Response(null, { status: 404 });
  const giusta = question.risposte.some((answer) => normalize(answer) === normalize(body.risposta));
  if (giusta) setDone(getDb(), locals.user!.id, body.lezione, question.id);
  return Response.json(giusta ? { giusta, spiegazione: question.spiegazione } : { giusta });
};
