import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';

const files = import.meta.glob<string>('/src/content/corsi/*/*.log', { query: '?raw', import: 'default' });

export const GET: APIRoute = async ({ params }) => {
  const [course, name, ...rest] = (params.file ?? '').split('/').filter(Boolean);
  const labs = await getCollection('laboratori', (lab) => lab.id.startsWith(`${course}/`) && lab.data.file.includes(name));
  const load = files[`/src/content/corsi/${course}/${name}`];
  if (rest.length || !labs.length || !load) return new Response('File inesistente', { status: 404 });
  return new Response(await load(), { headers: { 'content-type': 'text/plain; charset=utf-8' } });
};
