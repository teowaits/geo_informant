import React, { useEffect, useMemo, useState } from 'react';
import { COLORS, FONTS, ghostBtn, RESULTS_CAP } from '../constants.js';
import {
  aggregateAffiliatedAuthors,
  filterCorrespondingAuthors,
  correspondingCoverage,
  downloadCsv,
  exportAuthorsPack,
} from '../utils.js';
import { enrichAuthors } from '../api.js';
import AuthorRow from './AuthorRow.jsx';

const CORR_COVERAGE_WARN = 0.4;

export default function AuthorsView({
  works,
  selectedInstitutions,
  totalCount,
}) {
  const [corrOnly, setCorrOnly] = useState(false);
  const [sortBy, setSortBy] = useState('articles');
  const [authors, setAuthors] = useState([]);
  const [enriching, setEnriching] = useState(false);
  const [visible, setVisible] = useState(50);

  const baseAuthors = useMemo(
    () => aggregateAffiliatedAuthors(works, selectedInstitutions),
    [works, selectedInstitutions]
  );

  const coverage = useMemo(() => correspondingCoverage(works), [works]);

  useEffect(() => {
    let cancelled = false;
    const pool = corrOnly ? filterCorrespondingAuthors(baseAuthors) : baseAuthors;

    setAuthors(pool.map(a => ({ ...a, enriched: null })));
    setVisible(50);
    setEnriching(true);

    (async () => {
      try {
        const enriched = await enrichAuthors(pool, { limit: 200 });
        if (!cancelled) setAuthors(enriched);
      } catch {
        /* keep unenriched */
      } finally {
        if (!cancelled) setEnriching(false);
      }
    })();

    return () => { cancelled = true; };
  }, [baseAuthors, corrOnly]);

  const sorted = useMemo(() => {
    const list = [...authors];
    if (sortBy === 'citations') {
      list.sort((a, b) => (b.enriched?.cited_by_count || 0) - (a.enriched?.cited_by_count || 0));
    } else {
      list.sort((a, b) => b.worksCount - a.worksCount);
    }
    return list;
  }, [authors, sortBy]);

  const shown = sorted.slice(0, visible);

  return (
    <div>
      <div className="geo-results-hdr">
        <span style={{ fontSize: 12, color: COLORS.textSecondary, fontFamily: FONTS.sans }}>
          {sorted.length.toLocaleString()} affiliated authors
          {enriching ? ' · enriching…' : ''}
        </span>

        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            fontSize: 11,
            color: COLORS.textSecondary,
            cursor: 'pointer',
            padding: '5px 10px',
            borderRadius: 6,
            border: `1px solid ${corrOnly ? `${COLORS.amber}66` : COLORS.border2}`,
            background: corrOnly ? 'rgba(246,173,85,0.08)' : 'transparent',
            marginLeft: 'auto',
          }}
          title="Keep authors flagged corresponding on at least one of their matched articles"
        >
          <input
            type="checkbox"
            checked={corrOnly}
            onChange={e => setCorrOnly(e.target.checked)}
            style={{ accentColor: COLORS.amber }}
          />
          <span style={{
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            color: corrOnly ? COLORS.amberLight : undefined,
          }}>
            Corresponding only
          </span>
        </label>

        <select
          className="geo-select"
          value={sortBy}
          onChange={e => setSortBy(e.target.value)}
          style={{ padding: '4px 8px' }}
        >
          <option value="articles">Articles in set</option>
          <option value="citations">Career citations</option>
        </select>

        <button
          type="button"
          onClick={() => {
            const { authorsCsv, authorPapersCsv, papersCsv } = exportAuthorsPack(sorted, works);
            downloadCsv('geo-informant-authors.csv', authorsCsv);
            // Stagger to avoid browser multi-download blocking
            setTimeout(() => downloadCsv('geo-informant-author_papers.csv', authorPapersCsv), 200);
            setTimeout(() => downloadCsv('geo-informant-papers.csv', papersCsv), 400);
          }}
          disabled={!sorted.length}
          style={{
            ...ghostBtn,
            padding: '4px 10px',
            fontSize: 11,
            color: sorted.length ? COLORS.blueLight : COLORS.textMuted,
            borderColor: sorted.length ? `${COLORS.blue}55` : COLORS.border2,
          }}
        >
          Export authors CSV
        </button>
      </div>

      <p style={{
        fontSize: 11,
        color: COLORS.textMuted,
        fontFamily: FONTS.sans,
        marginBottom: 10,
        lineHeight: 1.45,
      }}>
        Authors are those affiliated with a selected institution/consortium on a paper in the
        fetched article set ({works.length}
        {totalCount != null && totalCount > RESULTS_CAP
          ? ` of ~${totalCount.toLocaleString()} matches — newest ${RESULTS_CAP}`
          : ''}
        ). Coauthors without a selected affiliation are excluded.
        {' '}
        <strong style={{ color: COLORS.textSecondary, fontWeight: 600 }}>Corresponding only</strong> keeps
        authors who are corresponding authors on at least one of their articles in this set; expanding
        a row still lists all of that author&apos;s matched papers (not only the corresponding ones).
      </p>

      {coverage.totalWorks > 0 && coverage.rate < CORR_COVERAGE_WARN && (
        <div style={{
          padding: '8px 12px',
          marginBottom: 10,
          background: `${COLORS.amber}15`,
          color: COLORS.amberLight,
          fontSize: 12,
          fontFamily: FONTS.sans,
          borderRadius: 8,
          border: `1px solid ${COLORS.amber}33`,
        }}>
          Corresponding-author metadata is present on only{' '}
          {Math.round(coverage.rate * 100)}% of fetched articles
          ({coverage.withCorresponding}/{coverage.totalWorks}).
          The “Corresponding only” filter may under-count.
        </div>
      )}

      {!sorted.length ? (
        <div style={{
          padding: 32,
          textAlign: 'center',
          color: COLORS.textMuted,
          fontSize: 13,
        }}>
          No affiliated authors in this result set
          {corrOnly ? ' with corresponding-author flags' : ''}.
        </div>
      ) : (
        <>
          <div style={{
            display: 'grid',
            gridTemplateColumns: '40px 1fr 72px 100px 28px',
            gap: 8,
            padding: '8px 14px',
            fontSize: 10,
            fontWeight: 600,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            color: COLORS.textMuted,
            borderBottom: `1px solid ${COLORS.border}`,
            background: COLORS.surface2,
            borderRadius: '10px 10px 0 0',
          }}>
            <div style={{ textAlign: 'center' }}>#</div>
            <div>Author · Institution</div>
            <div style={{ textAlign: 'center' }}>Articles</div>
            <div style={{ textAlign: 'center' }}>Citations</div>
            <div />
          </div>
          <div style={{
            border: `1px solid ${COLORS.border}`,
            borderTop: 'none',
            borderRadius: '0 0 10px 10px',
            overflow: 'hidden',
          }}>
            {shown.map((author, i) => (
              <AuthorRow key={bareKey(author.id)} author={author} index={i} />
            ))}
          </div>
          {visible < sorted.length && (
            <button
              type="button"
              onClick={() => setVisible(v => v + 50)}
              style={{
                ...ghostBtn,
                marginTop: 12,
                width: '100%',
                color: COLORS.blueLight,
                borderColor: `${COLORS.blue}44`,
              }}
            >
              Show more ({sorted.length - visible} remaining)
            </button>
          )}
        </>
      )}
    </div>
  );
}

function bareKey(id) {
  return String(id || '').replace(/^https?:\/\/openalex\.org\//i, '');
}
