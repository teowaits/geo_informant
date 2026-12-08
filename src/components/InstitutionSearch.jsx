import React, { useState, useRef } from 'react';
import { COLORS, FONTS, ghostBtn } from '../constants.js';
import { searchInstitutions, resolveInstitutionNames } from '../api.js';
import { shortRor, parsePastedNames } from '../utils.js';

function InstitutionPill({ inst, onRemove, disabled }) {
  const warn = inst.is_super_system || inst.isSuperSystem;
  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: 6,
      background: warn ? 'rgba(246,173,85,0.12)' : 'rgba(99,179,237,0.12)',
      border: `1px solid ${warn ? `${COLORS.amber}44` : `${COLORS.blue}44`}`,
      borderRadius: 6,
      padding: '4px 10px',
      fontSize: 12,
      color: warn ? COLORS.amberLight : COLORS.blueLight,
      maxWidth: '100%',
    }}>
      <span style={{
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        minWidth: 0,
      }}>
        {inst.display_name || inst.displayName}
      </span>
      {inst.country_code || inst.countryCode ? (
        <span style={{ opacity: 0.5, fontSize: 10, flexShrink: 0 }}>
          {inst.country_code || inst.countryCode}
        </span>
      ) : null}
      {!disabled && (
        <button
          type="button"
          onClick={() => onRemove(inst.id || inst.openalexId)}
          style={{
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            color: 'inherit',
            opacity: 0.55,
            fontSize: 16,
            lineHeight: 1,
            padding: 0,
            flexShrink: 0,
          }}
        >
          ×
        </button>
      )}
    </div>
  );
}

