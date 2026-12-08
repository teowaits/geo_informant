import React, { useState } from 'react';
import { COLORS, FONTS, MAX_TITLE_PHRASES, PRESET_TITLE_PHRASES } from '../constants.js';

const FILTER_SYNTAX_CHARS = /[,:|()]/;

function sanitizePhrase(phrase) {
  return phrase.replace(/[,:|()]/g, '').trim();
}

function normalisePreset(entry) {
  if (typeof entry === 'string') {
    const phrase = entry.trim();
    return { label: phrase, phrase };
  }
  const phrase = entry.phrase?.trim() ?? '';
  return { label: entry.label?.trim() || phrase, phrase };
}

const PRESETS = PRESET_TITLE_PHRASES.map(normalisePreset).filter(p => p.phrase);

export default function TitlePhraseInput({
  titlePhrases,
  setTitlePhrases,
  titleBooleanMode,
  setTitleBooleanMode,
  disabled,
}) {
  const [input, setInput] = useState('');
  const atLimit = titlePhrases.length >= MAX_TITLE_PHRASES;
  const showSanitizeWarn = FILTER_SYNTAX_CHARS.test(input);

  function addPhrase(raw) {
    const cleaned = sanitizePhrase(raw);
    if (!cleaned || atLimit) return;
    if (titlePhrases.some(p => p.toLowerCase() === cleaned.toLowerCase())) return;
    setTitlePhrases(prev => [...prev, cleaned]);
    setInput('');
  }

  function isPhraseActive(phrase) {
    const cleaned = sanitizePhrase(phrase);
    return titlePhrases.some(p => p.toLowerCase() === cleaned.toLowerCase());
  }

  function removePhrase(index) {
    setTitlePhrases(prev => prev.filter((_, i) => i !== index));
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      addPhrase(input);
    } else if (e.key === 'Escape') {
      setInput('');
    }
  }

  return (
    <div>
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
          Title phrases
        </span>
        {titlePhrases.length > 1 && (
          <div style={{ display: 'flex', gap: 3 }}>
            {['OR', 'AND'].map(mode => (
              <button
                key={mode}
                type="button"
                onClick={() => !disabled && setTitleBooleanMode(mode)}
                style={{
                  padding: '2px 7px',
                  fontSize: 10,
                  fontFamily: FONTS.sans,
                  fontWeight: 600,
                  cursor: disabled ? 'not-allowed' : 'pointer',
                  borderRadius: 4,
                  border: `1px solid ${titleBooleanMode === mode ? `${COLORS.blue}80` : COLORS.border2}`,
                  backgroundColor: titleBooleanMode === mode ? `${COLORS.blue}25` : 'transparent',
                  color: titleBooleanMode === mode ? COLORS.blueLight : COLORS.textMuted,
                }}
              >
                {mode}
              </button>
            ))}
          </div>
        )}
      </div>

      {titlePhrases.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 8 }}>
          {titlePhrases.map((phrase, i) => (
            <span key={`${phrase}-${i}`} style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              padding: '3px 7px 3px 10px',
              backgroundColor: `${COLORS.blue}18`,
              border: `1px solid ${COLORS.blue}40`,
              borderRadius: 20,
              fontSize: 11,
              color: COLORS.blueLight,
              fontFamily: FONTS.sans,
            }}>
              {phrase}
              {!disabled && (
                <button
                  type="button"
                  onClick={() => removePhrase(i)}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: '0 1px',
                    color: COLORS.blue,
                    cursor: 'pointer',
                    fontSize: 15,
                    lineHeight: 1,
                  }}
                  aria-label={`Remove "${phrase}"`}
                >
                  ×
                </button>
              )}
            </span>
          ))}
        </div>
      )}

      {PRESETS.length > 0 && (
        <div style={{ marginBottom: 10 }}>
          <span style={{
            display: 'block',
            fontSize: 10,
            fontWeight: 600,
            color: COLORS.textMuted,
            fontFamily: FONTS.sans,
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            marginBottom: 6,
          }}>
            Quick add
          </span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {PRESETS.map(({ label, phrase }) => {
              const active = isPhraseActive(phrase);
              const blocked = disabled || atLimit || active;
              return (
                <button
                  key={phrase}
                  type="button"
                  title={label !== phrase ? phrase : undefined}
                  onClick={() => !blocked && addPhrase(phrase)}
                  disabled={blocked}
                  style={{
                    padding: '4px 10px',
                    backgroundColor: active ? `${COLORS.blue}25` : COLORS.surface2,
                    border: `1px solid ${active ? `${COLORS.blue}60` : COLORS.border2}`,
                    borderRadius: 20,
                    color: active ? COLORS.blueLight : COLORS.textSecondary,
                    fontFamily: FONTS.sans,
                    fontSize: 10,
                    cursor: blocked ? 'not-allowed' : 'pointer',
                    opacity: active ? 0.7 : 1,
                  }}
                >
                  {active ? '✓ ' : '+ '}{label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <input
        value={input}
        onChange={e => setInput(e.target.value)}
        onKeyDown={handleKeyDown}
        disabled={disabled || atLimit}
        placeholder={atLimit ? `Maximum ${MAX_TITLE_PHRASES} phrases` : 'Type a phrase and press Enter…'}
        style={{
          width: '100%',
          padding: '7px 10px',
          backgroundColor: COLORS.surface2,
          border: `1px solid ${COLORS.border2}`,
          borderRadius: 6,
          color: disabled || atLimit ? COLORS.textMuted : COLORS.textPrimary,
          fontFamily: FONTS.mono,
          fontSize: 12,
          outline: 'none',
        }}
      />

      {showSanitizeWarn && (
        <p style={{
          margin: '6px 0 0',
          fontSize: 10,
          color: COLORS.amberLight,
          fontFamily: FONTS.sans,
          lineHeight: 1.4,
        }}>
          Commas, colons, pipes, and parentheses aren&apos;t supported and will be removed.
        </p>
      )}
    </div>
  );
}
