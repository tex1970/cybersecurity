// Video e sottotitoli dei corsi. Non stanno in public/ perché lì chiunque potrebbe scaricarli:
// qui passano dal controllo di accesso del middleware.
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { APIRoute } from 'astro';
import { MEDIA_DIR } from '../../lib/corsi';

const TYPES: Record<string, string> = { '.mp4': 'video/mp4', '.vtt': 'text/vtt; charset=utf-8' };

export const GET: APIRoute = async ({ params, request }) => {
  const name = (params.file ?? '').replace(/\/$/, '');
  const type = TYPES[path.extname(name)];
  if (!type || !/^[a-z0-9-]+\/[a-z0-9-]+\.\w+$/.test(name)) return new Response('File inesistente', { status: 404 });
  const file = path.join(MEDIA_DIR, name);
  const info = await stat(file).catch(() => null);
  if (!info?.isFile()) return new Response('File inesistente', { status: 404 });

  const headers = new Headers({ 'content-type': type, 'accept-ranges': 'bytes', 'cache-control': 'private, max-age=3600' });
  const range = request.headers.get('range')?.match(/^bytes=(\d*)-(\d*)$/);
  let start = 0;
  let end = info.size - 1;
  if (range && (range[1] || range[2])) {
    if (range[1]) {
      start = Number(range[1]);
      if (range[2]) end = Math.min(end, Number(range[2]));
    } else start = Math.max(0, info.size - Number(range[2]));
    if (start > end) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${info.size}` } });
    headers.set('content-range', `bytes ${start}-${end}/${info.size}`);
  }
  headers.set('content-length', String(end - start + 1));
  const body = Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream;
  return new Response(body, { status: headers.has('content-range') ? 206 : 200, headers });
};
