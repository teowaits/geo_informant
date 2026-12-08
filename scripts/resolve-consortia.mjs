/**
 * Resolve member display names → OpenAlex institution IDs + ROR.
 *
 * Input:  scripts/member-names.json
 * Output: src/consortia/<id>.json  (resumes: keeps already-resolved members)
 * Review: scripts/resolve-review.json
 *
 * Usage:
 *   OPENALEX_API_KEY=… node scripts/resolve-consortia.mjs
 *   node scripts/resolve-consortia.mjs   # polite pool (mailto only)
 *
 * Env:
 *   RESOLVE_FORCE=1  re-resolve every member (ignore existing IDs)
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, unlinkSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const NAMES_PATH = join(__dirname, 'member-names.json');
const OUT_DIR = join(ROOT, 'src', 'consortia');
const REVIEW_PATH = join(__dirname, 'resolve-review.json');
const API = 'https://api.openalex.org';
const MAILTO = process.env.OPENALEX_MAILTO || 'geo-informant@local';
const FORCE = process.env.RESOLVE_FORCE === '1';

let apiKey = process.env.OPENALEX_API_KEY || '';
let usePaidKey = !!apiKey;
let sleepMs = usePaidKey ? 80 : 150;

/** Manual overrides when OpenAlex search is ambiguous. Prefer OpenAlex IDs (I…). */
const OVERRIDES = {
  'Consiglio Nazionale delle Ricerche (CNR)': 'I4210114467',
  'Agenzia nazionale per le nuove tecnologie, l\'energia e lo sviluppo economico sostenibile (ENEA)': 'I4210142432',
  'Fondazione Bruno Kessler (FBK)': 'I2800219815',
  'Fondazione Edmund Mach (FEM)': 'I4210092035',
  'Istituto Nazionale di Astrofisica (INAF)': 'I2801044019',
  'Istituto Nazionale di Geofisica e Vulcanologia (INGV)': 'I2800382657',
  'Istituto Nazionale di Oceanografia e di Geofisica Sperimentale (OGS)': 'I2800700307',
  'Istituto Zooprofilattico Sperimentale delle Venezie (IZSVe)': 'I4210162810',
  'Stazione Zoologica Anton Dohrn (SZN)': 'I118549545',
  'The University of Auckland': 'I154130895',
  'The University of Waikato': 'I52179390',
  'Federation University Australia': 'I149672521',
};

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function bareId(urlOrId) {
  if (!urlOrId) return null;
  const s = String(urlOrId);
  const m = s.match(/\/([A-Z]\d+)$/i) || s.match(/^([A-Z]\d+)$/i);
  return m ? m[1] : s.replace(/^https?:\/\/openalex\.org\//i, '');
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
  // "X og Y" / "X und Y" → try first clause (uni + hospital combos)
  for (const sep of [' og ', ' und ', ' and ', ' / ']) {
    if (displayName.toLowerCase().includes(sep.trim())) {
      const first = displayName.split(new RegExp(sep, 'i'))[0].trim();
      if (first.length > 3) variants.push(first);
    }
  }
  return [...new Set(variants)];
}

async function openAlexGet(path, params = {}, attempt = 0) {
  const url = new URL(`${API}${path}`);
  url.searchParams.set('mailto', MAILTO);
  if (usePaidKey && apiKey) url.searchParams.set('api_key', apiKey);
  for (const [k, v] of Object.entries(params)) {
    if (v != null && v !== '') url.searchParams.set(k, v);
  }
  const res = await fetch(url);
  if (res.status === 429) {
    const text = await res.text().catch(() => '');
    if (usePaidKey) {
      console.log('\n  (API key budget exhausted — falling back to polite pool)');
      usePaidKey = false;
      sleepMs = 200;
      await sleep(1500);
      return openAlexGet(path, params, attempt);
    }
    if (attempt < 6) {
      const wait = Math.min(60_000, 2000 * 2 ** attempt);
      process.stdout.write(`\n  (429 — wait ${Math.round(wait / 1000)}s) `);
      await sleep(wait);
      return openAlexGet(path, params, attempt + 1);
    }
    throw new Error(`OpenAlex 429 ${path}: ${text.slice(0, 200)}`);
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`OpenAlex ${res.status} ${path}: ${text.slice(0, 200)}`);
  }
  return res.json();
}

async function searchInstitutions(query) {
  const data = await openAlexGet('/institutions', {
    search: query,
    per_page: 25,
    sort: 'relevance_score:desc',
  });
  return data.results || [];
}

