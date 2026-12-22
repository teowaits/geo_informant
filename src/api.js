/**
 * api.js — all OpenAlex fetch logic for Geo Informant.
 */

import {
  OPENALEX_BASE,
  OPENALEX_API_KEY,
  API_KEY_STORAGE,
  SELECTS,
  RESULTS_CAP,
  API_DELAY_MS,
  PER_PAGE_PREFERRED,
  PER_PAGE_SAFE,
  MAX_INSTITUTION_OR,
} from './constants.js';
import { bareId, isSubfieldId } from './utils.js';

const MAX_RETRIES = 3;
const RETRY_DELAYS = [1000, 3000, 8000];

let worksPerPage = PER_PAGE_PREFERRED;
let runtimeApiKey = '';
let lastUsage = null;
let usageListener = null;

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function storageGet(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function storageSet(key, value) {
  try { localStorage.setItem(key, value); } catch { /* ignore */ }
}
function storageRemove(key) {
  try { localStorage.removeItem(key); } catch { /* ignore */ }
}

export function getStoredApiKey() {
  return (storageGet(API_KEY_STORAGE) || '').trim();
}

export function persistApiKey(key) {
  const trimmed = (key || '').trim();
  if (trimmed) storageSet(API_KEY_STORAGE, trimmed);
  else storageRemove(API_KEY_STORAGE);
}

/** Precedence: runtime (UI) > localStorage > build-time env. */
export function setRuntimeApiKey(key) {
  runtimeApiKey = (key ?? '').trim();
}

export function getActiveApiKey() {
  return runtimeApiKey || getStoredApiKey() || OPENALEX_API_KEY;
}

export function getLastUsage() {
  return lastUsage;
}

export function onUsageUpdate(fn) {
  usageListener = fn;
  return () => { if (usageListener === fn) usageListener = null; };
}

export function trackUsage(headers) {
  const num = (name) => {
    const v = headers.get(name);
    if (v == null || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };
  const usage = {
    limit: num('X-RateLimit-Limit'),
    remaining: num('X-RateLimit-Remaining'),
    creditsUsed: num('X-RateLimit-Credits-Used'),
    resetSeconds: num('X-RateLimit-Reset'),
    limitUsd: num('X-RateLimit-Limit-USD'),
    remainingUsd: num('X-RateLimit-Remaining-USD'),
    costUsd: num('X-RateLimit-Cost-USD'),
  };
  lastUsage = usage;
  usageListener?.(usage);
  return usage;
}

export class OpenAlexBudgetError extends Error {
  constructor(message, { usage, retryAfterSeconds } = {}) {
    super(message);
    this.name = 'OpenAlexBudgetError';
    this.usage = usage || null;
    this.retryAfterSeconds = retryAfterSeconds ?? null;
  }
}

function parseRetryAfterSeconds(headers) {
  const raw = headers.get('retry-after');
  if (raw == null || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function isBudgetExhausted429(_headers, usage) {
  if (usage?.remainingUsd != null && usage.remainingUsd <= 0) return true;
  if (usage?.remainingUsd == null && usage?.remaining === 0) return true;
  return false;
}

function withApiKey(url) {
  const key = getActiveApiKey();
  if (!key) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}api_key=${encodeURIComponent(key)}`;
}

function downgradeWorksPerPage(reason) {
  if (worksPerPage <= PER_PAGE_SAFE) return false;
  worksPerPage = PER_PAGE_SAFE;
  console.warn(`[openalex] Downgraded works per_page to ${PER_PAGE_SAFE}: ${reason}`);
  return true;
}

export async function apiFetch(url, signal) {
  let finalUrl = withApiKey(url);

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const res = await fetch(finalUrl, signal ? { signal } : undefined);
    const usage = trackUsage(res.headers);

    if (res.ok) return res.json();

    if (res.status === 429) {
      const retryAfter = parseRetryAfterSeconds(res.headers);
      if (isBudgetExhausted429(res.headers, usage)) {
        const resetHint =
          retryAfter != null
            ? `Resets in ~${Math.ceil(retryAfter / 3600)}h.`
            : usage?.resetSeconds != null
              ? `Resets in ~${Math.ceil(usage.resetSeconds / 3600)}h.`
              : 'Wait until the daily budget resets (midnight UTC).';
        const txt = await res.text().catch(() => '');
        throw new OpenAlexBudgetError(
          `OpenAlex daily budget exhausted. ${resetHint}${txt ? ` ${txt.slice(0, 80)}` : ''}`,
          { usage, retryAfterSeconds: retryAfter }
        );
      }
      if (attempt < MAX_RETRIES) {
        await delay(retryAfter != null ? retryAfter * 1000 : RETRY_DELAYS[attempt]);
        continue;
      }
    }

    if (res.status >= 500 && attempt < MAX_RETRIES) {
      await delay(RETRY_DELAYS[attempt]);
      continue;
    }

    const txt = await res.text().catch(() => '');

    if (
      res.status === 400 &&
      worksPerPage > PER_PAGE_SAFE &&
      /per_page=200\b/.test(finalUrl) &&
      (/per_page/i.test(txt) || /invalid/i.test(txt) || txt.length < 200)
    ) {
      if (downgradeWorksPerPage(txt.slice(0, 80) || 'HTTP 400 on per_page=200')) {
        finalUrl = finalUrl.replace(/([?&]per_page=)200\b/, `$1${PER_PAGE_SAFE}`);
        continue;
      }
    }

    throw new Error(`OpenAlex ${res.status}: ${txt.slice(0, 200)}`);
  }
}

export async function checkApiKey(key, signal) {
  const url = `${OPENALEX_BASE}/rate-limit?api_key=${encodeURIComponent(key)}`;
  const res = await fetch(url, { signal });
  if (!res.ok) return { valid: false, creditsRemaining: null, remainingUsd: null };
  const data = await res.json();
  const rl = data?.rate_limit ?? data ?? {};
  return {
    valid: true,
    creditsRemaining: typeof rl.credits_remaining === 'number' ? rl.credits_remaining : null,
    remainingUsd: typeof rl.daily_remaining_usd === 'number' ? rl.daily_remaining_usd : null,
  };
}

function sanitizeTitlePhrase(phrase) {
  return String(phrase ?? '').replace(/[,:|()"]/g, '').trim();
}

/**
 * Build OpenAlex /works filter string.
 * Affiliation always uses lineage (institution + ROR children).
 */
export function buildWorksFilter({
  institutionIds,
  topicIds,
  topicBooleanMode = 'OR',
  titlePhrases,
  titleBooleanMode = 'OR',
  sourceIds,
  fromDate,
  toDate,
}) {
  const parts = [];

  if (institutionIds?.length) {
    const ids = institutionIds.map(bareId).slice(0, MAX_INSTITUTION_OR);
    parts.push(`authorships.institutions.lineage:${ids.join('|')}`);
  }

  if (topicIds?.length) {
    if (topicBooleanMode === 'AND') {
      for (const id of topicIds) {
        if (isSubfieldId(id)) parts.push(`primary_topic.subfield.id:${id}`);
        else parts.push(`topics.id:${id}`);
      }
    } else {
      const leafIds = topicIds.filter(id => !isSubfieldId(id));
      const sfIds = topicIds.filter(id => isSubfieldId(id));
      // Mixed topic+subfield under OR: fetch separately and merge (see fetchWorksMerged).
      // When only one kind is present, a single pipe OR is fine.
      if (leafIds.length && !sfIds.length) parts.push(`topics.id:${leafIds.join('|')}`);
      else if (sfIds.length && !leafIds.length) parts.push(`primary_topic.subfield.id:${sfIds.join('|')}`);
      else if (leafIds.length && sfIds.length) {
        // Caller should use fetchWorksMerged; fall back to AND-of-groups if used directly.
        parts.push(`topics.id:${leafIds.join('|')}`);
        parts.push(`primary_topic.subfield.id:${sfIds.join('|')}`);
      }
    }
  }

  if (titlePhrases?.length) {
    const quoted = titlePhrases.map(p => `"${sanitizeTitlePhrase(p)}"`);
    if (titleBooleanMode === 'AND') {
      for (const p of quoted) parts.push(`title.search:${p}`);
    } else {
      parts.push(`title.search:${quoted.join('|')}`);
    }
  }

  if (sourceIds?.length) {
    parts.push(`primary_location.source.id:${sourceIds.map(bareId).join('|')}`);
  }

  if (fromDate) parts.push(`from_publication_date:${fromDate}`);
  if (toDate) parts.push(`to_publication_date:${toDate}`);

  parts.push('type:article');

  return parts.join(',');
}

/** True when OR mode mixes leaf topics and subfields (needs dual fetch). */
export function needsTopicMerge(topicIds, topicBooleanMode = 'OR') {
  if (topicBooleanMode !== 'OR' || !topicIds?.length) return false;
  const hasLeaf = topicIds.some(id => !isSubfieldId(id));
  const hasSf = topicIds.some(id => isSubfieldId(id));
  return hasLeaf && hasSf;
}

export async function searchInstitutions(query, signal) {
  const enc = encodeURIComponent(query);
  const data = await apiFetch(
    `${OPENALEX_BASE}/institutions?search=${enc}&per_page=8&select=${SELECTS.institutions}`,
    signal
  );
  return data.results ?? [];
}

export async function resolveInstitutionNames(names, signal) {
  const resolved = [];
  const failed = [];
  for (const name of names) {
    const q = name.trim();
    if (!q) continue;
    try {
      const results = await searchInstitutions(q, signal);
      if (results.length > 0) resolved.push({ ...results[0], _query: q });
      else failed.push(q);
    } catch {
      failed.push(q);
    }
    await delay(120);
  }
  return { resolved, failed };
}

export async function searchTopics(query, signal) {
  const enc = encodeURIComponent(query);
  const [topicsData, subfieldsData] = await Promise.all([
    apiFetch(
      `${OPENALEX_BASE}/topics?search=${enc}&per_page=7&select=${SELECTS.topicAutofill}`,
      signal
    ),
    apiFetch(
      `${OPENALEX_BASE}/subfields?search=${enc}&per_page=5&select=${SELECTS.subfieldAutofill}`,
      signal
    ).catch(() => ({ results: [] })),
  ]);

  const topics = topicsData.results ?? [];
  const subfields = subfieldsData.results ?? [];
  const seen = new Set();
  const merged = [];
  for (const item of [...subfields, ...topics]) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  return merged.slice(0, 10);
}

export async function searchSources(query, signal) {
  const data = await apiFetch(
    `${OPENALEX_BASE}/sources?search=${encodeURIComponent(query)}&per_page=8&select=${SELECTS.sources}`,
    signal
  );
  return data.results ?? [];
}

export async function resolveJournalNames(names, signal) {
  const resolved = [];
  const failed = [];
  for (const name of names) {
    const q = name.trim();
    if (!q) continue;
    try {
      const results = await searchSources(q, signal);
      if (results.length > 0) resolved.push({ ...results[0], _query: q });
      else failed.push(q);
    } catch {
      failed.push(q);
    }
    await delay(120);
  }
  return { resolved, failed };
}

export async function preflightCount(filterOpts, signal) {
  const filter = buildWorksFilter(filterOpts);
  const url =
    `${OPENALEX_BASE}/works` +
    `?filter=${encodeURIComponent(filter)}` +
    `&per_page=1` +
    `&select=${SELECTS.preflightCount}`;
  const data = await apiFetch(url, signal);
  return data.meta?.count ?? 0;
}

async function fetchWorksOnce(filterOpts, { onProgress, signal } = {}) {
  const filter = buildWorksFilter(filterOpts);
  const results = [];
  let cursor = '*';
  let reportedTotal = null;

  while (true) {
    if (signal?.aborted) throw new DOMException('Fetch cancelled', 'AbortError');

    const url =
      `${OPENALEX_BASE}/works` +
      `?filter=${encodeURIComponent(filter)}` +
      `&per_page=${worksPerPage}` +
      `&cursor=${encodeURIComponent(cursor)}` +
      `&select=${SELECTS.works}` +
      `&sort=publication_date:desc`;

    const data = await apiFetch(url, signal);
    if (reportedTotal === null) reportedTotal = data.meta?.count ?? 0;

    const pageWorks = data.results ?? [];
    results.push(...pageWorks);
    if (onProgress) onProgress(results.length, reportedTotal);

    const next = data.meta?.next_cursor;
    const done =
      !next ||
      pageWorks.length === 0 ||
      results.length >= RESULTS_CAP;

    if (done) break;
    cursor = next;
    await delay(API_DELAY_MS);
  }

  return { works: results.slice(0, RESULTS_CAP), total: reportedTotal ?? results.length };
}

/**
 * Fetch works. When OR mixes topics + subfields, run two queries and merge by id.
 */
export async function fetchWorks(filterOpts, { onProgress, signal } = {}) {
  const { topicIds, topicBooleanMode = 'OR', ...rest } = filterOpts;

  if (needsTopicMerge(topicIds, topicBooleanMode)) {
    const leafIds = topicIds.filter(id => !isSubfieldId(id));
    const sfIds = topicIds.filter(id => isSubfieldId(id));

    const [a, b] = await Promise.all([
      fetchWorksOnce({ ...rest, topicIds: leafIds, topicBooleanMode: 'OR' }, { signal }),
      fetchWorksOnce({ ...rest, topicIds: sfIds, topicBooleanMode: 'OR' }, { signal }),
    ]);

    const byId = new Map();
    for (const w of [...a.works, ...b.works]) {
      if (!byId.has(w.id)) byId.set(w.id, w);
    }
    const works = [...byId.values()]
      .sort((x, y) => String(y.publication_date || '').localeCompare(String(x.publication_date || '')))
      .slice(0, RESULTS_CAP);

    if (onProgress) onProgress(works.length, a.total + b.total);
    return { works, total: Math.max(a.total, b.total, works.length) };
  }

  return fetchWorksOnce(filterOpts, { onProgress, signal });
}

/**
 * Sum of preflight counts. For mixed topic/subfield OR, counts both queries
 * (upper bound; may double-count overlaps).
 */
export async function preflightCountSmart(filterOpts, signal) {
  const { topicIds, topicBooleanMode = 'OR', ...rest } = filterOpts;
  if (needsTopicMerge(topicIds, topicBooleanMode)) {
    const leafIds = topicIds.filter(id => !isSubfieldId(id));
    const sfIds = topicIds.filter(id => isSubfieldId(id));
    const [a, b] = await Promise.all([
      preflightCount({ ...rest, topicIds: leafIds, topicBooleanMode: 'OR' }, signal),
      preflightCount({ ...rest, topicIds: sfIds, topicBooleanMode: 'OR' }, signal),
    ]);
    return a + b;
  }
  return preflightCount(filterOpts, signal);
}

function chunkArray(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

/**
 * Enrich authors via /authors batches. Mutates copies; returns new array.
 * @param {object[]} authors
 * @param {{ signal?: AbortSignal, limit?: number }} [opts]
 */
export async function enrichAuthors(authors, { signal, limit = 200 } = {}) {
  const toEnrich = authors.slice(0, limit);
  const enrichedById = {};

  for (const chunk of chunkArray(toEnrich, 50)) {
    if (signal?.aborted) throw new DOMException('Fetch cancelled', 'AbortError');
    const sids = chunk.map(a => bareId(a.id));
    try {
      const data = await apiFetch(
        `${OPENALEX_BASE}/authors?filter=openalex_id:${sids.join('|')}` +
        `&per_page=50&select=id,display_name,orcid,cited_by_count,works_count,last_known_institutions`,
        signal
      );
      for (const a of data.results || []) {
        enrichedById[bareId(a.id)] = a;
        enrichedById[a.id] = a;
      }
    } catch {
      /* leave null for this chunk */
    }
    await delay(80);
  }

  return authors.map(a => ({
    ...a,
    enriched: enrichedById[bareId(a.id)] || enrichedById[a.id] || a.enriched || null,
  }));
}
