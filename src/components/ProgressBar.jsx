import React from 'react';
import { COLORS, FONTS } from '../constants.js';

export default function ProgressBar({ fetched, total, label }) {
  const indeterminate = !total || total <= 0;
  const pct = indeterminate ? null : Math.min(100, Math.round((fetched / total) * 100));

  return (
    <div style={{ marginTop: 10 }}>
      {label && (
        <div style={{
          fontSize: 11,
          color: COLORS.textMuted,
          fontFamily: FONTS.sans,
          marginBottom: 6,
        }}>
          {label}
          {!indeterminate && ` — ${fetched.toLocaleString()} / ${total.toLocaleString()} (${pct}%)`}
          {indeterminate && fetched > 0 && ` — ${fetched.toLocaleString()} fetched`}
        </div>
      )}
      <div style={{
        height: 4,
        backgroundColor: COLORS.border,
        borderRadius: 2,
        overflow: 'hidden',
      }}>
        <div style={{
          height: '100%',
          width: indeterminate ? '35%' : `${pct}%`,
          backgroundColor: COLORS.blue,
          borderRadius: 2,
          animation: indeterminate ? 'geoIndeterminate 1.2s ease-in-out infinite' : undefined,
          transition: indeterminate ? undefined : 'width 0.2s ease',
        }} />
      </div>
    </div>
  );
}