async function getInstitution(id) {
  const bare = bareId(id);
  return openAlexGet(`/institutions/${bare}`);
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

function scoreCandidate(query, inst, countryHint) {
  const q = normalize(query);
  const name = normalize(inst.display_name);
  let score = 0;
  if (name === q) score += 100;
  else if (name.includes(q) || q.includes(name)) score += 60;
  else {
    const qTokens = new Set(q.split(' '));
    const nTokens = new Set(name.split(' '));
    let overlap = 0;
    for (const t of qTokens) if (nTokens.has(t)) overlap++;
    score += (overlap / Math.max(qTokens.size, 1)) * 40;
  }
  if (countryHint && inst.country_code === countryHint) score += 25;
  if (inst.type === 'education') score += 10;
  if (inst.type === 'facility' || inst.type === 'other') score += 5;
  if (inst.is_super_system) score -= 15;
  if (inst.works_count > 1000) score += 5;
  if (inst.ror) score += 5;
  return score;
}

function pickBest(query, results, countryHint) {
  if (!results.length) return null;
  const ranked = [...results].sort(
    (a, b) => scoreCandidate(query, b, countryHint) - scoreCandidate(query, a, countryHint)
  );
  return ranked[0];
}

function toMemberRecord(resolved) {
  return {
    displayName: resolved.displayName,
    openalexId: resolved.openalexId,
    ror: resolved.ror,
    countryCode: resolved.countryCode,
    type: resolved.type,
    isSuperSystem: resolved.isSuperSystem,
    notes: resolved.notes,
  };
}

async function resolveOne(displayName, countryHint) {
  const override = OVERRIDES[displayName];
  if (override && /^I\d+$/i.test(override)) {
    const inst = await getInstitution(override);
    if (inst) {
      return {
        displayName,
        openalexId: bareId(inst.id),
        ror: inst.ror || null,
        countryCode: inst.country_code || null,
        type: inst.type || null,
        worksCount: inst.works_count ?? null,
        isSuperSystem: !!inst.is_super_system,
        openalexDisplayName: inst.display_name,
        notes: 'manual override by OpenAlex ID',
        candidates: [],
        confidence: 'high',
      };
    }
  }

  const searchQueries = (typeof override === 'string' && !/^I\d+$/i.test(override))
    ? [override]
    : queryVariants(displayName);

  let best = null;
  let bestQuery = searchQueries[0];
  let allCandidates = [];

  for (const searchQuery of searchQueries) {
    const results = await searchInstitutions(searchQuery);
    await sleep(sleepMs);
    const pick = pickBest(searchQuery, results, countryHint);
    const candidates = results.map((r) => ({
      openalexId: bareId(r.id),
      display_name: r.display_name,
      ror: r.ror,
      country_code: r.country_code,
      type: r.type,
      works_count: r.works_count,
      is_super_system: r.is_super_system,
      score: scoreCandidate(searchQuery, r, countryHint),
      via: searchQuery,
    }));
    allCandidates = allCandidates.concat(candidates);
    if (pick) {
      const score = scoreCandidate(searchQuery, pick, countryHint);
      if (!best || score > scoreCandidate(bestQuery, best, countryHint)) {
        best = pick;
        bestQuery = searchQuery;
      }
      if (score >= 80 && pick.ror) break;
    }
  }

  // de-dupe candidates by id
  const seen = new Set();
  const candidates = [];
  for (const c of allCandidates.sort((a, b) => b.score - a.score)) {
    if (seen.has(c.openalexId)) continue;
    seen.add(c.openalexId);
    candidates.push(c);
  }

  if (!best || !best.ror) {
    return {
      displayName,
      openalexId: best ? bareId(best.id) : null,
      ror: best?.ror || null,
      countryCode: best?.country_code || null,
      type: best?.type || null,
      worksCount: best?.works_count ?? null,
      isSuperSystem: !!best?.is_super_system,
      openalexDisplayName: best?.display_name || null,
      notes: best ? 'missing ROR or low confidence — review' : 'no match',
      candidates: candidates.slice(0, 8),
      confidence: 'low',
    };
  }

  const topScore = scoreCandidate(bestQuery, best, countryHint);
  const second = candidates[1]?.score ?? 0;
  const confidence =
    topScore >= 70 && topScore - second >= 10 ? 'high'
      : topScore >= 50 ? 'medium'
        : 'low';

  return {
    displayName,
    openalexId: bareId(best.id),
    ror: best.ror,
    countryCode: best.country_code || null,
    type: best.type || null,
    worksCount: best.works_count ?? null,
    isSuperSystem: !!best.is_super_system,
    openalexDisplayName: best.display_name,
    notes: bestQuery !== displayName ? `searched as "${bestQuery}"` : null,
    candidates: candidates.slice(0, 8),
    confidence,
  };
}

function loadExisting(id) {
  const path = join(OUT_DIR, `${id}.json`);
  if (!existsSync(path)) return { linked: new Map(), stubs: new Map() };
  try {
    const data = JSON.parse(readFileSync(path, 'utf8'));
    const linked = new Map();
    const stubs = new Map();
    for (const m of data.members || []) {
      if (m.openalexId && m.ror) linked.set(m.displayName, m);
      else stubs.set(m.displayName, m);
    }
    return { linked, stubs };
  } catch {
    return { linked: new Map(), stubs: new Map() };
  }
}

function pruneOrphanConsortia(keepIds) {
  mkdirSync(OUT_DIR, { recursive: true });
  for (const name of readdirSync(OUT_DIR)) {
    if (!name.endsWith('.json')) continue;
    const id = name.replace(/\.json$/, '');
    if (!keepIds.has(id)) unlinkSync(join(OUT_DIR, name));
  }
}

async function main() {
  const names = JSON.parse(readFileSync(NAMES_PATH, 'utf8'));
  mkdirSync(OUT_DIR, { recursive: true });
  const keepIds = new Set(Object.values(names).map((c) => c.id));
  pruneOrphanConsortia(keepIds);

  const review = existsSync(REVIEW_PATH)
    ? JSON.parse(readFileSync(REVIEW_PATH, 'utf8'))
    : {};
  const cache = new Map();
  let unresolved = 0;
  let resolvedOk = 0;
  let skipped = 0;

  for (const [key, consortium] of Object.entries(names)) {
    console.log(`\n=== ${consortium.displayName} (${consortium.members.length} members) ===`);
    const existing = FORCE
      ? { linked: new Map(), stubs: new Map() }
      : loadExisting(consortium.id);
    const members = [];
    const reviewMembers = [];

    for (const displayName of consortium.members) {
      const prior = existing.linked.get(displayName);
      if (prior) {
        members.push(prior);
        reviewMembers.push({ ...prior, confidence: 'cached', notes: prior.notes || 'resumed from existing file' });
        skipped++;
        resolvedOk++;
        process.stdout.write(`  ${displayName.slice(0, 60)}… (existing) ${prior.openalexId}\n`);
        continue;
      }

      const cacheKey = `${displayName}||${consortium.countryHint || ''}`;
      process.stdout.write(`  ${displayName.slice(0, 60)}… `);
      try {
        let resolved = cache.get(cacheKey);
        if (!resolved) {
          resolved = await resolveOne(displayName, consortium.countryHint);
          cache.set(cacheKey, resolved);
          if (!resolved.notes?.includes('searched as') && resolved.confidence) {
            // resolveOne already sleeps between variant searches; pad once more between members
            await sleep(sleepMs);
          }
        } else {
          process.stdout.write('(cache) ');
        }
        reviewMembers.push(resolved);

        if (!resolved.openalexId || !resolved.ror) {
          console.log(`FAIL (${resolved.notes})`);
          unresolved++;
          const stub = existing.stubs.get(displayName);
          members.push(stub?.ror ? stub : { displayName });
        } else {
          console.log(`${resolved.openalexId} [${resolved.confidence}] ${resolved.openalexDisplayName}`);
          resolvedOk++;
          members.push(toMemberRecord(resolved));
        }
      } catch (err) {
        console.log(`ERROR ${err.message}`);
        unresolved++;
        reviewMembers.push({ displayName, error: err.message, confidence: 'low' });
        members.push({ displayName });
        await sleep(500);
      }
    }

    const meta = {
      id: consortium.id,
      displayName: consortium.displayName,
      countryHint: consortium.countryHint,
      taType: consortium.taType ?? null,
      capped: consortium.capped ?? null,
    };

    review[key] = { ...meta, members: reviewMembers };
    writeFileSync(join(OUT_DIR, `${consortium.id}.json`), JSON.stringify({ ...meta, members }, null, 2) + '\n');
    const nOk = members.filter((m) => m.openalexId).length;
    console.log(`Wrote src/consortia/${consortium.id}.json (${nOk}/${members.length} resolved)`);
    writeFileSync(REVIEW_PATH, JSON.stringify(review, null, 2) + '\n');
  }

  console.log(`\nReview file: ${REVIEW_PATH}`);
  console.log(`Resolved OK: ${resolvedOk} (resumed ${skipped}); still unresolved this pass: ${unresolved}`);
  if (unresolved > 0) {
    console.error(`\n${unresolved} member(s) unresolved or missing ROR — fix overrides / review file and re-run.`);
    process.exitCode = 1;
  } else {
    console.log('\nAll members resolved with OpenAlex ID + ROR.');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
