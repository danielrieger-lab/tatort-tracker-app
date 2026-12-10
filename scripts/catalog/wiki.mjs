// Hilfsfunktionen für die Wikipedia-API und das Bereinigen von Wikitext.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const API = 'https://de.wikipedia.org/w/api.php';
const USER_AGENT = 'TatortTrackerCatalogBuilder/1.0 (private non-commercial app)';
const BATCH_SIZE = 20;
const MIN_INTERVAL_MS = 2000;
const MAX_ATTEMPTS = 8;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function createWikiClient(cacheDir) {
  fs.mkdirSync(cacheDir, { recursive: true });

  let lastRequest = 0;

  async function api(params) {
    const search = new URLSearchParams({ format: 'json', formatversion: '2', ...params });
    for (let attempt = 1; ; attempt += 1) {
      // Höflich bleiben: höchstens eine Anfrage pro Sekunde
      const wait = lastRequest + MIN_INTERVAL_MS - Date.now();
      if (wait > 0) await sleep(wait);
      lastRequest = Date.now();

      let response;
      try {
        response = await fetch(`${API}?${search}`, { headers: { 'User-Agent': USER_AGENT } });
      } catch (error) {
        if (attempt >= MAX_ATTEMPTS) throw error;
        process.stdout.write(`\n  Netzwerkfehler (${error.cause?.code ?? error.message}), neuer Versuch in ${5 * attempt} s …\n`);
        await sleep(5000 * attempt);
        continue;
      }
      if (response.ok) return response.json();
      if ((response.status === 429 || response.status >= 500) && attempt < MAX_ATTEMPTS) {
        const retryAfter = Number(response.headers.get('retry-after')) || 0;
        const delay = Math.max(retryAfter * 1000, 5000 * attempt);
        process.stdout.write(`\n  HTTP ${response.status}, neuer Versuch in ${Math.round(delay / 1000)} s …\n`);
        await sleep(delay);
        continue;
      }
      throw new Error(`Wikipedia-API antwortet mit HTTP ${response.status}`);
    }
  }

  function cachePath(name) {
    return path.join(cacheDir, `${name.replace(/[^\w.-]+/g, '_')}.json`);
  }

  async function cached(name, load) {
    const file = cachePath(name);
    if (fs.existsSync(file)) {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    }
    const value = await load();
    fs.writeFileSync(file, JSON.stringify(value));
    return value;
  }

  /** Lädt Seiteninhalte (mit Weiterleitungen) in Blöcken zu 50 Titeln; jeder Block wird einzeln gecacht. */
  async function fetchPages(titles, cacheName) {
    const result = {};
    const unique = [...new Set(titles)];
    for (let i = 0; i < unique.length; i += BATCH_SIZE) {
      const batch = unique.slice(i, i + BATCH_SIZE);
      const batchKey = createHash('sha1').update(batch.join('\n')).digest('hex').slice(0, 12);
      const pages = await cached(`${cacheName}-${batchKey}`, async () => {
        const pagesOfBatch = {};
        const data = await api({
          action: 'query',
          prop: 'revisions',
          rvprop: 'content|timestamp',
          rvslots: 'main',
          redirects: '1',
          titles: batch.join('|'),
        });
        const aliases = buildAliasMap(data.query);
        const byTitle = new Map(
          (data.query.pages ?? []).map((page) => [
            page.title,
            page.missing
              ? null
              : {
                  title: page.title,
                  timestamp: page.revisions?.[0]?.timestamp ?? null,
                  content: page.revisions?.[0]?.slots?.main?.content ?? '',
                },
          ])
        );
        for (const title of batch) {
          pagesOfBatch[title] = byTitle.get(resolveAlias(aliases, title)) ?? null;
        }
        return pagesOfBatch;
      });
      Object.assign(result, pages);
      process.stdout.write(`  Seiten: ${Math.min(i + BATCH_SIZE, unique.length)}/${unique.length}\r`);
    }
    process.stdout.write('\n');
    return result;
  }

  /** Liefert für jeden Titel das endgültige Ziel nach Weiterleitungen. */
  async function resolveRedirects(titles, cacheName) {
    return cached(cacheName, async () => {
      const result = {};
      const unique = [...new Set(titles)];
      for (let i = 0; i < unique.length; i += BATCH_SIZE) {
        const batch = unique.slice(i, i + BATCH_SIZE);
        const data = await api({ action: 'query', redirects: '1', titles: batch.join('|') });
        const aliases = buildAliasMap(data.query);
        for (const title of batch) {
          result[title] = resolveAlias(aliases, title);
        }
      }
      return result;
    });
  }

  return { fetchPages, resolveRedirects };
}

function buildAliasMap(query) {
  const aliases = new Map();
  for (const entry of query?.normalized ?? []) aliases.set(entry.from, entry.to);
  for (const entry of query?.redirects ?? []) aliases.set(entry.from, entry.to);
  return aliases;
}

