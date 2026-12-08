import React, { useEffect, useRef, useState } from 'react';
import {
  COLORS,
  FONTS,
  DEFAULT_TIME_WINDOW,
  PREFLIGHT_WARN_THRESHOLD,
  RESULTS_CAP,
} from './constants.js';
import {
  setRuntimeApiKey,
  getStoredApiKey,
  persistApiKey,
  checkApiKey,
  preflightCountSmart,
  fetchWorks,
  OpenAlexBudgetError,
} from './api.js';
import { getDateRange, bareId } from './utils.js';
import ApiKeySettings from './components/ApiKeySettings.jsx';
import SearchPanel from './components/SearchPanel.jsx';
import ResultList from './components/ResultList.jsx';
import AuthorsView from './components/AuthorsView.jsx';
import InstitutionsView from './components/InstitutionsView.jsx';
import './styles.css';

export default function App() {
  const [userApiKey, setUserApiKey] = useState(() => getStoredApiKey());
  const [keyStatus, setKeyStatus] = useState(null);
  const [keyCredits, setKeyCredits] = useState(null);
  const [keyRemainingUsd, setKeyRemainingUsd] = useState(null);

  const [activeConsortiumId, setActiveConsortiumId] = useState(null);
  const [institutions, setInstitutions] = useState([]);
  const [selectedTopics, setSelectedTopics] = useState([]);
  const [topicBooleanMode, setTopicBooleanMode] = useState('OR');
  const [titlePhrases, setTitlePhrases] = useState([]);
  const [titleBooleanMode, setTitleBooleanMode] = useState('OR');
  const [journals, setJournals] = useState([]);
  const [timeWindow, setTimeWindow] = useState(DEFAULT_TIME_WINDOW);

  const [phase, setPhase] = useState('idle');
  const [works, setWorks] = useState([]);
  const [totalCount, setTotalCount] = useState(null);
  const [warning, setWarning] = useState(null);
  const [error, setError] = useState(null);
  const [progress, setProgress] = useState({ fetched: 0, total: 0 });
  const [resultsTab, setResultsTab] = useState('articles');

  const abortRef = useRef(null);
  const keyCheckRef = useRef(null);

  useEffect(() => {
    const trimmed = (userApiKey || '').trim();
    setRuntimeApiKey(trimmed);
    persistApiKey(trimmed);

    if (!trimmed) {
      setKeyStatus(null);
      setKeyCredits(null);
      setKeyRemainingUsd(null);
      return;
    }

    setKeyStatus('checking');
    clearTimeout(keyCheckRef.current);
    keyCheckRef.current = setTimeout(async () => {
      try {
        const result = await checkApiKey(trimmed);
        setKeyStatus(result.valid ? 'valid' : 'invalid');
        setKeyCredits(result.creditsRemaining);
        setKeyRemainingUsd(result.remainingUsd);
      } catch {
        setKeyStatus('invalid');
      }
    }, 500);

    return () => clearTimeout(keyCheckRef.current);
  }, [userApiKey]);

  function clearKey() {
    setUserApiKey('');
  }

  function cancelSearch() {
    abortRef.current?.abort();
    abortRef.current = null;
    setPhase(prev => (prev === 'preflight' || prev === 'running' ? 'idle' : prev));
  }

  async function handleSearch() {
    if (!institutions.length) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setPhase('preflight');
    setError(null);
    setWarning(null);
    setWorks([]);
    setTotalCount(null);
    setProgress({ fetched: 0, total: 0 });
    setResultsTab('articles');

    const { fromDate, toDate } = getDateRange(timeWindow);
    const filterOpts = {
      institutionIds: institutions.map(i => bareId(i.id || i.openalexId)),
      topicIds: selectedTopics.map(t => t.id),
      topicBooleanMode,
      titlePhrases: titlePhrases.length ? titlePhrases : undefined,
      titleBooleanMode,
      sourceIds: journals.length ? journals.map(j => j.id) : undefined,
      fromDate,
      toDate,
    };

    try {
      const count = await preflightCountSmart(filterOpts, controller.signal);
      setTotalCount(count);
      setProgress({ fetched: 0, total: count });

      if (count === 0) {
        setWarning('No articles matched these filters. Try broadening the year window or removing topic/title/journal constraints.');
        setPhase('done');
        return;
      }

      if (count > PREFLIGHT_WARN_THRESHOLD) {
        setWarning(
          `~${count.toLocaleString()} articles match — showing the newest ${RESULTS_CAP}. Narrow with topics, title phrases, journals, or a smaller year window if needed.`
        );
      }

      setPhase('running');
      const { works: fetched, total } = await fetchWorks(filterOpts, {
        signal: controller.signal,
        onProgress: (fetched, tot) => setProgress({ fetched, total: tot }),
      });

      setWorks(fetched);
      setTotalCount(total);
      setPhase('done');
    } catch (err) {
      if (err.name === 'AbortError') {
        setPhase('idle');
        return;
      }
      const msg = err instanceof OpenAlexBudgetError
        ? err.message
        : (err.message || 'Search failed');
      setError(msg);
      setPhase('done');
    }
  }

  const hasResults = works.length > 0 || phase === 'done';

  return (
    <div style={{
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
      backgroundColor: COLORS.bg,
      color: COLORS.textPrimary,
      fontFamily: FONTS.sans,
    }}>
      <header style={{
        display: 'flex',
        alignItems: 'center',
        gap: 16,
        padding: '0 20px',
        height: 54,
        borderBottom: `1px solid ${COLORS.border}`,
        backgroundColor: COLORS.surface1,
        flexShrink: 0,
      }}>
        <div style={{
          fontFamily: FONTS.mono,
          fontSize: 14,
          fontWeight: 700,
          letterSpacing: '0.04em',
        }}>
          GEO <span style={{ color: COLORS.blue }}>INFORMANT</span>
        </div>
        <div style={{
          fontSize: 11,
          color: COLORS.textMuted,
          display: 'none',
        }} className="hdr-sub">
          Institution / consortium articles · OpenAlex lineage
        </div>
        <div style={{ marginLeft: 'auto' }}>
          <ApiKeySettings
            userApiKey={userApiKey}
            setUserApiKey={setUserApiKey}
            keyStatus={keyStatus}
            keyCredits={keyCredits}
            keyRemainingUsd={keyRemainingUsd}
            onClear={clearKey}
          />
        </div>
      </header>

      <div className="geo-main">
        <SearchPanel
          activeConsortiumId={activeConsortiumId}
          setActiveConsortiumId={setActiveConsortiumId}
          institutions={institutions}
          setInstitutions={setInstitutions}
          selectedTopics={selectedTopics}
          setSelectedTopics={setSelectedTopics}
          topicBooleanMode={topicBooleanMode}
          setTopicBooleanMode={setTopicBooleanMode}
          titlePhrases={titlePhrases}
          setTitlePhrases={setTitlePhrases}
          titleBooleanMode={titleBooleanMode}
          setTitleBooleanMode={setTitleBooleanMode}
          journals={journals}
          setJournals={setJournals}
          timeWindow={timeWindow}
          setTimeWindow={setTimeWindow}
          phase={phase}
          progress={progress}
          onSearch={handleSearch}
          onCancel={cancelSearch}
        />

        {hasResults && (
          <div className="geo-tabs">
            <button
              type="button"
              className={`geo-tab${resultsTab === 'articles' ? ' active' : ''}`}
              onClick={() => setResultsTab('articles')}
            >
              Articles
            </button>
            <button
              type="button"
              className={`geo-tab${resultsTab === 'authors' ? ' active' : ''}`}
              onClick={() => setResultsTab('authors')}
              disabled={!works.length}
            >
              Authors
            </button>
            <button
              type="button"
              className={`geo-tab${resultsTab === 'institutions' ? ' active' : ''}`}
              onClick={() => setResultsTab('institutions')}
              disabled={!works.length}
            >
              Institutions
            </button>
          </div>
        )}

        {(resultsTab === 'articles' || !works.length) && (
          <ResultList
            works={works}
            totalCount={totalCount}
            selectedInstitutions={institutions}
            titlePhrases={titlePhrases}
            phase={phase}
            warning={warning}
            error={error}
          />
        )}
        {resultsTab === 'authors' && works.length > 0 && (
          <AuthorsView
            works={works}
            selectedInstitutions={institutions}
            totalCount={totalCount}
          />
        )}
        {resultsTab === 'institutions' && works.length > 0 && (
          <InstitutionsView
            works={works}
            selectedInstitutions={institutions}
            totalCount={totalCount}
          />
        )}

        <footer className="geo-footer">
          Created by{' '}
          <a href="https://github.com/teowaits" target="_blank" rel="noreferrer">teowaits</a>
          {' · '}
          Data from{' '}
          <a href="https://openalex.org/" target="_blank" rel="noreferrer">OpenAlex API</a>
          {' '}(CC0).
          <br />
          Consortia members and agreement information verified as December 2-26
        </footer>
      </div>
    </div>
  );
}
