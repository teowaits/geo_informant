import React, { useRef, useState } from 'react';
import { COLORS, FONTS, MAX_TITLE_PHRASES } from '../constants.js';
import { sanitizeTitlePhrase, parsePhraseList } from '../utils.js';

const FILTER_SYNTAX_CHARS = /[,:|()"]/;
const MAX_LIST_FILE_BYTES = 64 * 1024;

function downloadText(filename, content) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Phrase chip input with OR/AND toggle and phrase-list load / paste / export.
 */
export default function TitlePhraseInput({
  titlePhrases,
  setTitlePhrases,
  titleBooleanMode,
  setTitleBooleanMode,
  disabled,
}) {
  const [input, setInput] = useState('');
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [loadStatus, setLoadStatus] = useState(null); // { label, count, notices, edited }
  const [loadError, setLoadError] = useState('');
  const fileInputRef = useRef(null);

  const atLimit = titlePhrases.length >= MAX_TITLE_PHRASES;
  const showSanitizeWarn = FILTER_SYNTAX_CHARS.test(input);
  const exampleHref = `${import.meta.env.BASE_URL}examples/title-phrases.example.txt`;

  function markEdited() {
    setLoadStatus(prev => (prev && !prev.edited ? { ...prev, edited: true } : prev));
  }

  function applyParsed({ phrases, notices }, label) {
    setTitlePhrases(phrases);
    setLoadStatus({ label, count: phrases.length, notices, edited: false });
    setLoadError('');
    setPasteOpen(false);
    setPasteText('');
  }

  function handleFile(file) {
    if (!file) return;
    setLoadError('');

    if (file.size > MAX_LIST_FILE_BYTES) {
      setLoadError('File is too large (max 64 KB).');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      if (text.includes('\0')) {
        setLoadError('File contains invalid (NUL) bytes and cannot be loaded.');
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }
      const parsed = parsePhraseList(text, file.name);
      applyParsed(parsed, file.name);
      if (fileInputRef.current) fileInputRef.current.value = '';
    };
    reader.onerror = () => {
      setLoadError('Could not read that file.');
      if (fileInputRef.current) fileInputRef.current.value = '';
    };
    reader.readAsText(file, 'UTF-8');
  }

  function handlePasteLoad() {
    const parsed = parsePhraseList(pasteText, 'pasted.txt');
    applyParsed(parsed, 'pasted list');
  }

  function handleExport() {
    if (titlePhrases.length === 0) return;
    downloadText('title-phrases.txt', titlePhrases.join('\n') + '\n');
  }

  function handleClearAll() {
    setTitlePhrases([]);
    setLoadStatus(null);
    setLoadError('');
    setInput('');
  }

  function addPhrase(raw) {
    const cleaned = sanitizeTitlePhrase(raw);
    if (!cleaned || atLimit) return;
    if (titlePhrases.some(p => p.toLowerCase() === cleaned.toLowerCase())) return;
    setTitlePhrases(prev => [...prev, cleaned]);
    setInput('');
    markEdited();
  }

  function removePhrase(index) {
    setTitlePhrases(prev => prev.filter((_, i) => i !== index));
    markEdited();
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      addPhrase(input);
    } else if (e.key === 'Escape') {
      setInput('');
    }
  }

  const btnStyle = {
    padding: '4px 9px',
    backgroundColor: COLORS.surface2,
    border: `1px solid ${COLORS.border2}`,
    borderRadius: 5,
    color: COLORS.textSecondary,
    fontFamily: FONTS.sans,
    fontSize: 10,
    fontWeight: 500,
    cursor: disabled ? 'not-allowed' : 'pointer',
    opacity: disabled ? 0.55 : 1,
  };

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

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 8 }}>
        <button
          type="button"
          style={btnStyle}
          disabled={disabled}
          aria-label="Load title phrase list from a file"
          onClick={() => !disabled && fileInputRef.current?.click()}
        >
          Load list…
        </button>
        <button
          type="button"
          style={btnStyle}
          disabled={disabled}
          aria-label="Paste a title phrase list"
          onClick={() => { if (!disabled) { setPasteOpen(v => !v); setLoadError(''); } }}
        >
          Paste…
        </button>
        <button
          type="button"
          style={btnStyle}
          disabled={disabled || titlePhrases.length === 0}
          aria-label="Export current title phrases as a text file"
          onClick={() => !disabled && handleExport()}
        >
          Export list
        </button>
        <button
          type="button"
          style={btnStyle}
          disabled={disabled || titlePhrases.length === 0}
          aria-label="Clear all title phrases"
          onClick={() => !disabled && handleClearAll()}
        >
          Clear all
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".txt,.csv,text/plain,text/csv"
          style={{ display: 'none' }}
          onChange={e => handleFile(e.target.files?.[0])}
        />
      </div>

      {pasteOpen && (
        <div style={{
          marginBottom: 8,
          padding: 8,
          backgroundColor: COLORS.surface2,
          border: `1px solid ${COLORS.border2}`,
          borderRadius: 6,
        }}>
          <textarea
            value={pasteText}
            onChange={e => setPasteText(e.target.value)}
            disabled={disabled}
            rows={5}
            placeholder="One phrase per line…"
            aria-label="Paste title phrases, one per line"
            style={{
              width: '100%',
              padding: '6px 8px',
              backgroundColor: COLORS.bg,
              border: `1px solid ${COLORS.border2}`,
              borderRadius: 5,
              color: COLORS.textPrimary,
              fontFamily: FONTS.mono,
              fontSize: 11,
              outline: 'none',
              resize: 'vertical',
            }}
          />
          <div style={{ display: 'flex', gap: 5, marginTop: 6 }}>
            <button
              type="button"
              style={btnStyle}
              disabled={disabled || !pasteText.trim()}
              aria-label="Load pasted title phrases"
              onClick={() => !disabled && handlePasteLoad()}
            >
              Load
            </button>
            <button
              type="button"
              style={btnStyle}
              disabled={disabled}
              aria-label="Cancel paste panel"
              onClick={() => { setPasteOpen(false); setPasteText(''); }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {loadError && (
        <p style={{
          margin: '0 0 8px',
          fontSize: 10,
          color: COLORS.red,
          fontFamily: FONTS.sans,
          lineHeight: 1.4,
        }}>
          {loadError}
        </p>
      )}

      {loadStatus && (
        <div style={{
          margin: '0 0 8px',
          fontSize: 10,
          color: COLORS.textSecondary,
          fontFamily: FONTS.sans,
          lineHeight: 1.45,
        }}>
          <p style={{ margin: 0 }}>
            Loaded {loadStatus.label}, {loadStatus.count} phrase{loadStatus.count !== 1 ? 's' : ''}
            {loadStatus.edited ? ' (edited)' : ''}
          </p>
          {loadStatus.notices?.map((n, i) => (
            <p key={i} style={{ margin: '3px 0 0', color: COLORS.amberLight }}>{n}</p>
          ))}
        </div>
      )}

      <p style={{
        margin: '0 0 8px',
        fontSize: 10,
        color: COLORS.textMuted,
        fontFamily: FONTS.sans,
        lineHeight: 1.45,
      }}>
        The file is read in your browser and never uploaded.{' '}
        <a
          href={exampleHref}
          download="title-phrases.example.txt"
          style={{ color: COLORS.blue }}
        >
          Download example
        </a>
      </p>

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

      {atLimit && (
        <p style={{
          margin: '6px 0 0',
          fontSize: 10,
          color: COLORS.textMuted,
          fontFamily: FONTS.sans,
          lineHeight: 1.4,
        }}>
          Maximum of {MAX_TITLE_PHRASES} phrases reached.
        </p>
      )}

      {showSanitizeWarn && (
        <p style={{
          margin: '6px 0 0',
          fontSize: 10,
          color: COLORS.amberLight,
          fontFamily: FONTS.sans,
          lineHeight: 1.4,
        }}>
          Commas, colons, pipes, parentheses, and quotes aren&apos;t supported and will be removed.
        </p>
      )}
    </div>
  );
}