function resolveAlias(aliases, title) {
  let current = title;
  for (let i = 0; i < 5 && aliases.has(current); i += 1) {
    current = aliases.get(current);
  }
  return current;
}

// ---------------------------------------------------------------------------
// Wikitext
// ---------------------------------------------------------------------------

export function stripComments(raw) {
  return raw.replace(/<!--[\s\S]*?-->/g, '');
}

export function stripRefs(value) {
  return String(value ?? '')
    .replace(/<ref[^>]*\/>/gi, '')
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '');
}

/** Zerlegt alle Wikitext-Tabellen in Zeilen und Zellen. */
export function parseTables(raw) {
  const tables = [];
  let table = null;
  let row = null;

  for (const line of raw.split(/\r?\n/)) {
    if (/^\s*\{\|/.test(line)) {
      table = [];
      row = null;
      continue;
    }
    if (!table) continue;
    if (/^\s*\|\}/.test(line)) {
      if (row) table.push(row);
      tables.push(table);
      table = null;
      continue;
    }
    if (/^\s*\|-/.test(line)) {
      if (row) table.push(row);
      row = [];
      continue;
    }
    if (/^\s*!/.test(line) || row === null) continue;

    const cell = line.match(/^\s*\|(.*)$/);
    if (cell) {
      for (const part of cell[1].split('||')) row.push(stripCellAttributes(part.trim()));
    } else if (row.length > 0) {
      row[row.length - 1] += `\n${line}`;
    }
  }
  return tables;
}

/** Entfernt Zellattribute wie `data-sort-value="x" |`, ohne Links zu zerstören. */
function stripCellAttributes(cell) {
  const match = cell.match(/^([a-z-]+\s*=\s*"[^"]*"\s*)+\|(?!\|)/i);
  return match ? cell.slice(match[0].length).trim() : cell;
}

/** Ziele aller Wiki-Links (ohne Dateien und Abschnittsanker), inkl. {{PersonZelle|Vorname|Nachname|Ziel}}. */
export function extractLinks(value) {
  const text = String(value ?? '');
  const links = [...text.matchAll(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/g)].map((match) => match[1]);
  for (const match of text.matchAll(/\{\{PersonZelle\|([^|}]*)\|([^|}]*)(?:\|([^|}]*))?[^}]*\}\}/g)) {
    links.push(match[3]?.trim() || `${match[1].trim()} ${match[2].trim()}`);
  }
  return links
    .map((title) => normalizeTitle(title))
    .filter((title) => title && !/^(Datei|File|Bild|Kategorie):/i.test(title));
}

export function normalizeTitle(title) {
  const trimmed = String(title).replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

export function cleanText(value) {
  let text = stripRefs(value);
  text = text.replace(/\{\{PersonZelle\|([^|}]*)\|([^|}]*)(?:\|[^}]*)?\}\}/g, '$1 $2');
  text = text.replace(/\{\{DatumZelle\|([^}]+)\}\}/g, '$1');
  text = text.replace(/\{\{0+\}\}/g, '');
  text = text.replace(/\{\{(?:nowrap|lang\|[a-z-]+)\|([^{}]*)\}\}/gi, '$1');
  for (let i = 0; i < 3; i += 1) text = text.replace(/\{\{[^{}]*\}\}/g, '');
  text = text.replace(/\[\[(?:Datei|File|Bild):[^\]]*\]\]/gi, '');
  text = text.replace(/\[\[[^\]|]+\|([^\]]+)\]\]/g, '$1');
  text = text.replace(/\[\[([^\]]+)\]\]/g, '$1');
  text = text.replace(/\[https?:\/\/\S+\s+([^\]]+)\]/g, '$1');
  text = text.replace(/<br\s*\/?>/gi, '\n');
  text = text.replace(/<[^>]+>/g, '');
  text = text.replace(/'{2,}/g, '');
  text = text.replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&ndash;/g, '–');
  return text
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
    .replace(/^[,;\s]+|[,;\s]+$/g, '');
}

const MONTHS = {
  jan: 1, januar: 1, feb: 2, februar: 2, 'mär': 3, 'märz': 3, mrz: 3, apr: 4, april: 4, mai: 5,
  jun: 6, juni: 6, jul: 7, juli: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9,
  okt: 10, oktober: 10, nov: 11, november: 11, dez: 12, dezember: 12,
};

/** Wandelt "{{DatumZelle|1970-11-29}}" oder "19. Mai 1985" in "1970-11-29" um; sonst null. */
export function parseGermanDate(value) {
  const text = cleanText(value).split('\n')[0];
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const german = text.match(/^(\d{1,2})\.\s*([A-Za-zÄÖÜäöü]+)\.?\s+(\d{4})/);
  if (german) {
    const month = MONTHS[german[2].toLowerCase()];
    if (month) {
      return `${german[3]}-${String(month).padStart(2, '0')}-${german[1].padStart(2, '0')}`;
    }
  }
  return null;
}
