import React, { useEffect, useMemo, useState } from 'react';
import { COLORS, FONTS, RESULTS_CAP, ghostBtn } from '../constants.js';
import {
  downloadCsv,
  exportResultsCsv,
  exportSharedSchemaCsv,
  reconstructAbstract,
  matchedTitlePhrases,
  matchedSelectedInstitutions,
  bareId,
  shortRor,
} from '../utils.js';

function ArticleDetail({ work, titlePhrases, selectedInstitutions }) {
  const [showAbstract, setShowAbstract] = useState(false);
  const authors = work.authorships ?? [];
  const topicPath = [
    work.primary_topic?.field?.display_name,
    work.primary_topic?.subfield?.display_name,
    work.primary_topic?.display_name,
  ].filter(Boolean).join(' › ');
  const phraseHits = matchedTitlePhrases(work.display_name, titlePhrases);
  const instHits = matchedSelectedInstitutions(work, selectedInstitutions);
  const abstract = reconstructAbstract(work.abstract_inverted_index);
  const doi = work.doi
    ? String(work.doi).replace(/^https?:\/\/doi\.org\//i, '')
    : null;

  return (
    <div className="geo-detail">
      <div style={{ marginBottom: 10 }}>
        <div style={{
          fontSize: 10,
          color: COLORS.textMuted,
          textTransform: 'uppercase',
          letterSpacing: '0.08em',
          marginBottom: 4,
        }}>
          Authors
        </div>
        <ul style={{ paddingLeft: 16, margin: 0 }}>
          {authors.map((a, i) => (
            <li key={a.author?.id || i} style={{ color: COLORS.textSecondary }}>
              {a.author?.display_name || '—'}
              {a.is_corresponding ? ' ★' : ''}
              {a.institutions?.[0]?.display_name
                ? ` · ${a.institutions.map(x => x.display_name).filter(Boolean).join('; ')}`
                : ''}
            </li>
          ))}
        </ul>
      </div>

      {topicPath && (
        <div style={{ marginBottom: 8, color: COLORS.textSecondary }}>
          <span style={{ color: COLORS.textMuted }}>Topic · </span>{topicPath}
        </div>
      )}

      {(phraseHits.length > 0 || instHits.length > 0) && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 8 }}>
          {phraseHits.map(p => (
            <span key={p} style={{
              fontSize: 10,
              padding: '2px 8px',
              borderRadius: 10,
              background: `${COLORS.amber}18`,
              border: `1px solid ${COLORS.amber}40`,
              color: COLORS.amberLight,
            }}>
              Title: {p}
            </span>
          ))}
          {instHits.map(i => (
            <span key={i.id || i.openalexId} style={{
              fontSize: 10,
              padding: '2px 8px',
              borderRadius: 10,
              background: `${COLORS.green}18`,
              border: `1px solid ${COLORS.green}40`,
              color: COLORS.green,
            }}>
              {i.display_name || i.displayName}
              {shortRor(i.ror) ? ` · ${shortRor(i.ror)}` : ''}
            </span>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: abstract ? 8 : 0 }}>
        {doi && (
          <a href={`https://doi.org/${doi}`} target="_blank" rel="noreferrer" style={{ color: COLORS.blueLight }}>
            DOI {doi}
          </a>
        )}
        <a
          href={`https://openalex.org/${bareId(work.id)}`}
          target="_blank"
          rel="noreferrer"
          style={{ color: COLORS.blueLight }}
        >
          OpenAlex {bareId(work.id)}
        </a>
        {work.primary_location?.landing_page_url && (
          <a
            href={work.primary_location.landing_page_url}
            target="_blank"
            rel="noreferrer"
            style={{ color: COLORS.blueLight }}
          >
            Landing page
          </a>
        )}
      </div>

      {abstract && (
        <div>
          <button
            type="button"
            onClick={() => setShowAbstract(s => !s)}
            style={{
              background: 'none',
              border: 'none',
              color: COLORS.blueLight,
              cursor: 'pointer',
              fontSize: 11,
              fontFamily: FONTS.sans,
              padding: 0,
            }}
          >
            {showAbstract ? 'Hide abstract' : 'Show abstract'}
          </button>
          {showAbstract && (
            <p style={{ marginTop: 6, color: COLORS.textSecondary }}>{abstract}</p>
          )}
        </div>
      )}
    </div>
  );
}

export default function ResultList({
  works,
  totalCount,
  selectedInstitutions,
  titlePhrases,
  phase,
  warning,
  error,
}) {
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [sortBy, setSortBy] = useState('newest');
  const [expandedId, setExpandedId] = useState(null);

  useEffect(() => {
    setSelectedIds(new Set());
    setExpandedId(null);
  }, [works]);

  const sorted = useMemo(() => {
    const list = [...works];
    if (sortBy === 'citations') {
      list.sort((a, b) => (b.cited_by_count || 0) - (a.cited_by_count || 0));
    } else {
      list.sort((a, b) => String(b.publication_date || '').localeCompare(String(a.publication_date || '')));
    }
    return list;
  }, [works, sortBy]);

  function toggle(id) {
    setSelectedIds(prev => {
      const n = new Set(prev);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  }

  function exportSelected() {
    const selected = works.filter(w => selectedIds.has(w.id));
    if (!selected.length) return;
    downloadCsv('geo-informant-results.csv', exportResultsCsv(selected, selectedInstitutions));
    downloadCsv('geo-informant-authors.csv', exportSharedSchemaCsv(selected));
  }

  if (phase === 'idle' && !works.length && !error) {
    return (
      <div style={{
        padding: 40,
        textAlign: 'center',
        color: COLORS.textMuted,
        fontFamily: FONTS.sans,
        fontSize: 13,
        lineHeight: 1.5,
        border: `1px dashed ${COLORS.border2}`,
        borderRadius: 10,
      }}>
        Select a consortium or institutions, optionally refine by topic, title, or journal, then search.
      </div>
    );
  }

  return (
    <div>
      <div className="geo-results-hdr">
        <span style={{ fontSize: 12, color: COLORS.textSecondary, fontFamily: FONTS.sans }}>
          {works.length.toLocaleString()} shown
          {totalCount != null ? ` of ~${totalCount.toLocaleString()}` : ''}
          {totalCount > RESULTS_CAP ? ` (capped at ${RESULTS_CAP})` : ''}
        </span>

        <select
          className="geo-select"
          value={sortBy}
          onChange={e => setSortBy(e.target.value)}
          style={{ padding: '4px 8px', marginLeft: 'auto' }}
        >
          <option value="newest">Newest</option>
          <option value="citations">Most cited</option>
        </select>

        <button type="button" onClick={() => setSelectedIds(new Set(works.map(w => w.id)))} style={{ ...ghostBtn, padding: '4px 10px', fontSize: 11 }}>
          Select all
        </button>
        <button type="button" onClick={() => setSelectedIds(new Set())} style={{ ...ghostBtn, padding: '4px 10px', fontSize: 11 }}>
          Clear
        </button>
        <button
          type="button"
          onClick={exportSelected}
          disabled={!selectedIds.size}
          style={{
            ...ghostBtn,
            padding: '4px 10px',
            fontSize: 11,
            color: selectedIds.size ? COLORS.blueLight : COLORS.textMuted,
            borderColor: selectedIds.size ? `${COLORS.blue}55` : COLORS.border2,
            cursor: selectedIds.size ? 'pointer' : 'not-allowed',
          }}
        >
          Export CSV ({selectedIds.size})
        </button>
      </div>

      {warning && (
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
          {warning}
        </div>
      )}

      {error && (
        <div style={{
          padding: '8px 12px',
          marginBottom: 10,
          background: `${COLORS.red}15`,
          color: COLORS.red,
          fontSize: 12,
          fontFamily: FONTS.sans,
          borderRadius: 8,
          border: `1px solid ${COLORS.red}33`,
        }}>
          {error}
        </div>
      )}

      {!sorted.length && phase === 'done' && !error ? (
        <div style={{
          padding: 32,
          textAlign: 'center',
          color: COLORS.textMuted,
          fontSize: 13,
          fontFamily: FONTS.sans,
        }}>
          No articles matched. Try a broader year window or fewer filters.
        </div>
      ) : (
        <div className="geo-tbl-wrap">
          <table className="geo-table">
            <thead>
              <tr>
                <th className="c" style={{ width: 36 }} />
                <th className="r" style={{ width: 40 }}>#</th>
                <th>Title</th>
                <th>Journal</th>
                <th style={{ width: 100 }}>Date</th>
                <th className="r" style={{ width: 72 }}>Cites</th>
                <th>Matched inst.</th>
                <th className="c" style={{ width: 40 }} />
              </tr>
            </thead>
            <tbody>
              {sorted.map((work, index) => {
                const expanded = expandedId === work.id;
                const doi = work.doi
                  ? String(work.doi).replace(/^https?:\/\/doi\.org\//i, '')
                  : null;
                const landing = work.primary_location?.landing_page_url
                  || (doi ? `https://doi.org/${doi}` : null)
                  || work.id;
                const journal = work.primary_location?.source?.display_name || '—';
                const instHits = matchedSelectedInstitutions(work, selectedInstitutions);

                return (
                  <React.Fragment key={work.id}>
                    <tr className={expanded ? 'geo-expanded' : undefined}>
                      <td className="c">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(work.id)}
                          onChange={() => toggle(work.id)}
                          style={{ accentColor: COLORS.blue }}
                        />
                      </td>
                      <td className="r" style={{ color: COLORS.textMuted }}>{index + 1}</td>
                      <td>
                        <a
                          href={landing}
                          target="_blank"
                          rel="noreferrer"
                          style={{ color: COLORS.textPrimary, fontWeight: 500 }}
                        >
                          {work.display_name || 'Untitled'}
                        </a>
                      </td>
                      <td style={{ color: COLORS.textSecondary, maxWidth: 180 }}>
                        <span style={{
                          display: 'block',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}>
                          {journal}
                        </span>
                      </td>
                      <td style={{ color: COLORS.textSecondary, whiteSpace: 'nowrap' }}>
                        {work.publication_date || work.publication_year || '—'}
                      </td>
                      <td className="r" style={{ color: COLORS.textSecondary }}>
                        {(work.cited_by_count ?? 0).toLocaleString()}
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                          {instHits.slice(0, 2).map(i => (
                            <span key={i.id || i.openalexId} style={{
                              fontSize: 10,
                              padding: '1px 6px',
                              borderRadius: 8,
                              background: `${COLORS.green}15`,
                              color: COLORS.green,
                              maxWidth: 140,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}>
                              {i.display_name || i.displayName}
                            </span>
                          ))}
                          {instHits.length > 2 && (
                            <span style={{ fontSize: 10, color: COLORS.textMuted }}>
                              +{instHits.length - 2}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="c">
                        <button
                          type="button"
                          onClick={() => setExpandedId(expanded ? null : work.id)}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: COLORS.textMuted,
                            cursor: 'pointer',
                            fontSize: 11,
                          }}
                          aria-label={expanded ? 'Collapse' : 'Expand'}
                        >
                          {expanded ? '▲' : '▼'}
                        </button>
                      </td>
                    </tr>
                    {expanded && (
                      <tr>
                        <td colSpan={8} style={{ padding: 0, borderBottom: 'none' }}>
                          <ArticleDetail
                            work={work}
                            titlePhrases={titlePhrases}
                            selectedInstitutions={selectedInstitutions}
                          />
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