function PasteModal({ existing, onAdd, onClose }) {
  const [text, setText] = useState('');
  const [status, setStatus] = useState('idle');
  const [resolved, setResolved] = useState([]);
  const [failed, setFailed] = useState([]);
  const [selected, setSelected] = useState(new Set());

  const resolve = async () => {
    const names = parsePastedNames(text);
    if (!names.length) return;
    setStatus('resolving');
    const { resolved: r, failed: f } = await resolveInstitutionNames(names);
    const existingIds = new Set(existing.map(e => e.id || e.openalexId));
    const fresh = r.filter(j => !existingIds.has(j.id));
    setResolved(fresh);
    setFailed(f);
    setSelected(new Set(fresh.map(j => j.id)));
    setStatus('done');
  };

  const confirm = () => {
    onAdd(resolved.filter(j => selected.has(j.id)));
    onClose();
  };

  const toggle = (id) => setSelected(prev => {
    const n = new Set(prev);
    n.has(id) ? n.delete(id) : n.add(id);
    return n;
  });

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100,
        background: 'rgba(0,0,0,0.72)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
      }}
      onClick={e => e.target === e.currentTarget && onClose()}
    >
      <div style={{
        background: COLORS.surface1,
        border: `1px solid ${COLORS.blue}33`,
        borderRadius: 12,
        padding: 28,
        width: '100%',
        maxWidth: 520,
        boxShadow: '0 24px 64px rgba(0,0,0,0.6)',
        animation: 'fadeIn 0.2s ease',
      }}>
        <div style={{
          fontSize: 13,
          fontWeight: 700,
          color: COLORS.blue,
          marginBottom: 4,
          letterSpacing: '0.08em',
        }}>
          PASTE INSTITUTION LIST
        </div>
        <div style={{ fontSize: 11, color: COLORS.textMuted, marginBottom: 16 }}>
          One per line, or separated by commas / semicolons. Resolved via OpenAlex.
        </div>

        {status === 'idle' && (
          <>
            <textarea
              autoFocus
              value={text}
              onChange={e => setText(e.target.value)}
              placeholder={"University of Bologna\nPolitecnico di Milano"}
              rows={7}
              style={{
                width: '100%',
                background: COLORS.bg,
                border: `1px solid ${COLORS.border2}`,
                borderRadius: 8,
                padding: '10px 14px',
                color: COLORS.textPrimary,
                fontSize: 13,
                fontFamily: 'inherit',
                resize: 'vertical',
                outline: 'none',
                marginBottom: 16,
              }}
            />
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button type="button" onClick={onClose} style={ghostBtn}>Cancel</button>
              <button
                type="button"
                onClick={resolve}
                disabled={!parsePastedNames(text).length}
                style={{
                  ...ghostBtn,
                  background: `${COLORS.blue}22`,
                  borderColor: `${COLORS.blue}66`,
                  color: COLORS.blue,
                  cursor: parsePastedNames(text).length ? 'pointer' : 'not-allowed',
                }}
              >
                Resolve
              </button>
            </div>
          </>
        )}

        {status === 'resolving' && (
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 14,
            padding: '24px 0',
            color: COLORS.textMuted,
            fontSize: 12,
          }}>
            Resolving via OpenAlex…
          </div>
        )}

        {status === 'done' && (
          <>
            {resolved.length > 0 && (
              <div style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
                marginBottom: 16,
                maxHeight: 260,
                overflowY: 'auto',
              }}>
                {resolved.map(j => (
                  <div
                    key={j.id}
                    onClick={() => toggle(j.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      padding: '8px 12px',
                      borderRadius: 7,
                      cursor: 'pointer',
                      background: selected.has(j.id) ? `${COLORS.blue}15` : COLORS.bg,
                      border: `1px solid ${selected.has(j.id) ? `${COLORS.blue}44` : COLORS.border}`,
                    }}
                  >
                    <div style={{
                      width: 14,
                      height: 14,
                      borderRadius: 3,
                      border: `1px solid ${selected.has(j.id) ? COLORS.blue : COLORS.textMuted}`,
                      background: selected.has(j.id) ? COLORS.blue : 'transparent',
                      flexShrink: 0,
                      fontSize: 10,
                      color: '#000',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                      {selected.has(j.id) ? '✓' : ''}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{
                        fontSize: 13,
                        color: COLORS.textPrimary,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}>
                        {j.display_name}
                      </div>
                      <div style={{ fontSize: 10, color: COLORS.textMuted, marginTop: 1 }}>
                        {j._query !== j.display_name && (
                          <span style={{ color: COLORS.textSecondary }}>matched &ldquo;{j._query}&rdquo; · </span>
                        )}
                        {j.country_code || '—'} · {j.type || '—'} · ROR {shortRor(j.ror) || '—'}
                        {j.is_super_system ? ' · super-system' : ''}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {failed.length > 0 && (
              <div style={{ fontSize: 11, color: COLORS.red, marginBottom: 16 }}>
                No match: {failed.join(', ')}
              </div>
            )}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', alignItems: 'center' }}>
              <span style={{ fontSize: 11, color: COLORS.textMuted, marginRight: 'auto' }}>
                {selected.size} of {resolved.length} selected
              </span>
              <button type="button" onClick={onClose} style={ghostBtn}>Cancel</button>
              <button
                type="button"
                onClick={confirm}
                disabled={selected.size === 0}
                style={{
                  ...ghostBtn,
                  background: `${COLORS.blue}22`,
                  borderColor: `${COLORS.blue}66`,
                  color: COLORS.blue,
                  cursor: selected.size ? 'pointer' : 'not-allowed',
                }}
              >
                Add {selected.size}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function InstitutionSearch({ institutions, setInstitutions, disabled, compact = false }) {
  const [input, setInput] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [searching, setSearching] = useState(false);
  const [showPaste, setShowPaste] = useState(false);
  const debounceRef = useRef(null);

  const onInput = (val) => {
    setInput(val);
    clearTimeout(debounceRef.current);
    if (val.length < 2) {
      setSuggestions([]);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      setSearching(true);
      try {
        const r = await searchInstitutions(val);
        const existing = new Set(institutions.map(i => i.id || i.openalexId));
        setSuggestions(r.filter(x => !existing.has(x.id)));
      } catch {
        setSuggestions([]);
      }
      setSearching(false);
    }, 380);
  };

  const addInstitution = (inst) => {
    setInstitutions(prev => {
      const id = inst.id;
      if (prev.some(p => (p.id || p.openalexId) === id)) return prev;
      return [...prev, inst];
    });
    setSuggestions([]);
    setInput('');
  };

  const addMany = (list) => setInstitutions(prev => {
    const ids = new Set(prev.map(p => p.id || p.openalexId));
    return [...prev, ...list.filter(j => !ids.has(j.id))];
  });

  const removeInstitution = (id) => {
    setInstitutions(prev => prev.filter(p => (p.id || p.openalexId) !== id));
  };

  const superSystems = institutions.filter(i => i.is_super_system || i.isSuperSystem);

  return (
    <>
      {showPaste && (
        <PasteModal
          existing={institutions}
          onAdd={addMany}
          onClose={() => setShowPaste(false)}
        />
      )}
      <div style={{ position: 'relative' }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 6,
        }}>
          <div className="geo-ctrl-label" style={{ marginBottom: 0 }}>
            Institutions {institutions.length ? `(${institutions.length})` : ''}
          </div>
          <button
            type="button"
            disabled={disabled}
            onClick={() => setShowPaste(true)}
            style={{
              ...ghostBtn,
              padding: '3px 10px',
              fontSize: 10,
              color: disabled ? COLORS.border2 : `${COLORS.blue}cc`,
              borderColor: disabled ? COLORS.border : `${COLORS.blue}33`,
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
            }}
          >
            Paste list
          </button>
        </div>

        <div style={{ position: 'relative' }}>
          <input
            className="geo-input"
            disabled={disabled}
            value={input}
            onChange={e => onInput(e.target.value)}
            placeholder="Search institutions…"
            style={{
              width: '100%',
              borderColor: institutions.length ? `${COLORS.blue}44` : undefined,
            }}
            onBlur={() => setTimeout(() => setSuggestions([]), 200)}
          />
          {searching && (
            <div style={{
              position: 'absolute',
              right: 12,
              top: '50%',
              transform: 'translateY(-50%)',
              width: 12,
              height: 12,
              border: `2px solid ${COLORS.blue}`,
              borderTopColor: 'transparent',
              borderRadius: '50%',
              animation: 'geoSpin 0.7s linear infinite',
            }} />
          )}
        </div>

        {suggestions.length > 0 && (
          <div style={{
            position: 'absolute',
            zIndex: 50,
            left: 0,
            right: 0,
            background: COLORS.surface1,
            border: `1px solid ${COLORS.blue}22`,
            borderRadius: 8,
            marginTop: 4,
            overflow: 'hidden',
            boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
          }}>
            {suggestions.map(s => (
              <div
                key={s.id}
                onMouseDown={() => addInstitution(s)}
                style={{
                  padding: '9px 14px',
                  cursor: 'pointer',
                  borderBottom: `1px solid ${COLORS.border}`,
                }}
                onMouseEnter={e => { e.currentTarget.style.background = `${COLORS.blue}15`; }}
                onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
              >
                <div style={{ fontSize: 13, color: COLORS.textPrimary }}>
                  {s.display_name}
                  {s.is_super_system ? (
                    <span style={{ marginLeft: 6, fontSize: 10, color: COLORS.amber }}>super-system</span>
                  ) : null}
                </div>
                <div style={{ fontSize: 11, color: COLORS.textSecondary, marginTop: 2 }}>
                  {s.country_code || '—'} · {s.type || '—'} · ROR {shortRor(s.ror) || '—'}
                  {s.works_count != null ? ` · ${s.works_count.toLocaleString()} works` : ''}
                </div>
              </div>
            ))}
          </div>
        )}

        {institutions.length > 0 && (
          <div className="geo-pill-area">
            {institutions.map(inst => (
              <InstitutionPill
                key={inst.id || inst.openalexId}
                inst={inst}
                onRemove={removeInstitution}
                disabled={disabled}
              />
            ))}
          </div>
        )}

        {superSystems.length > 0 && (
          <p style={{
            fontSize: 10,
            color: COLORS.amberLight,
            fontFamily: FONTS.sans,
            marginTop: 6,
            lineHeight: 1.4,
          }}>
            Super-system selected ({superSystems.map(s => s.display_name || s.displayName).join(', ')}).
            Lineage will include many child organisations.
          </p>
        )}

        {!compact && (
          <p style={{
            marginTop: 8,
            fontSize: 10,
            color: COLORS.textMuted,
            fontFamily: FONTS.sans,
            lineHeight: 1.4,
          }}>
            Affiliation filter includes each institution plus its ROR children (lineage).
          </p>
        )}
      </div>
    </>
  );
}
