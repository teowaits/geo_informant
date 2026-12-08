import React, { useEffect, useMemo, useState } from 'react';
import { COLORS, FONTS, ghostBtn, RESULTS_CAP } from '../constants.js';
import {
  aggregateAffiliatedAuthors,
  filterCorrespondingAuthors,
  computeInstitutionOutput,
  downloadCsv,
  exportInstitutionsCsv,
  shortRor,
} from '../utils.js';
import { enrichAuthors } from '../api.js';

export default function InstitutionsView({
  works,
  selectedInstitutions,
  totalCount,
}) {
  const [corrOnly, setCorrOnly] = useState(false);
  const [sortKey, setSortKey] = useState('authors');
  const [enrichedAuthors, setEnrichedAuthors] = useState([]);
  const [enriching, setEnriching] = useState(false);

  const baseAuthors = useMemo(
    () => aggregateAffiliatedAuthors(works, selectedInstitutions),
    [works, selectedInstitutions]
  );

  useEffect(() => {
    let cancelled = false;
    const pool = corrOnly ? filterCorrespondingAuthors(baseAuthors) : baseAuthors;
    setEnrichedAuthors(pool.map(a => ({ ...a, enriched: null })));
    setEnriching(true);

    (async () => {
      try {
        const enriched = await enrichAuthors(pool, { limit: 200 });
        if (!cancelled) setEnrichedAuthors(enriched);
      } catch {
        /* keep unenriched */
      } finally {
        if (!cancelled) setEnriching(false);
      }
    })();

    return () => { cancelled = true; };
  }, [baseAuthors, corrOnly]);

  const institutions = useMemo(
    () => computeInstitutionOutput(enrichedAuthors, selectedInstitutions),
    [enrichedAuthors, selectedInstitutions]
  );

  const sorted = useMemo(() => {
    const list = [...institutions];
    if (sortKey === 'articles') return list.sort((a, b) => b.articles - a.articles || b.authors - a.authors);
    if (sortKey === 'citations') return list.sort((a, b) => b.totalCitations - a.totalCitations || b.authors - a.authors);
    return list.sort((a, b) => b.authors - a.authors || b.articles - a.articles);
  }, [institutions, sortKey]);

  const maxAuthors = sorted[0]?.authors || 1;
  const top20 = sorted.filter(i => i.authors > 0 || i.articles > 0).slice(0, 20);
  const withOutput = sorted.filter(i => i.authors > 0 || i.articles > 0);

  return (
    <div>
      <div className="geo-results-hdr">
        <span style={{ fontSize: 12, color: COLORS.textSecondary, fontFamily: FONTS.sans }}>
          {withOutput.length.toLocaleString()} institutions with output
          {selectedInstitutions.length > withOutput.length
            ? ` · ${selectedInstitutions.length - withOutput.length} with none in this set`
            : ''}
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
          title="Only count authors who are corresponding on ≥1 of their matched articles"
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

        <button
          type="button"
          onClick={() => downloadCsv('geo-informant-institutions.csv', exportInstitutionsCsv(sorted))}
          disabled={!sorted.length}
          style={{
            ...ghostBtn,
            padding: '4px 10px',
            fontSize: 11,
            color: sorted.length ? COLORS.blueLight : COLORS.textMuted,
            borderColor: sorted.length ? `${COLORS.blue}55` : COLORS.border2,
          }}
        >
          Export institutions CSV
        </button>
      </div>

      <p style={{
        fontSize: 11,
        color: COLORS.textMuted,
        fontFamily: FONTS.sans,
        marginBottom: 14,
        lineHeight: 1.45,
      }}>
        Output of each selected / consortium institution in the fetched article set ({works.length}
        {totalCount != null && totalCount > RESULTS_CAP
          ? ` of ~${totalCount.toLocaleString()} matches — newest ${RESULTS_CAP}`
          : ''}
        ), using publication-time affiliations (OpenAlex lineage). An author may count for
        more than one institution. With Corresponding only, only authors who are corresponding
        on at least one of their matched articles are included in the author counts; article
        counts still include all of those authors&apos; affiliated papers in the set.
      </p>

      {top20.length > 0 && (
        <div style={{
          background: COLORS.surface1,
          border: `1px solid ${COLORS.border}`,
          borderRadius: 10,
          padding: '16px 18px',
          marginBottom: 18,
        }}>
          <div style={{
            fontSize: 10,
            color: COLORS.textMuted,
            textTransform: 'uppercase',
            letterSpacing: '0.12em',
            marginBottom: 14,
          }}>
            Top {top20.length} by affiliated authors
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {top20.map((inst, i) => (
              <div key={inst.id} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{
                  width: 22,
                  fontSize: 10,
                  color: COLORS.textMuted,
                  textAlign: 'right',
                  flexShrink: 0,
                }}>
                  {i + 1}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{
                    fontSize: 11,
                    color: COLORS.textPrimary,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    marginBottom: 3,
                  }}>
                    {inst.displayName}
                  </div>
                  <div style={{
                    display: 'flex',
                    height: 8,
                    borderRadius: 4,
                    overflow: 'hidden',
                    background: COLORS.border2,
                  }}>
                    <div style={{
                      width: `${maxAuthors ? (inst.authors / maxAuthors) * 100 : 0}%`,
                      background: `linear-gradient(90deg, ${COLORS.blue}cc, ${COLORS.green}cc)`,
                      transition: 'width 0.4s ease',
                    }} />
                  </div>
                </div>
                <div style={{
                  fontSize: 13,
                  color: COLORS.blueLight,
                  fontWeight: 700,
                  width: 36,
                  textAlign: 'right',
                  flexShrink: 0,
                }}>
                  {inst.authors}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10, fontSize: 11 }}>
        <span style={{ color: COLORS.textMuted, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
          Sort
        </span>
        {[
          { key: 'authors', label: 'Authors' },
          { key: 'articles', label: 'Articles' },
          { key: 'citations', label: 'Citations' },
        ].map(({ key, label }) => (
          <button
            key={key}
            type="button"
            onClick={() => setSortKey(key)}
            style={{
              padding: '4px 12px',
              borderRadius: 5,
              border: `1px solid ${sortKey === key ? COLORS.border2 : COLORS.border}`,
              background: sortKey === key ? COLORS.surface2 : 'transparent',
              color: sortKey === key ? COLORS.textPrimary : COLORS.textMuted,
              cursor: 'pointer',
              fontSize: 11,
              fontFamily: FONTS.sans,
            }}
          >
            {label}
          </button>
        ))}
        <span style={{ marginLeft: 'auto', color: COLORS.textMuted }}>
          {sorted.length} institutions
        </span>
      </div>

      {!sorted.length ? (
        <div style={{
          padding: 32,
          textAlign: 'center',
          color: COLORS.textMuted,
          fontSize: 13,
        }}>
          No institutions selected.
        </div>
      ) : (
        <div className="geo-tbl-wrap">
          <table className="geo-table">
            <thead>
              <tr>
                <th className="r" style={{ width: 40 }}>#</th>
                <th>Institution</th>
                <th style={{ width: 70 }}>Country</th>
                <th style={{ width: 100 }}>ROR</th>
                <th className="c" style={{ width: 90 }}>Authors</th>
                <th className="c" style={{ width: 90 }}>Articles</th>
                <th className="c" style={{ width: 120 }}>Career cites</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((inst, i) => (
                <tr key={inst.id} style={{ opacity: inst.authors || inst.articles ? 1 : 0.45 }}>
                  <td className="r" style={{ color: COLORS.textMuted }}>{i + 1}</td>
                  <td style={{ fontWeight: 500 }}>{inst.displayName}</td>
                  <td style={{ color: COLORS.textSecondary }}>{inst.countryCode || '—'}</td>
                  <td style={{ color: COLORS.textMuted, fontSize: 11 }}>
                    {shortRor(inst.ror) || '—'}
                  </td>
                  <td className="c">
                    <span style={{
                      background: 'rgba(99,179,237,0.15)',
                      color: COLORS.blueLight,
                      borderRadius: 4,
                      padding: '2px 8px',
                      fontWeight: 700,
                      fontSize: 12,
                    }}>
                      {inst.authors}
                    </span>
                  </td>
                  <td className="c" style={{ color: COLORS.textSecondary }}>
                    {inst.articles.toLocaleString()}
                  </td>
                  <td className="c" style={{ color: COLORS.textSecondary }}>
                    {inst.totalCitations.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
