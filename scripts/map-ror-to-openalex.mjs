/**
 * Map members that already have ROR but no OpenAlex ID via filter=ror:… (1 credit each).
 * Skips fully linked members. Does not run name search.
 *
 * Usage:
 *   OPENALEX_API_KEY=… node scripts/map-ror-to-openalex.mjs
 *   node scripts/map-ror-to-openalex.mjs
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, '..', 'src', 'consortia');
const API = 'https://api.openalex.org';
const MAILTO = process.env.OPENALEX_MAILTO || 'geo-informant@local';
const API_KEY = process.env.OPENALEX_API_KEY || '';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function bareId(urlOrId) {
  if (!urlOrId) return null;
  const s = String(urlOrId);
  const m = s.match(/\/([A-Z]\d+)$/i) || s.match(/^([A-Z]\d+)$/i);
  return m ? m[1] : s.replace(/^https?:\/\/openalex\.org\//i, '');
}

async function openAlexByRor(ror, attempt = 0) {
  const url = new URL(`${API}/institutions`);
  url.searchParams.set('filter', `ror:${ror}`);
  url.searchParams.set('mailto', MAILTO);
  url.searchParams.set('per_page', '1');
  if (API_KEY) url.searchParams.set('api_key', API_KEY);

  const res = await fetch(url);
  if (res.status === 429) {
    if (attempt >= 6) throw new Error('429 — daily budget exhausted');
    const wait = Math.min(60_000, 2000 * 2 ** attempt);
    process.stdout.write(`(429 wait ${Math.round(wait / 1000)}s) `);
    await sleep(wait);
    return openAlexByRor(ror, attempt + 1);
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`OpenAlex ${res.status}: ${text.slice(0, 160)}`);
  }
  const data = await res.json();
  const hit = (data.results || [])[0];
  if (!hit) return null;
  return {
    openalexId: bareId(hit.id),
    ror: hit.ror || ror,
    countryCode: hit.country_code || null,
    type: hit.type || null,
    isSuperSystem: !!hit.is_super_system,
  };
}

async function main() {
  const files = readdirSync(OUT_DIR).filter((f) => f.endsWith('.json'));
  const cache = new Map();
  let need = 0;
  let ok = 0;
  let fail = 0;

  for (const f of files) {
    const data = JSON.parse(readFileSync(join(OUT_DIR, f), 'utf8'));
    for (const m of data.members || []) {
      if (m.ror && !m.openalexId) need++;
    }
  }
  console.log(`ROR-only members to map: ${need}`);
  if (!need) {
    console.log('Nothing to do.');
    return;
  }

  let done = 0;
  for (const f of files) {
    const path = join(OUT_DIR, f);
    const data = JSON.parse(readFileSync(path, 'utf8'));
    let changed = false;

    for (const m of data.members || []) {
      if (!m.ror || m.openalexId) continue;
      done++;
      process.stdout.write(`[${done}/${need}] ${m.displayName.slice(0, 55)}… `);
      try {
        let hit = cache.get(m.ror);
        if (hit === undefined) {
          hit = await openAlexByRor(m.ror);
          cache.set(m.ror, hit);
          await sleep(API_KEY ? 100 : 200);
        } else {
          process.stdout.write('(cache) ');
        }
        if (hit?.openalexId) {
          Object.assign(m, hit, {
            notes: [m.notes, 'openalex via ror filter'].filter(Boolean).join('; '),
          });
          ok++;
          changed = true;
          console.log(hit.openalexId);
        } else {
          fail++;
          console.log('no OpenAlex hit');
        }
      } catch (err) {
        fail++;
        console.log(`ERROR ${err.message}`);
        await sleep(1500);
      }
    }

    if (changed) writeFileSync(path, JSON.stringify(data, null, 2) + '\n');
  }

  console.log(`\nMapped ${ok}/${need}; failed/no-hit ${fail}`);
  if (fail) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
