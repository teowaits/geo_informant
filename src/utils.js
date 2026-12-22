import {
  CURRENT_YEAR,
  DEFAULT_TIME_WINDOW,
  MAX_TITLE_PHRASES,
  MAX_TITLE_PHRASE_LENGTH,
  MAX_AUTHOR_PAPERS_EXPORT,
} from './constants.js';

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

/**
 * Strips characters that break OpenAlex filter-string parsing when embedded
 * in a title.search phrase: comma, colon, pipe, parentheses, and straight quotes.
 */
export function sanitizeTitlePhrase(phrase) {
  return String(phrase ?? '').replace(/[,:|()"]/g, '').trim();
}

/** Normalised DOI: lower case, no URL prefix. */
export function normalizeDoi(doi) {
  if (!doi) return '';
  return String(doi)
    .replace(/^https?:\/\/doi\.org\//i, '')
    .trim()
    .toLowerCase();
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

/** Plain-text abstract with internal line breaks collapsed to spaces. */
export function abstractPlainText(abstractInvertedIndex) {
  return reconstructAbstract(abstractInvertedIndex).replace(/\r\n|\r|\n/g, ' ').trim();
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

      const affiliations = (authorship.institutions ?? []).map(inst => ({
        name: inst.display_name || '',
        ror: shortRor(inst.ror) || '',
        countryCode: inst.country_code || '',
      }));
      const authorPosition = authorship.author_position || '';

      entry.articles.push({
        id: work.id,
        title: work.display_name || null,
        doi: work.doi || null,
        journal,
        year: work.publication_year || null,
        publicationDate: work.publication_date || null,
        isCorresponding,
        authorPosition,
        affiliations,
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
    emptyCell(inst.displayName),
    emptyCell(inst.id),
    emptyCell(shortRor(inst.ror) || inst.ror),
    emptyCell(inst.countryCode),
    inst.authors,
    inst.articles,
    inst.totalCitations,
  ]);
  return toCsv(headers, rows);
}

/**
 * Authors-tab export pack: authors.csv + author_papers.csv + papers.csv.
 * @param {object[]} authors  sorted affiliated authors (enriched)
 * @param {object[]} works    full OpenAlex works from the result set
 * @returns {{ authorsCsv: string, authorPapersCsv: string, papersCsv: string }}
 */
export function exportAuthorsPack(authors, works = []) {
  const worksById = new Map((works || []).map(w => [bareId(w.id), w]));
  const authorRows = [];
  const paperJoinRows = [];
  const paperDois = new Map(); // doi → work

  authors.forEach((author, i) => {
    const rank = i + 1;
    const lastKnown = author.enriched?.last_known_institutions?.[0];
    const institutionName = lastKnown?.display_name
      || [...(author.institutions || [])].join('; ')
      || '';
    const institutionRor = shortRor(lastKnown?.ror) || '';
    const institutionCountry = (
      lastKnown?.country_code
      || author.articles?.[0]?.affiliations?.find(a => a.countryCode)?.countryCode
      || ''
    ).toUpperCase();
    const authorKey = makeAuthorKey(institutionCountry, rank);
    const orcid = author.enriched?.orcid
      ? String(author.enriched.orcid).replace(/^https?:\/\/orcid\.org\//i, '')
      : '';

    authorRows.push([
      authorKey,
      'author',
      rank,
      emptyCell(author.enriched?.display_name || author.displayName),
      '', // Email — filled downstream
      emptyCell(institutionName),
      author.worksCount ?? '',
      author.enriched?.cited_by_count ?? '',
      emptyCell(orcid),
      emptyCell(bareId(author.id)),
      '', // notes
      emptyCell(institutionRor),
      emptyCell(institutionCountry),
      '', // target_call — optional, filled by editor
    ]);

    const candidatePapers = (author.articles || [])
      .filter(a => normalizeDoi(a.doi))
      .slice(0, MAX_AUTHOR_PAPERS_EXPORT);

    for (const art of candidatePapers) {
      const doi = normalizeDoi(art.doi);
      const work = worksById.get(bareId(art.id));
      if (work && !paperDois.has(doi)) paperDois.set(doi, work);

      const affiliations = (art.affiliations || [])
        .map(a => [a.name || '', a.ror || '', a.countryCode || ''].join('|'))
        .join(';');

      paperJoinRows.push([
        authorKey,
        doi,
        emptyCell(art.authorPosition),
        art.isCorresponding === true ? 'true' : 'false',
        emptyCell(affiliations),
      ]);
    }
  });

  const authorsCsv = toCsv(
    [
      'author_key', 'type', 'Rank', 'Name', 'Email', 'Institution', 'Articles',
      'Career Citations', 'ORCID', 'OpenAlex ID', 'notes',
      'institution_ror', 'institution_country', 'target_call',
    ],
    authorRows
  );

  const authorPapersCsv = toCsv(
    ['author_key', 'doi', 'author_position', 'is_corresponding', 'affiliations_on_paper'],
    paperJoinRows
  );

  const paperRows = [...paperDois.entries()].map(([doi, work]) => paperExportRow(doi, work));
  const papersCsv = toCsv(
    [
      'doi', 'openalex_work_id', 'title', 'publication_date', 'year', 'type',
      'journal', 'source_type', 'issn',
      'primary_topic', 'primary_subfield', 'primary_field', 'primary_domain',
      'other_topics', 'keywords', 'abstract', 'author_openalex_ids',
    ],
    paperRows
  );

  return { authorsCsv, authorPapersCsv, papersCsv };
}

function makeAuthorKey(countryCode, rank) {
  const cc = (countryCode && /^[A-Za-z]{2}$/.test(countryCode))
    ? countryCode.toUpperCase()
    : 'XX';
  return `${cc}-${String(rank).padStart(3, '0')}`;
}

function paperExportRow(doi, work) {
  const source = work.primary_location?.source;
  const primary = work.primary_topic;
  const primaryId = bareId(primary?.id);
  const otherTopics = (work.topics ?? [])
    .filter(t => bareId(t.id) !== primaryId)
    .slice(0, 3)
    .map(t => [
      t.display_name || '',
      t.subfield?.display_name || '',
      t.field?.display_name || '',
    ].join('|'))
    .join(';');
  const keywords = (work.keywords ?? [])
    .map(k => k.display_name)
    .filter(Boolean)
    .join(';');
  const authorIds = (work.authorships ?? [])
    .map(a => bareId(a.author?.id))
    .filter(Boolean)
    .join(';');

  return [
    doi,
    emptyCell(bareId(work.id)),
    emptyCell(work.display_name),
    emptyCell(work.publication_date),
    work.publication_year ?? '',
    emptyCell(work.type),
    emptyCell(source?.display_name),
    emptyCell(source?.type),
    emptyCell(source?.issn_l || (Array.isArray(source?.issn) ? source.issn[0] : source?.issn)),
    emptyCell(primary?.display_name),
    emptyCell(primary?.subfield?.display_name),
    emptyCell(primary?.field?.display_name),
    emptyCell(primary?.domain?.display_name),
    emptyCell(otherTopics),
    emptyCell(keywords),
    emptyCell(abstractPlainText(work.abstract_inverted_index)),
    emptyCell(authorIds),
  ];
}

export function parsePastedNames(text) {
  return text
    .split(/[\n,;]+/)
    .map(s => s.trim())
    .filter(Boolean);
}

// ─── Phrase-list parsing ──────────────────────────────────────────────────────

/**
 * Parses a title-phrase list from plain text or CSV.
 * @param {string} text
 * @param {string} [fileName='list.txt']
 * @returns {{ phrases: string[], notices: string[] }}
 */
export function parsePhraseList(text, fileName = 'list.txt') {
  const notices = [];
  let raw = String(text ?? '');
  if (raw.charCodeAt(0) === 0xfeff) raw = raw.slice(1);

  const isCsv = /\.csv$/i.test(fileName);
  const candidates = [];

  if (isCsv) {
    const lines = raw.split(/\r?\n/).filter(line => line.trim().length > 0);
    if (lines.length === 0) return { phrases: [], notices };
    let start = 0;
    const firstCell = parseCsvLine(lines[0])[0]?.trim().toLowerCase() ?? '';
    if (firstCell === 'phrase' || firstCell === 'phrases' || firstCell === 'title phrase') {
      start = 1;
    }
    for (let i = start; i < lines.length; i++) {
      candidates.push(parseCsvLine(lines[i])[0] ?? '');
    }
  } else {
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      candidates.push(trimmed);
    }
  }

  let modifiedCount = 0;
  let tooLongCount = 0;
  const sanitized = [];
  for (const rawPhrase of candidates) {
    const cleaned = sanitizeTitlePhrase(rawPhrase);
    if (!cleaned) continue;
    if (cleaned.length > MAX_TITLE_PHRASE_LENGTH) {
      tooLongCount++;
      continue;
    }
    if (cleaned !== String(rawPhrase ?? '').trim()) modifiedCount++;
    sanitized.push(cleaned);
  }

  if (modifiedCount > 0) {
    notices.push(
      `${modifiedCount} phrase${modifiedCount !== 1 ? 's were' : ' was'} modified ` +
      `(removed commas, colons, pipes, parentheses, or quotes).`
    );
  }
  if (tooLongCount > 0) {
    notices.push(
      `Skipped ${tooLongCount} phrase${tooLongCount !== 1 ? 's' : ''} longer than ` +
      `${MAX_TITLE_PHRASE_LENGTH} characters.`
    );
  }

  const seen = new Set();
  const unique = [];
  let dupCount = 0;
  for (const p of sanitized) {
    const key = p.toLowerCase();
    if (seen.has(key)) {
      dupCount++;
      continue;
    }
    seen.add(key);
    unique.push(p);
  }
  if (dupCount > 0) {
    notices.push(
      `Dropped ${dupCount} duplicate phrase${dupCount !== 1 ? 's' : ''} ` +
      `(case-insensitive).`
    );
  }

  if (unique.length > MAX_TITLE_PHRASES) {
    notices.push(
      `File has ${unique.length} phrases; loaded the first ${MAX_TITLE_PHRASES}.`
    );
    return { phrases: unique.slice(0, MAX_TITLE_PHRASES), notices };
  }

  return { phrases: unique, notices };
}

function parseCsvLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

// ─── CSV ──────────────────────────────────────────────────────────────────────

/** Empty / null / undefined → '' (never "null" or "NA"). */
function emptyCell(value) {
  if (value == null) return '';
  const str = String(value);
  if (str === 'null' || str === 'undefined' || str === 'NA') return '';
  return str;
}

/** RFC 4180: always quote; escape internal quotes by doubling. */
function escapeCsv(value) {
  const str = String(value ?? '');
  return `"${str.replace(/"/g, '""')}"`;
}

function toCsv(headers, rows) {
  return [
    headers.map(escapeCsv).join(','),
    ...rows.map(row => row.map(escapeCsv).join(',')),
  ].join('\n');
}

/** UTF-8 with BOM for Excel / Power BI. */
export function downloadCsv(filename, text) {
  const blob = new Blob([`\uFEFF${text}`], { type: 'text/csv;charset=utf-8' });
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
    'matched_institutions', 'abstract', 'notes',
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
      emptyCell(bareId(work.id)),
      emptyCell(work.display_name),
      emptyCell(authorNames),
      emptyCell(firstInst),
      emptyCell(work.primary_location?.source?.display_name),
      emptyCell(work.publication_date),
      emptyCell(work.primary_topic?.display_name),
      emptyCell(work.primary_topic?.subfield?.display_name),
      emptyCell(work.primary_topic?.field?.display_name),
      work.cited_by_count ?? '',
      emptyCell(normalizeDoi(work.doi) || work.doi),
      emptyCell(work.primary_location?.landing_page_url),
      emptyCell(matched),
      emptyCell(abstractPlainText(work.abstract_inverted_index)),
      '',
    ];
  });

  return toCsv(headers, rows);
}
