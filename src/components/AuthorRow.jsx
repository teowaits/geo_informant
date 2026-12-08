import React, { useState } from 'react';
import { COLORS, FONTS } from '../constants.js';
import { bareId } from '../utils.js';

function ArticleList({ articles }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {articles.map(w => {
        const doi = w.doi
          ? (String(w.doi).startsWith('http') ? w.doi : `https://doi.org/${String(w.doi).replace(/^https?:\/\/doi\.org\//i, '')}`)
          : null;
        return (
          <div
            key={w.id}
            style={{
              background: 'rgba(99,179,237,0.07)',
              border: `1px solid ${COLORS.blue}22`,
              borderRadius: 6,
              padding: '7px 10px',
            }}
          >
            <div style={{ fontSize: 12, color: '#cbd5e0', lineHeight: 1.4 }}>
              {w.title
                ? (doi
                  ? <a href={doi} target="_blank" rel="noreferrer" style={{ color: '#cbd5e0', textDecoration: 'none' }}>{w.title}</a>
                  : w.title)
                : <span style={{ color: COLORS.textMuted, fontStyle: 'italic' }}>No title</span>}
              {w.isCorresponding ? (
                <span style={{ marginLeft: 6, fontSize: 10, color: COLORS.amber }}>★ corr</span>
              ) : null}
            </div>
            <div style={{
              fontSize: 11,
              color: COLORS.textMuted,
              display: 'flex',
              gap: 10,
              flexWrap: 'wrap',
              marginTop: 3,
            }}>
              {w.journal && <span style={{ color: COLORS.blueLight, opacity: 0.85 }}>{w.journal}</span>}
              {(w.publicationDate || w.year) && <span>{w.publicationDate || w.year}</span>}
              {doi && (
                <a href={doi} target="_blank" rel="noreferrer" style={{ color: COLORS.textMuted }}>DOI</a>
              )}
              <a
                href={`https://openalex.org/${bareId(w.id)}`}
                target="_blank"
                rel="noreferrer"
                style={{ color: COLORS.textMuted }}
              >
                OpenAlex
              </a>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function AuthorRow({ author, index }) {
  const [expanded, setExpanded] = useState(false);
  const name = author.enriched?.display_name || author.displayName;
  const inst = author.enriched?.last_known_institutions?.[0]?.display_name
    || [...author.institutions].slice(0, 2).join(' · ')
    || '—';
  const cites = author.enriched?.cited_by_count;
  const orcid = author.enriched?.orcid;

  return (
    <div style={{
      background: index % 2 === 0 ? COLORS.surface2 : COLORS.surface1,
      borderBottom: `1px solid ${COLORS.border}`,
    }}>
      <div
        onClick={() => setExpanded(e => !e)}
        style={{
          display: 'grid',
          gridTemplateColumns: '40px 1fr 72px 100px 28px',
          alignItems: 'center',
          gap: 8,
          padding: '10px 14px',
          cursor: 'pointer',
        }}
      >
        <div style={{ fontSize: 11, color: COLORS.textMuted, textAlign: 'center' }}>{index + 1}</div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 13, color: COLORS.textPrimary, fontWeight: 500 }}>{name}</div>
          <div style={{
            fontSize: 11,
            color: COLORS.textMuted,
            marginTop: 1,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}>
            {inst}
          </div>
        </div>
        <div style={{ textAlign: 'center' }}>
          <span style={{
            background: 'rgba(99,179,237,0.15)',
            color: COLORS.blueLight,
            borderRadius: 4,
            padding: '2px 8px',
            fontSize: 12,
            fontWeight: 600,
          }}>
            {author.worksCount}
          </span>
        </div>
        <div style={{ textAlign: 'center', fontSize: 12, color: COLORS.textSecondary }}>
          {typeof cites === 'number' ? cites.toLocaleString() : '—'}
        </div>
        <div style={{ color: COLORS.textMuted, fontSize: 11, textAlign: 'center' }}>
          {expanded ? '▲' : '▼'}
        </div>
      </div>

      {expanded && (
        <div style={{
          padding: '14px 14px 16px 54px',
          background: '#0f1320',
          borderTop: `1px solid ${COLORS.border}`,
          fontFamily: FONTS.sans,
        }}>
          <div style={{
            display: 'flex',
            gap: 24,
            flexWrap: 'wrap',
            marginBottom: 14,
            fontSize: 12,
            color: COLORS.textSecondary,
          }}>
            <div>
              <div style={{ color: COLORS.textMuted, textTransform: 'uppercase', fontSize: 10, letterSpacing: '0.1em' }}>
                OpenAlex
              </div>
              <a
                href={`https://openalex.org/${bareId(author.id)}`}
                target="_blank"
                rel="noreferrer"
                style={{ color: COLORS.blue }}
              >
                {bareId(author.id)}
              </a>
            </div>
            {orcid && (
              <div>
                <div style={{ color: COLORS.textMuted, textTransform: 'uppercase', fontSize: 10, letterSpacing: '0.1em' }}>
                  ORCID
                </div>
                <a
                  href={String(orcid).startsWith('http') ? orcid : `https://orcid.org/${orcid}`}
                  target="_blank"
                  rel="noreferrer"
                  style={{ color: COLORS.blue }}
                >
                  {String(orcid).replace(/^https?:\/\/orcid\.org\//i, '')}
                </a>
              </div>
            )}
            <div>
              <div style={{ color: COLORS.textMuted, textTransform: 'uppercase', fontSize: 10, letterSpacing: '0.1em' }}>
                Institutions (matched papers)
              </div>
              <div style={{ color: '#a0aec0', marginTop: 2 }}>
                {[...author.institutions].join(' · ') || '—'}
              </div>
            </div>
            {author.enriched?.works_count != null && (
              <div>
                <div style={{ color: COLORS.textMuted, textTransform: 'uppercase', fontSize: 10, letterSpacing: '0.1em' }}>
                  Career works
                </div>
                <div style={{ marginTop: 2 }}>{author.enriched.works_count.toLocaleString()}</div>
              </div>
            )}
          </div>
          <div style={{
            fontSize: 10,
            color: COLORS.blue,
            textTransform: 'uppercase',
            letterSpacing: '0.1em',
            fontWeight: 700,
            marginBottom: 6,
          }}>
            Articles in result set ({author.articles.length})
          </div>
          <ArticleList articles={author.articles} />
        </div>
      )}
    </div>
  );
}
