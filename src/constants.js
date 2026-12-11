// ─── Colour tokens (aligned with gem_finder / journal-overlap) ────────────────
export const COLORS = {
  bg:            '#0d111c',
  surface1:      '#131826',
  surface2:      '#161b2a',
  border:        '#1e2436',
  border2:       '#2d3449',
  textPrimary:   '#e2e8f0',
  textSecondary: '#718096',
  textMuted:     '#4a5568',
  blue:          '#63b3ed',
  blueLight:     '#90cdf4',
  amber:         '#f6ad55',
  amberLight:    '#fbd38d',
  green:         '#9ae6b4',
  red:           '#fc8181',
};

export const FONTS = {
  mono: "'IBM Plex Mono', 'Fira Code', 'Cascadia Code', monospace",
  sans: "'IBM Plex Sans', 'Segoe UI', system-ui, sans-serif",
};

export const ghostBtn = {
  padding: '8px 18px',
  borderRadius: 7,
  border: `1px solid ${COLORS.border2}`,
  background: 'transparent',
  color: COLORS.textSecondary,
  cursor: 'pointer',
  fontFamily: 'inherit',
  fontSize: 12,
  transition: 'all 0.15s',
};

// ─── Limits ───────────────────────────────────────────────────────────────────
export const RESULTS_CAP              = 250;
export const PREFLIGHT_WARN_THRESHOLD = 250;
export const MAX_TITLE_PHRASES        = 15;
export const MAX_INSTITUTION_OR       = 100; // OpenAlex OR pipe limit
export const API_DELAY_MS             = 60;
export const PER_PAGE_PREFERRED       = 200;
export const PER_PAGE_SAFE            = 100;

// ─── Calendar year range endpoints ────────────────────────────────────────────
export const CURRENT_YEAR = new Date().getFullYear();

/** Years back from CURRENT_YEAR available as full calendar-year endpoints (inclusive). */
export const TIME_YEAR_LOOKBACK = 7;

/**
 * Selectable range endpoints: CYTD (current year to date) + full years
 * CURRENT_YEAR … CURRENT_YEAR - LOOKBACK (includes incomplete current calendar year).
 * @type {{ value: string, label: string }[]}
 */
export const TIME_RANGE_OPTIONS = [
  { value: 'cytd', label: 'CYTD' },
  ...Array.from({ length: TIME_YEAR_LOOKBACK + 1 }, (_, i) => {
    const year = CURRENT_YEAR - i;
    return { value: String(year), label: String(year) };
  }),
];

/** @type {{ from: string, to: string }} */
export const DEFAULT_TIME_WINDOW = { from: 'cytd', to: 'cytd' };

// ─── Title phrase presets ─────────────────────────────────────────────────────
export const PRESET_TITLE_PHRASES = [
  'machine learning',
  'deep learning',
  'artificial intelligence',
  'climate change',
  'sustainability',
  'open science',
];

// ─── API ──────────────────────────────────────────────────────────────────────
export const OPENALEX_BASE = 'https://api.openalex.org';
export const OPENALEX_API_KEY = (import.meta.env.VITE_OPENALEX_API_KEY ?? '').trim();
export const API_KEY_STORAGE = 'geo_informant_openalex_api_key';

export const SELECTS = {
  works: [
    'id',
    'display_name',
    'publication_date',
    'publication_year',
    'primary_location',
    'authorships',
    'primary_topic',
    'topics',
    'abstract_inverted_index',
    'cited_by_count',
    'doi',
    'type',
  ].join(','),

  institutions: [
    'id',
    'display_name',
    'ror',
    'country_code',
    'type',
    'works_count',
    'is_super_system',
  ].join(','),

  topicAutofill: [
    'id',
    'display_name',
    'subfield',
    'field',
    'domain',
  ].join(','),

  subfieldAutofill: [
    'id',
    'display_name',
    'field',
    'domain',
  ].join(','),

  sources: [
    'id',
    'display_name',
    'issn_l',
    'works_count',
    'type',
    'host_organization_name',
  ].join(','),

  preflightCount: 'id',
};
