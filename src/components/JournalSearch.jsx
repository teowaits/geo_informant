import React, { useState, useRef } from 'react';
import { COLORS, FONTS, ghostBtn } from '../constants.js';
import { searchSources, resolveJournalNames } from '../api.js';
import { parsePastedNames } from '../utils.js';

function JournalPill({ journal, onRemove, disabled }) {
  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: 6,
      background: 'rgba(246,173,85,0.12)',
      border: `1px solid ${COLORS.amber}44`,
      borderRadius: 6,
      padding: '4px 10px',
      fontSize: 12,
      color: COLORS.amberLight,
    }}>
      <span style={{
        maxWidth: 180,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
      }}>
        {journal.display_name}
      </span>
      {!disabled && (
        <button
          type="button"
          onClick={() => onRemove(journal.id)}
          style={{
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            color: 'inherit',
            opacity: 0.55,
            fontSize: 16,
            lineHeight: 1,
            padding: 0,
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
    const { resolved: r, failed: f } = await resolveJournalNames(names);
    const fresh = r.filter(j => !existing.find(e => e.id === j.id));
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
        border: `1px solid ${COLORS.amber}33`,
        borderRadius: 12,
        padding: 28,
        width: '100%',
        maxWidth: 520,
        boxShadow: '0 24px 64px rgba(0,0,0,0.6)',
      }}>
        <div style={{
          fontSize: 13,
          fontWeight: 700,
          color: COLORS.amber,
          marginBottom: 4,
          letterSpacing: '0.08em',
        }}>
          PASTE JOURNAL LIST
        </div>
        <div style={{ fontSize: 11, color: COLORS.textMuted, marginBottom: 16 }}>
          One per line, or separated by commas / semicolons.
        </div>

        {status === 'idle' && (
          <>
            <textarea
              autoFocus
              value={text}
              onChange={e => setText(e.target.value)}
              placeholder={"Nature\nScience\nCell"}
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
                  background: `${COLORS.amber}22`,
                  borderColor: `${COLORS.amber}66`,
                  color: COLORS.amber,
                }}
              >
                Resolve
              </button>
            </div>
          </>
        )}

        {status === 'resolving' && (
          <div style={{
            textAlign: 'center',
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
                      background: selected.has(j.id) ? `${COLORS.amber}15` : COLORS.bg,
                      border: `1px solid ${selected.has(j.id) ? `${COLORS.amber}44` : COLORS.border}`,
                    }}
                  >
                    <div style={{
                      width: 14,
                      height: 14,
                      borderRadius: 3,
                      border: `1px solid ${selected.has(j.id) ? COLORS.amber : COLORS.textMuted}`,
                      background: selected.has(j.id) ? COLORS.amber : 'transparent',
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
                      <div style={{ fontSize: 13, color: COLORS.textPrimary }}>{j.display_name}</div>
                      <div style={{ fontSize: 10, color: COLORS.textMuted }}>
                        {j.type} · {j.host_organization_name || '—'}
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
                  background: `${COLORS.amber}22`,
                  borderColor: `${COLORS.amber}66`,
                  color: COLORS.amber,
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

export default function JournalSearch({ journals, setJournals, disabled }) {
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
        const r = await searchSources(val);
        setSuggestions(r.filter(x => !journals.find(j => j.id === x.id)));
      } catch {
        setSuggestions([]);
      }
      setSearching(false);
    }, 380);
  };

  const addJournal = (j) => {
    setJournals(prev => [...prev, j]);
    setSuggestions([]);
    setInput('');
  };

  const addMany = (list) => setJournals(prev => {
    const ids = new Set(prev.map(j => j.id));
    return [...prev, ...list.filter(j => !ids.has(j.id))];
  });

  const removeJournal = (id) => setJournals(prev => prev.filter(j => j.id !== id));

  return (
    <>
      {showPaste && (
        <PasteModal existing={journals} onAdd={addMany} onClose={() => setShowPaste(false)} />
      )}
      <div style={{ position: 'relative' }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 8,
        }}>
          <span style={{
            fontSize: 10,
            fontWeight: 600,
            color: COLORS.textMuted,
            fontFamily: FONTS.sans,
            textTransform: 'uppercase',
            letterSpacing: '0.08em',
          }}>
            Journals (optional)
          </span>
          <button
            type="button"
            disabled={disabled}
            onClick={() => setShowPaste(true)}
            style={{
              ...ghostBtn,
              padding: '3px 10px',
              fontSize: 10,
              color: disabled ? COLORS.border2 : `${COLORS.amber}cc`,
              borderColor: disabled ? COLORS.border : `${COLORS.amber}33`,
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
            }}
          >
            Paste list
          </button>
        </div>

        {journals.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
            {journals.map(j => (
              <JournalPill key={j.id} journal={j} onRemove={removeJournal} disabled={disabled} />
            ))}
          </div>
        )}

        <div style={{ position: 'relative' }}>
          <input
            disabled={disabled}
            value={input}
            onChange={e => onInput(e.target.value)}
            placeholder="Filter by journal…"
            style={{
              width: '100%',
              background: COLORS.surface2,
              border: `1px solid ${journals.length ? `${COLORS.amber}44` : COLORS.border2}`,
              borderRadius: 8,
              padding: '9px 14px',
              color: COLORS.textPrimary,
              fontSize: 13,
              outline: 'none',
              fontFamily: FONTS.sans,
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
              border: `2px solid ${COLORS.amber}`,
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
            border: `1px solid ${COLORS.amber}22`,
            borderRadius: 8,
            marginTop: 4,
            overflow: 'hidden',
            boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
          }}>
            {suggestions.map(s => (
              <div
                key={s.id}
                onMouseDown={() => addJournal(s)}
                style={{
                  padding: '9px 14px',
                  cursor: 'pointer',
                  borderBottom: `1px solid ${COLORS.border}`,
                }}
                onMouseEnter={e => { e.currentTarget.style.background = `${COLORS.amber}15`; }}
                onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
              >
                <div style={{ fontSize: 13, color: COLORS.textPrimary }}>{s.display_name}</div>
                <div style={{ fontSize: 11, color: COLORS.textSecondary, marginTop: 2 }}>
                  {s.type} · {s.host_organization_name || '—'}
                  {s.works_count != null ? ` · ${s.works_count.toLocaleString()} works` : ''}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
