import { CURRENT_YEAR, DEFAULT_TIME_WINDOW } from './constants.js';

// ─── ID helpers ───────────────────────────────────────────────────────────────

/** Strip OpenAlex URI prefix → bare ID (I123, S456, …). */
export function bareId(id) {
  if (!id) return id;
  return String(id).replace(/^https?:\/\/openalex\.org\//i, '');
}

/** Short ROR id from full URL or bare id. */
export function shortRor(ror) {
  if (!ror) return '';
  return String(ror).replace(/^https?:\/\/ror\.org\//i, '');
}

export function isSubfieldId(id) {
  return typeof id === 'string' && id.includes('/subfields/');
}

// ─── Date windows ─────────────────────────────────────────────────────────────

/** Ordinal for comparing range endpoints (cytd ≈ current year). */
export function timeEndpointOrdinal(value) {
  if (value === 'cytd') return CURRENT_YEAR;
  const y = Number(value);
  return Number.isFinite(y) ? y : CURRENT_YEAR;
}

function todayIso() {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/**
 * @param {{ from: string, to: string } | string} timeWindow
 *   Range object `{ from, to }` with values `'cytd' | '2026' | …`.
 *   Legacy string `'ytd' | '2025'` still accepted.
 * @returns {{ fromDate: string, toDate: string|null }}
 */
export function getDateRange(timeWindow) {
  let from = DEFAULT_TIME_WINDOW.from;
  let to = DEFAULT_TIME_WINDOW.to;

  if (timeWindow && typeof timeWindow === 'object') {
    from = timeWindow.from || from;
    to = timeWindow.to || to;
  } else if (typeof timeWindow === 'string') {
    if (timeWindow === 'ytd' || timeWindow === 'cytd') {
      from = 'cytd';
      to = 'cytd';
    } else {
      from = timeWindow;
      to = timeWindow;
    }
  }

  if (timeEndpointOrdinal(from) > timeEndpointOrdinal(to)) {
    [from, to] = [to, from];
  }

  const fromYear = from === 'cytd' ? CURRENT_YEAR : Number(from);
  const fromDate = `${fromYear}-01-01`;

  if (to === 'cytd') {
    return { fromDate, toDate: todayIso() };
  }
  return { fromDate, toDate: `${Number(to)}-12-31` };
}

/** Display label e.g. `CYTD–CYTD`, `2024–2025`. */
export function formatTimeWindowLabel(timeWindow) {
  const from = timeWindow?.from ?? DEFAULT_TIME_WINDOW.from;
  const to = timeWindow?.to ?? DEFAULT_TIME_WINDOW.to;
  const fmt = (v) => (v === 'cytd' ? 'CYTD' : String(v));
  return `${fmt(from)}–${fmt(to)}`;
}

// ─── Abstract ─────────────────────────────────────────────────────────────────

export function reconstructAbstract(abstractInvertedIndex) {
  if (!abstractInvertedIndex || typeof abstractInvertedIndex !== 'object') return '';
  const words = [];
  for (const [word, positions] of Object.entries(abstractInvertedIndex)) {
    for (const pos of positions) words[pos] = word;
  }
  return words.filter(w => w !== undefined).join(' ');
}

export function matchedTitlePhrases(title, phrases) {
  const lower = (title ?? '').toLowerCase();
  return phrases.filter(p => lower.includes(p.toLowerCase()));
}

/**
 * Selected institution IDs that appear on a work's authorship institutions
 * (exact id match, or selected id present in institution.lineage).
 */
/** True if an authorship institution list intersects the selected institution set (id or lineage). */
export function authorshipMatchesSelected(authorship, selectedSet) {
  for (const inst of authorship.institutions ?? []) {
    const id = bareId(inst.id);
    if (selectedSet.has(id)) return true;
    for (const lin of inst.lineage ?? []) {
      if (selectedSet.has(bareId(lin))) return true;
    }
  }
  return false;
}

export function matchedSelectedInstitutions(work, selectedInstitutions) {
  if (!selectedInstitutions?.length) return [];
  const selected = selectedInstitutions.map(i => bareId(i.id || i.openalexId));
  const selectedSet = new Set(selected);
  const hits = new Set();

  for (const authorship of work.authorships ?? []) {
    for (const inst of authorship.institutions ?? []) {
      const id = bareId(inst.id);
      if (selectedSet.has(id)) hits.add(id);
      for (const lin of inst.lineage ?? []) {
        const lid = bareId(lin);
        if (selectedSet.has(lid)) hits.add(lid);
      }
    }
  }

  return selectedInstitutions.filter(i => hits.has(bareId(i.id || i.openalexId)));
}

/**
 * Authors affiliated (on the paper) with selected institutions/consortium.
 * Aggregated from the fetched works set only.
 */
export function aggregateAffiliatedAuthors(works, selectedInstitutions) {
  const selectedSet = new Set(
    (selectedInstitutions || []).map(i => bareId(i.id || i.openalexId)).filter(Boolean)
  );
  const byId = new Map();

  for (const work of works ?? []) {
    const journal = work.primary_location?.source?.display_name || null;
    for (const authorship of work.authorships ?? []) {
      const authorId = authorship.author?.id;
      if (!authorId || !authorshipMatchesSelected(authorship, selectedSet)) continue;

      const aid = bareId(authorId);
      if (!byId.has(aid)) {
        byId.set(aid, {
          id: authorId,
          displayName: authorship.author?.display_name || aid,
          worksCount: 0,
          articles: [],
          institutions: new Set(),
          matchedInstitutionIds: new Set(),
          hasCorresponding: false,
          enriched: null,
        });
      }
      const entry = byId.get(aid);
      const isCorresponding = authorship.is_corresponding === true;
      const matchedIds = [];
      for (const sel of selectedSet) {
        if (authorshipMatchesSelected(authorship, new Set([sel]))) {
          matchedIds.push(sel);
          entry.matchedInstitutionIds.add(sel);
        }
      }
      if (isCorresponding) entry.hasCorresponding = true;
      for (const inst of authorship.institutions ?? []) {
        if (inst.display_name) entry.institutions.add(inst.display_name);
      }
      if (authorship.author?.display_name) {
        entry.displayName = authorship.author.display_name;
      }

      const existing = entry.articles.find(a => a.id === work.id);
      if (existing) {
        for (const mid of matchedIds) {
          if (!existing.matchedInstitutionIds.includes(mid)) {
            existing.matchedInstitutionIds.push(mid);
          }
        }
        if (isCorresponding) existing.isCorresponding = true;
        continue;
      }

      entry.articles.push({
        id: work.id,
        title: work.display_name || null,
        doi: work.doi || null,
        journal,
        year: work.publication_year || null,
        publicationDate: work.publication_date || null,
        isCorresponding,
        matchedInstitutionIds: matchedIds,
      });
      entry.worksCount = entry.articles.length;
    }
  }

  for (const entry of byId.values()) {
    entry.articles.sort((a, b) =>
      String(b.publicationDate || b.year || '').localeCompare(String(a.publicationDate || a.year || ''))
    );
  }

  return [...byId.values()].sort((a, b) => b.worksCount - a.worksCount);
}

export function filterCorrespondingAuthors(authors) {
  return authors.filter(a => a.hasCorresponding);
}

/** Share of fetched works that have at least one authorship with is_corresponding true. */
export function correspondingCoverage(works) {
  const list = works ?? [];
  if (!list.length) return { totalWorks: 0, withCorresponding: 0, rate: 1 };
  let withCorresponding = 0;
  for (const work of list) {
    if ((work.authorships ?? []).some(a => a.is_corresponding === true)) {
      withCorresponding += 1;
    }
  }
  return {
    totalWorks: list.length,
    withCorresponding,
    rate: withCorresponding / list.length,
  };
}

/**
 * Roll up affiliated authors into selected-institution output stats
 * (publication-time affiliation on papers in the fetched set).
 *
 * @param {object[]} authors  from aggregateAffiliatedAuthors (optionally corr-filtered)
 * @param {object[]} selectedInstitutions
 */
export function computeInstitutionOutput(authors, selectedInstitutions) {
  const rows = (selectedInstitutions || []).map(inst => {
    const id = bareId(inst.id || inst.openalexId);
    return {
      id,
      displayName: inst.display_name || inst.displayName || id,
      ror: inst.ror || null,
      countryCode: inst.country_code || inst.countryCode || null,
      authors: 0,
      articles: 0,
      totalCitations: 0,
      _articleIds: new Set(),
    };
  });
  const byId = new Map(rows.map(r => [r.id, r]));

  for (const author of authors ?? []) {
    const matched = author.matchedInstitutionIds
      ? [...author.matchedInstitutionIds]
      : [];
    if (!matched.length) continue;

    const cites = author.enriched?.cited_by_count || 0;
    const seenForAuthor = new Set();

    for (const mid of matched) {
      const row = byId.get(mid);
      if (!row || seenForAuthor.has(mid)) continue;
      seenForAuthor.add(mid);
      row.authors += 1;
      row.totalCitations += cites;
    }

    for (const art of author.articles || []) {
      const artIds = art.matchedInstitutionIds || matched;
      for (const mid of artIds) {
        const row = byId.get(mid);
        if (!row) continue;
        if (!row._articleIds.has(art.id)) {
          row._articleIds.add(art.id);
          row.articles += 1;
        }
      }
    }
  }

  return rows
    .map(({ _articleIds, ...rest }) => rest)
    .sort((a, b) => b.authors - a.authors || b.articles - a.articles);
}

export function exportInstitutionsCsv(institutions) {
  const headers = [
    'Rank', 'Institution', 'OpenAlex ID', 'ROR', 'Country',
    'Authors', 'Articles', 'Total Career Citations',
  ];
  const rows = institutions.map((inst, i) => [
    i + 1,
    inst.displayName,
    inst.id,
    shortRor(inst.ror) || inst.ror || '',
    inst.countryCode || '',
    inst.authors,
    inst.articles,
    inst.totalCitations,
  ].map(escapeCsv));
  return [headers.map(escapeCsv), ...rows].map(r => r.join(',')).join('\n');
}

export function exportAuthorsAnalysisCsv(authors) {
  const headers = [
    'type', 'Rank', 'Name', 'Institution', 'Articles',
    'Career Citations', 'ORCID', 'OpenAlex ID', 'most_recent_doi', 'notes',
  ];

  const rows = authors.map((author, i) => {
    const mostRecent = author.articles.find(a => a.doi) || author.articles[0];
    let doi = mostRecent?.doi || '';
    if (doi && !doi.startsWith('http')) doi = `https://doi.org/${doi.replace(/^https?:\/\/doi\.org\//i, '')}`;
    const orcid = author.enriched?.orcid
      ? String(author.enriched.orcid).replace(/^https?:\/\/orcid\.org\//i, '')
      : '';

    return [
      'author',
      i + 1,
      author.enriched?.display_name || author.displayName,
      [...author.institutions].join('; '),
      author.worksCount,
      author.enriched?.cited_by_count ?? '',
      orcid,
      bareId(author.id),
      doi,
      'geo-informant authors',
    ].map(escapeCsv);
  });

  return [headers.map(escapeCsv), ...rows].map(r => r.join(',')).join('\n');
}

export function parsePastedNames(text) {
  return text
    .split(/[\n,;]+/)
    .map(s => s.trim())
    .filter(Boolean);
}

// ─── CSV ──────────────────────────────────────────────────────────────────────

function escapeCsv(value) {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadCsv(filename, text) {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportResultsCsv(works, selectedInstitutions = []) {
  const headers = [
    'openalex_id', 'title', 'authors', 'first_author_institution',
    'journal', 'publication_date', 'primary_topic', 'subfield',
    'field', 'citation_count', 'doi', 'landing_page_url',
    'matched_institutions', 'notes',
  ];

  const rows = works.map(work => {
    const authorNames = (work.authorships ?? [])
      .map(a => a.author?.display_name)
      .filter(Boolean)
      .join('; ');
    const firstInst = work.authorships?.[0]?.institutions?.[0]?.display_name ?? '';
    const matched = matchedSelectedInstitutions(work, selectedInstitutions)
      .map(i => i.display_name || i.displayName)
      .join('; ');

    return [
      bareId(work.id) ?? '',
      work.display_name ?? '',
      authorNames,
      firstInst,
      work.primary_location?.source?.display_name ?? '',
      work.publication_date ?? '',
      work.primary_topic?.display_name ?? '',
      work.primary_topic?.subfield?.display_name ?? '',
      work.primary_topic?.field?.display_name ?? '',
      work.cited_by_count ?? '',
      work.doi ?? '',
      work.primary_location?.landing_page_url ?? '',
      matched,
      '',
    ].map(escapeCsv);
  });

  return [headers.map(escapeCsv), ...rows].map(r => r.join(',')).join('\n');
}

export function exportSharedSchemaCsv(works) {
  const headers = ['type', 'openalex_id', 'display_name', 'notes', 'orcid'];
  const seen = new Set();
  const rows = [];

  for (const work of works) {
    const firstAuthor = work.authorships?.[0];
    const authorId = firstAuthor?.author?.id;
    if (!authorId || seen.has(authorId)) continue;
    seen.add(authorId);
    rows.push([
      'author',
      bareId(authorId),
      firstAuthor.author?.display_name ?? '',
      'geo-informant export',
      firstAuthor.author?.orcid
        ? String(firstAuthor.author.orcid).replace(/^https?:\/\/orcid\.org\//i, '')
        : '',
    ].map(escapeCsv));
  }

  return [headers.map(escapeCsv), ...rows].map(r => r.join(',')).join('\n');
}
