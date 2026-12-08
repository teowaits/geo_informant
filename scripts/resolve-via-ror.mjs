/**
 * Resolve unresolved consortium members via ROR API + Wikidata (P6782→P10283),
 * avoiding OpenAlex quota.
 *
 * Usage: node scripts/resolve-via-ror.mjs
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const NAMES_PATH = join(__dirname, 'member-names.json');
const OUT_DIR = join(ROOT, 'src', 'consortia');

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function normalize(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function rorId(urlOrId) {
  if (!urlOrId) return null;
  const m = String(urlOrId).match(/0[a-z0-9]{6}\d{2}$/i);
  return m ? m[0] : null;
}

function displayNameFromRor(org) {
  const names = org.names || [];
  const rorDisplay = names.find((n) => (n.types || []).includes('ror_display'));
  if (rorDisplay?.value) return rorDisplay.value;
  const label = names.find((n) => (n.types || []).includes('label'));
  return label?.value || org.id;
}

function scoreRorHit(query, org, countryHint) {
  const q = normalize(query);
  const names = (org.names || []).map((n) => normalize(n.value));
  let score = 0;
  for (const name of names) {
    if (name === q) score = Math.max(score, 100);
    else if (name.includes(q) || q.includes(name)) score = Math.max(score, 60);
    else {
      const qTokens = new Set(q.split(' '));
      const nTokens = new Set(name.split(' '));
      let overlap = 0;
      for (const t of qTokens) if (nTokens.has(t)) overlap++;
      score = Math.max(score, (overlap / Math.max(qTokens.size, 1)) * 40);
    }
  }
  if (countryHint) {
    const locs = org.locations || [];
    if (locs.some((l) => l.geonames_details?.country_code === countryHint)) score += 25;
  }
  if ((org.types || []).includes('education')) score += 10;
  return score;
}

function queryVariants(displayName) {
  const variants = [displayName];
  const noParen = displayName.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  if (noParen && noParen !== displayName) variants.push(noParen);
  const paren = displayName.match(/\(([^)]+)\)/g);
  if (paren) {
    for (const p of paren) {
      const inner = p.slice(1, -1).trim();
      if (inner.length > 3 && !/^[A-Z]{2,6}$/.test(inner)) variants.push(inner);
    }
  }
  for (const sep of [' og ', ' und ', ' and ', ' / ']) {
    if (displayName.toLowerCase().includes(sep.trim())) {
      const first = displayName.split(new RegExp(sep, 'i'))[0].trim();
      if (first.length > 3) variants.push(first);
    }
  }
  return [...new Set(variants)];
}

async function searchRor(query) {
  const url = new URL('https://api.ror.org/v2/organizations');
  url.searchParams.set('query', query);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`ROR ${res.status}`);
  const data = await res.json();
  return data.items || [];
}

async function resolveRor(displayName, countryHint) {
  let best = null;
  let bestScore = -1;
  for (const q of queryVariants(displayName)) {
    const items = await searchRor(q);
    await sleep(120);
    for (const org of items.slice(0, 15)) {
      const score = scoreRorHit(q, org, countryHint);
      if (score > bestScore) {
        bestScore = score;
        best = org;
      }
    }
    if (bestScore >= 90) break;
  }
  if (!best || bestScore < 70) return null;

  // Reject weak/generic hits (e.g. child institute → parent academy).
  const bestName = normalize(displayNameFromRor(best));
  const q = normalize(displayName);
  const qTokens = q.split(' ').filter((t) => t.length > 2);
  const nameTokens = new Set(bestName.split(' '));
  const overlap = qTokens.filter((t) => nameTokens.has(t)).length;
  const overlapRatio = overlap / Math.max(qTokens.length, 1);
  if (overlapRatio < 0.4 && bestScore < 95) return null;
  if (bestName.length < q.length * 0.45 && bestScore < 100) return null;

  return {
    ror: best.id,
    rorId: rorId(best.id),
    openalexDisplayName: displayNameFromRor(best),
    countryCode: best.locations?.[0]?.geonames_details?.country_code || null,
    type: (best.types || [])[0] || null,
    score: bestScore,
  };
}

async function wikidataOpenAlexByRors(rorIds) {
  // Returns Map rorId -> OpenAlex institution id (I…)
  const out = new Map();
  const chunkSize = 80;
  for (let i = 0; i < rorIds.length; i += chunkSize) {
    const chunk = rorIds.slice(i, i + chunkSize);
    const values = chunk.map((id) => `"${id}"`).join(' ');
    const query = `
      SELECT ?ror ?openalex WHERE {
        VALUES ?ror { ${values} }
        ?item wdt:P6782 ?ror; wdt:P10283 ?openalex.
        FILTER(STRSTARTS(?openalex, "I"))
      }`;
    const url = new URL('https://query.wikidata.org/sparql');
    url.searchParams.set('format', 'json');
    url.searchParams.set('query', query);
    const res = await fetch(url, {
      headers: { Accept: 'application/sparql-results+json', 'User-Agent': 'geo-informant/0.1' },
    });
    if (!res.ok) {
      console.warn(`Wikidata ${res.status} for chunk ${i}`);
      await sleep(2000);
      continue;
    }
    const data = await res.json();
    for (const b of data.results?.bindings || []) {
      const rid = b.ror.value;
      const oid = b.openalex.value;
      if (/^I\d+$/i.test(oid)) out.set(rid, oid);
    }
    await sleep(400);
  }
  return out;
}

async function main() {
  const names = JSON.parse(readFileSync(NAMES_PATH, 'utf8'));
  const files = readdirSync(OUT_DIR).filter((f) => f.endsWith('.json'));

  // Map unresolved display names → ror candidates
  const unresolved = []; // { consortiumId, displayName, countryHint }
  const existingOk = new Map(); // displayName|country → member

  for (const file of files) {
    const data = JSON.parse(readFileSync(join(OUT_DIR, file), 'utf8'));
    for (const m of data.members || []) {
      if (m.openalexId && m.ror) {
        existingOk.set(`${m.displayName}||${data.countryHint || ''}`, m);
      } else {
        unresolved.push({
          consortiumId: data.id,
          displayName: m.displayName,
          countryHint: data.countryHint,
        });
      }
    }
  }

  console.log(`Unresolved: ${unresolved.length}`);

  const rorCache = new Map(); // displayName||country → ror info
  const uniqueRows = [];
  const seenKeys = new Set();
  for (const row of unresolved) {
    const key = `${row.displayName}||${row.countryHint || ''}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    uniqueRows.push(row);
  }

  let foundRor = 0;
  const concurrency = 4;
  let cursor = 0;

  async function worker() {
    while (cursor < uniqueRows.length) {
      const i = cursor++;
      const row = uniqueRows[i];
      const key = `${row.displayName}||${row.countryHint || ''}`;
      process.stdout.write(`[${i + 1}/${uniqueRows.length}] ${row.displayName.slice(0, 55)}… `);
      try {
        const hit = await resolveRor(row.displayName, row.countryHint);
        rorCache.set(key, hit);
        if (hit) {
          foundRor++;
          console.log(`ROR ${hit.rorId} [${Math.round(hit.score)}] ${hit.openalexDisplayName}`);
        } else {
          console.log('no ROR');
        }
      } catch (err) {
        console.log(`ERROR ${err.message}`);
        rorCache.set(key, null);
        await sleep(1000);
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  console.log(`ROR hits: ${foundRor}/${uniqueRows.length}`);

  const rorIds = [...new Set([...rorCache.values()].filter(Boolean).map((v) => v.rorId).filter(Boolean))];
  console.log(`\nUnique RORs: ${rorIds.length}; querying Wikidata for OpenAlex IDs…`);
  const oaByRor = await wikidataOpenAlexByRors(rorIds);
  console.log(`Wikidata mapped ${oaByRor.size} RORs → OpenAlex I*`);

  // Rewrite consortium files
  let newly = 0;
  for (const [key, consortium] of Object.entries(names)) {
    const path = join(OUT_DIR, `${consortium.id}.json`);
    const members = [];
    for (const displayName of consortium.members) {
      const cacheKey = `${displayName}||${consortium.countryHint || ''}`;
      const prior = existingOk.get(cacheKey);
      if (prior) {
        members.push({
          displayName,
          openalexId: prior.openalexId,
          ror: prior.ror,
          countryCode: prior.countryCode ?? null,
          type: prior.type ?? null,
          isSuperSystem: !!prior.isSuperSystem,
          notes: prior.notes ?? null,
        });
        continue;
      }
      const hit = rorCache.get(cacheKey);
      const oid = hit?.rorId ? oaByRor.get(hit.rorId) : null;
      if (hit && oid) {
        newly++;
        members.push({
          displayName,
          openalexId: oid,
          ror: hit.ror,
          countryCode: hit.countryCode,
          type: hit.type,
          isSuperSystem: false,
          notes: `via ROR+Wikidata (score ${Math.round(hit.score)})`,
        });
      } else if (hit) {
        members.push({
          displayName,
          ror: hit.ror,
          countryCode: hit.countryCode,
          type: hit.type,
          notes: 'ROR found; OpenAlex ID missing on Wikidata',
        });
      } else {
        members.push({ displayName });
      }
    }
    const out = {
      id: consortium.id,
      displayName: consortium.displayName,
      countryHint: consortium.countryHint,
      taType: consortium.taType ?? null,
      capped: consortium.capped ?? null,
      members,
    };
    writeFileSync(path, JSON.stringify(out, null, 2) + '\n');
    const nOk = members.filter((m) => m.openalexId && m.ror).length;
    console.log(`Wrote ${consortium.id}.json (${nOk}/${members.length})`);
  }

  console.log(`\nNewly resolved this pass: ${newly}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
