import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const approfondimenti = defineCollection({
  loader: glob({ pattern: '**/*.md', base: 'src/content/approfondimenti' }),
  schema: z.object({ titolo: z.string(), sommario: z.string(), data: z.coerce.date() }),
});

// Un corso è una cartella in src/content/corsi: corso.yaml, una lezione per file .md
// e, accanto, l'eventuale presentazione (.slide.yaml) e l'eventuale laboratorio (.lab.yaml).
const base = 'src/content/corsi';
const without = (suffix: string) => ({ entry }: { entry: string }) => entry.slice(0, -suffix.length);

const corsi = defineCollection({
  loader: glob({ pattern: '*/corso.yaml', base, generateId: without('/corso.yaml') }),
  schema: z.object({
    titolo: z.string(),
    sommario: z.string(),
    moduli: z.array(z.object({ titolo: z.string(), lezioni: z.array(z.string()) })),
  }),
});

const lezioni = defineCollection({
  loader: glob({ pattern: '*/*.md', base, generateId: without('.md') }),
  schema: z.object({
    titolo: z.string(),
    sommario: z.string(),
    minuti: z.number(),
    temi: z.array(z.string()),
    laboratorio: z.string().optional(),
  }),
});

const comune = { titolo: z.string(), note: z.array(z.string()).min(1) };
const presentazioni = defineCollection({
  loader: glob({ pattern: '*/*.slide.yaml', base, generateId: without('.slide.yaml') }),
  schema: z.object({
    titolo: z.string(),
    slide: z.array(
      z.discriminatedUnion('tipo', [
        z.object({ tipo: z.literal('titolo'), testo: z.string(), ...comune }),
        z.object({ tipo: z.literal('punti'), punti: z.array(z.string()), ...comune }),
        z.object({ tipo: z.literal('codice'), codice: z.string(), punti: z.array(z.string()), ...comune }),
        z.object({
          tipo: z.literal('confronto'),
          colonne: z.array(z.object({ titolo: z.string(), punti: z.array(z.string()) })).length(2),
          ...comune,
        }),
      ]),
    ),
  }),
});

const laboratori = defineCollection({
  loader: glob({ pattern: '*/*.lab.yaml', base, generateId: without('.lab.yaml') }),
  schema: z.object({
    file: z.array(z.string()),
    domande: z.array(
      z.object({
        id: z.string(),
        testo: z.string(),
        formato: z.string().optional(),
        risposte: z.array(z.string()).min(1),
        aiuto: z.string(),
        spiegazione: z.string(),
        verifica: z.string().optional(),
      }),
    ),
  }),
});

export const collections = { approfondimenti, corsi, lezioni, presentazioni, laboratori };
