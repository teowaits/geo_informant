import React, { useState, useRef, useEffect } from 'react';
import { COLORS, FONTS } from '../constants.js';

export default function ApiKeySettings({
  userApiKey,
  setUserApiKey,
  keyStatus,
  keyCredits,
  keyRemainingUsd,
  onClear,
}) {
  const [open, setOpen] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    function onDocClick(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    }
    function onEsc(e) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  const statusLine = (() => {
    if (!userApiKey) {
      return 'Add your own OpenAlex key for a personal daily budget.';
    }
    if (keyStatus === 'checking') return 'Checking key…';
    if (keyStatus === 'invalid') {
      return "This key doesn't look valid — check openalex.org/settings/api";
    }
    if (keyStatus === 'valid') {
      if (typeof keyRemainingUsd === 'number') {
        return `✓ Key active — $${keyRemainingUsd.toFixed(2)} remaining today`;
      }
      if (typeof keyCredits === 'number') {
        return `✓ Key active — ${keyCredits.toLocaleString()} credits remaining today`;
      }
      return '✓ Key active';
    }
    return 'Checking key…';
  })();

  const statusColor =
    keyStatus === 'valid' ? COLORS.green :
    keyStatus === 'invalid' ? COLORS.red :
    COLORS.textMuted;

  return (
    <div ref={wrapRef} style={{ position: 'relative' }}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '4px 8px',
          backgroundColor: open ? `${COLORS.blue}18` : 'transparent',
          border: `1px solid ${open ? `${COLORS.blue}50` : COLORS.border2}`,
          borderRadius: 5,
          color: open ? COLORS.blueLight : COLORS.textMuted,
          fontFamily: FONTS.sans,
          fontSize: 11,
          cursor: 'pointer',
        }}
      >
        <span aria-hidden>⚙</span>
        API key
      </button>

      {open && (
        <div style={{
          position: 'absolute',
          top: 'calc(100% + 8px)',
          right: 0,
          width: 320,
          padding: '14px 14px 12px',
          backgroundColor: COLORS.surface1,
          border: `1px solid ${COLORS.border2}`,
          borderRadius: 8,
          boxShadow: '0 8px 28px rgba(0,0,0,0.55)',
          zIndex: 500,
        }}>
          <div style={{
            fontSize: 12,
            fontWeight: 600,
            color: COLORS.textPrimary,
            fontFamily: FONTS.sans,
            marginBottom: 10,
          }}>
            OpenAlex API key
          </div>
          <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
            <input
              type={showKey ? 'text' : 'password'}
              value={userApiKey}
              onChange={e => setUserApiKey(e.target.value)}
              placeholder="Paste key…"
              style={{
                flex: 1,
                padding: '7px 10px',
                backgroundColor: COLORS.surface2,
                border: `1px solid ${COLORS.border2}`,
                borderRadius: 6,
                color: COLORS.textPrimary,
                fontFamily: FONTS.mono,
                fontSize: 11,
                outline: 'none',
              }}
            />
            <button
              type="button"
              onClick={() => setShowKey(s => !s)}
              style={{
                padding: '0 10px',
                background: 'transparent',
                border: `1px solid ${COLORS.border2}`,
                borderRadius: 6,
                color: COLORS.textMuted,
                cursor: 'pointer',
                fontSize: 11,
              }}
            >
              {showKey ? 'Hide' : 'Show'}
            </button>
          </div>
          <p style={{
            fontSize: 11,
            color: statusColor,
            fontFamily: FONTS.sans,
            lineHeight: 1.4,
            marginBottom: 10,
          }}>
            {statusLine}
          </p>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
            <a
              href="https://openalex.org/settings/api"
              target="_blank"
              rel="noreferrer"
              style={{ fontSize: 11, color: COLORS.blueLight }}
            >
              Get a free key
            </a>
            {userApiKey && (
              <button
                type="button"
                onClick={onClear}
                style={{
                  background: 'none',
                  border: 'none',
                  color: COLORS.red,
                  cursor: 'pointer',
                  fontSize: 11,
                  fontFamily: FONTS.sans,
                }}
              >
                Clear key
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
