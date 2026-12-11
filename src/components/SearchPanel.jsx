import React from 'react';
import { COLORS, FONTS, TIME_RANGE_OPTIONS, ghostBtn } from '../constants.js';
import { timeEndpointOrdinal } from '../utils.js';
import ConsortiumPicker from './ConsortiumPicker.jsx';
import InstitutionSearch from './InstitutionSearch.jsx';
import TopicSearch from './TopicSearch.jsx';
import TitlePhraseInput from './TitlePhraseInput.jsx';
import JournalSearch from './JournalSearch.jsx';
import ProgressBar from './ProgressBar.jsx';

export default function SearchPanel({
  activeConsortiumId, setActiveConsortiumId,
  institutions, setInstitutions,
  selectedTopics, setSelectedTopics,
  topicBooleanMode, setTopicBooleanMode,
  titlePhrases, setTitlePhrases,
  titleBooleanMode, setTitleBooleanMode,
  journals, setJournals,
  timeWindow, setTimeWindow,
  phase,
  progress,
  onSearch,
  onCancel,
}) {
  const isSearching = phase === 'preflight' || phase === 'running';
  const canSearch = institutions.length > 0 && !isSearching;

  function setFrom(value) {
    setTimeWindow((prev) => {
      const next = { ...prev, from: value };
      if (timeEndpointOrdinal(next.from) > timeEndpointOrdinal(next.to)) {
        next.to = value;
      }
      return next;
    });
  }

  function setTo(value) {
    setTimeWindow((prev) => {
      const next = { ...prev, to: value };
      if (timeEndpointOrdinal(next.from) > timeEndpointOrdinal(next.to)) {
        next.from = value;
      }
      return next;
    });
  }

  return (
    <section className="geo-panel">
      <div className="geo-filters-row" style={{ marginBottom: 14, alignItems: 'flex-start' }}>
        <div className="geo-fg" style={{ flex: '0 1 260px' }}>
          <ConsortiumPicker
            activeConsortiumId={activeConsortiumId}
            setActiveConsortiumId={setActiveConsortiumId}
            institutions={institutions}
            setInstitutions={setInstitutions}
            disabled={isSearching}
            compact
          />
        </div>
        <div className="geo-fg geo-fg-grow">
          <InstitutionSearch
            institutions={institutions}
            setInstitutions={setInstitutions}
            disabled={isSearching}
            compact
          />
        </div>
      </div>

      <div className="geo-filters-row" style={{ marginBottom: 14 }}>
        <div className="geo-fg">
          <div className="geo-ctrl-label">Time window</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <select
              className="geo-select"
              value={timeWindow?.from || 'cytd'}
              disabled={isSearching}
              onChange={e => setFrom(e.target.value)}
              aria-label="Time window start"
            >
              {TIME_RANGE_OPTIONS.map(({ value, label }) => (
                <option key={`from-${value}`} value={value}>{label}</option>
              ))}
            </select>
            <span style={{ color: COLORS.textMuted, fontFamily: FONTS.sans, fontSize: 13 }}>–</span>
            <select
              className="geo-select"
              value={timeWindow?.to || 'cytd'}
              disabled={isSearching}
              onChange={e => setTo(e.target.value)}
              aria-label="Time window end"
            >
              {TIME_RANGE_OPTIONS.map(({ value, label }) => (
                <option key={`to-${value}`} value={value}>{label}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div style={{ marginBottom: 14 }}>
        <TitlePhraseInput
          titlePhrases={titlePhrases}
          setTitlePhrases={setTitlePhrases}
          titleBooleanMode={titleBooleanMode}
          setTitleBooleanMode={setTitleBooleanMode}
          disabled={isSearching}
        />
      </div>

      <div className="geo-filters-row" style={{ alignItems: 'flex-start' }}>
        <div className="geo-fg geo-fg-grow">
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 6,
          }}>
            <div className="geo-ctrl-label" style={{ marginBottom: 0 }}>
              Topics {selectedTopics.length ? `(${selectedTopics.length})` : ''}
            </div>
            {selectedTopics.length > 1 && (
              <div style={{ display: 'flex', gap: 3 }}>
                {['OR', 'AND'].map(mode => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => !isSearching && setTopicBooleanMode(mode)}
                    style={{
                      padding: '2px 7px',
                      fontSize: 10,
                      fontFamily: FONTS.sans,
                      fontWeight: 600,
                      cursor: isSearching ? 'not-allowed' : 'pointer',
                      borderRadius: 4,
                      border: `1px solid ${topicBooleanMode === mode ? `${COLORS.blue}80` : COLORS.border2}`,
                      backgroundColor: topicBooleanMode === mode ? `${COLORS.blue}25` : 'transparent',
                      color: topicBooleanMode === mode ? COLORS.blueLight : COLORS.textMuted,
                    }}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            )}
          </div>
          <TopicSearch
            selectedTopics={selectedTopics}
            setSelectedTopics={setSelectedTopics}
            disabled={isSearching}
          />
        </div>

        <div className="geo-fg geo-fg-grow">
          <JournalSearch
            journals={journals}
            setJournals={setJournals}
            disabled={isSearching}
          />
        </div>

        <div className="geo-fg" style={{ alignSelf: 'flex-end' }}>
          {isSearching ? (
            <button
              type="button"
              onClick={onCancel}
              style={{
                ...ghostBtn,
                color: COLORS.red,
                borderColor: `${COLORS.red}55`,
                minWidth: 110,
              }}
            >
              Cancel
            </button>
          ) : (
            <button
              type="button"
              onClick={onSearch}
              disabled={!canSearch}
              style={{
                ...ghostBtn,
                background: canSearch ? `${COLORS.blue}22` : 'transparent',
                borderColor: canSearch ? `${COLORS.blue}66` : COLORS.border2,
                color: canSearch ? COLORS.blueLight : COLORS.textMuted,
                cursor: canSearch ? 'pointer' : 'not-allowed',
                fontWeight: 600,
                minWidth: 110,
              }}
            >
              Search
            </button>
          )}
        </div>
      </div>

      {!institutions.length && (
        <p style={{
          marginTop: 10,
          fontSize: 11,
          color: COLORS.textMuted,
          fontFamily: FONTS.sans,
        }}>
          Add at least one institution or consortium to search.
        </p>
      )}

      {isSearching && (
        <ProgressBar
          fetched={progress.fetched}
          total={progress.total}
          label={phase === 'preflight' ? 'Checking result size…' : 'Fetching articles…'}
        />
      )}
    </section>
  );
}
