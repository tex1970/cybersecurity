import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';

export interface NewsItem {
  url: string;
  title: string;
  excerpt: string;
  source: string;
  category: string;
  published: string;
  score: number;
  minutes: number | null;
  cves: string[];
  techniques: string[];
  code: boolean;
  iocs: boolean;
}

export interface KevItem {
  cve: string;
  vendor: string;
  product: string;
  name: string;
  description: string;
  added: string;
  due: string;
  cwes: string[];
  ransomware: boolean;
  triage: boolean;
}

export interface SourceStatus {
  ok: boolean;
  checked: string;
  lastOk?: string;
  read?: number;
  kept?: number;
  error?: string;
}

const LIVE = process.env.DATA_DIR ?? '.dati';
const SEED = 'data/seed';
const cache = new Map<string, { mtime: number; value: unknown }>();

/** Legge il file aggiornato dal server; prima del primo aggiornamento usa i dati iniziali del repository. */
function read<T>(name: string, fallback: T): T {
  for (const dir of [LIVE, SEED]) {
    const file = path.resolve(dir, name);
    let mtime: number;
    try {
      mtime = statSync(file).mtimeMs;
    } catch {
      continue;
    }
    const hit = cache.get(file);
    if (hit?.mtime === mtime) return hit.value as T;
    const value = JSON.parse(readFileSync(file, 'utf8')) as T;
    cache.set(file, { mtime, value });
    return value;
  }
  return fallback;
}

export const getNews = () => read<{ items: NewsItem[] }>('news.json', { items: [] }).items;
export const getKev = () =>
  read<{ version: string; total: number; items: KevItem[] }>('kev.json', { version: '', total: 0, items: [] });
export const getStatus = () =>
  read<{ checked?: string; sources: Record<string, SourceStatus>; kev?: SourceStatus }>('status.json', { sources: {} });

export const daysToFix = (item: KevItem) =>
  Math.round((Date.parse(item.due) - Date.parse(item.added)) / 86_400_000);
