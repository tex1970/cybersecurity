import { existsSync } from 'node:fs';
import path from 'node:path';
import { getCollection, getEntry } from 'astro:content';

export const MEDIA_DIR = path.resolve(process.env.MEDIA_DIR ?? 'media');

/** Un corso con le sue lezioni nell'ordine dei moduli. */
export async function getCourse(id: string) {
  const course = await getEntry('corsi', id);
  if (!course) return null;
  const all = new Map((await getCollection('lezioni')).map((lesson) => [lesson.id, lesson]));
  const modules = course.data.moduli.map((module) => ({
    title: module.titolo,
    lessons: module.lezioni.map((name) => {
      const lesson = all.get(`${id}/${name}`);
      if (!lesson) throw new Error(`${id}/corso.yaml cita la lezione "${name}", che non esiste`);
      return lesson;
    }),
  }));
  return { id, data: course.data, modules, lessons: modules.flatMap((m) => m.lessons) };
}

export const hasVideo = (lessonId: string) => existsSync(path.join(MEDIA_DIR, `${lessonId}.mp4`));

/** Una lezione è finita quando è stata segnata come tale; un laboratorio, quando ogni risposta è giusta. */
export async function isComplete(lesson: { id: string; data: { laboratorio?: string } }, done: Set<string>) {
  if (!lesson.data.laboratorio) return done.has(`${lesson.id}#letta`);
  const lab = await getEntry('laboratori', lesson.id);
  return Boolean(lab?.data.domande.every((question) => done.has(`${lesson.id}#${question.id}`)));
}
