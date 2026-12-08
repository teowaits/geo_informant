import React, { useState } from 'react';
import { COLORS, FONTS } from '../constants.js';
import { CONSORTIA, formatAgreementLabel } from '../consortia/index.js';

/**
 * Select a preloaded consortium. Selecting loads all members into institutions
 * (deduped). Clearing removes only members that came from that consortium
 * (tracked via _consortiumId).
 */
export default function ConsortiumPicker({
  activeConsortiumId,
  setActiveConsortiumId,
  institutions,
  setInstitutions,
  disabled,
  compact = false,
}) {
  const [expanded, setExpanded] = useState(false);

  function applyConsortium(id) {
    if (!id) {
      setInstitutions(prev => prev.filter(i => !i._consortiumId));
      setActiveConsortiumId(null);
      return;
    }

    const consortium = CONSORTIA.find(c => c.id === id);
    if (!consortium) return;

    const members = consortium.members
      .filter(m => m.openalexId)
      .map(m => ({
        id: `https://openalex.org/${m.openalexId}`,
        openalexId: m.openalexId,
        display_name: m.displayName,
        displayName: m.displayName,
        ror: m.ror,
        country_code: m.countryCode,
        countryCode: m.countryCode,
        type: m.type,
        is_super_system: !!m.isSuperSystem,
        isSuperSystem: !!m.isSuperSystem,
        _consortiumId: consortium.id,
      }));

    setInstitutions(prev => {
      const manual = prev.filter(i => !i._consortiumId);
      const bare = new Set(manual.map(i => (i.openalexId || String(i.id || '').split('/').pop())));
      const fresh = members.filter(m => !bare.has(m.openalexId));
      return [...manual, ...fresh];
    });
    setActiveConsortiumId(id);
    if (!compact) setExpanded(true);
  }

  const active = CONSORTIA.find(c => c.id === activeConsortiumId);
  const resolvedMembers = (active?.members || []).filter(m => m.openalexId && m.ror);
  const listedCount = active?.members?.length ?? 0;
  const memberCount = resolvedMembers.length;
  const loadedCount = institutions.filter(i => i._consortiumId === activeConsortiumId).length;

  function optionLabel(c) {
    const agreement = formatAgreementLabel(c);
    const n = c.members?.length || 0;
    return agreement
      ? `${c.displayName} (${n} · ${agreement})`
      : `${c.displayName} (${n})`;
  }

  return (
    <div>
      <div className="geo-ctrl-label">Consortium</div>
      <select
        className="geo-select"
        value={activeConsortiumId || ''}
        disabled={disabled}
        onChange={e => applyConsortium(e.target.value || null)}
        style={{
          width: '100%',
          borderColor: activeConsortiumId ? `${COLORS.blue}44` : undefined,
          cursor: disabled ? 'not-allowed' : 'pointer',
        }}
      >
        <option value="">None — add institutions</option>
        {CONSORTIA.map(c => (
          <option key={c.id} value={c.id}>
            {optionLabel(c)}
          </option>
        ))}
      </select>

      {active && (
        <div style={{ marginTop: 6 }}>
          {formatAgreementLabel(active) && (
            <div style={{
              fontSize: 11,
              color: COLORS.textMuted,
              fontFamily: FONTS.sans,
              marginBottom: 4,
            }}>
              {formatAgreementLabel(active)}
            </div>
          )}
          {memberCount < listedCount && (
            <div style={{
              fontSize: 11,
              color: COLORS.amber,
              fontFamily: FONTS.sans,
              marginBottom: 4,
            }}>
              {memberCount}/{listedCount} members linked to OpenAlex so far
            </div>
          )}
          <button
            type="button"
            onClick={() => setExpanded(e => !e)}
            style={{
              background: 'none',
              border: 'none',
              color: COLORS.blueLight,
              fontSize: 11,
              fontFamily: FONTS.sans,
              cursor: 'pointer',
              padding: 0,
            }}
          >
            {expanded ? 'Hide' : 'Show'} members ({loadedCount}/{memberCount})
          </button>

          {expanded && (
            <ul style={{
              marginTop: 6,
              maxHeight: compact ? 100 : 160,
              overflowY: 'auto',
              paddingLeft: 16,
              fontSize: 11,
              color: COLORS.textSecondary,
              fontFamily: FONTS.sans,
              lineHeight: 1.5,
            }}>
              {resolvedMembers.map(m => (
                <li key={m.openalexId}>
                  {m.displayName}
                  {m.isSuperSystem ? (
                    <span style={{ color: COLORS.amber, marginLeft: 4 }}>(super-system)</span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
