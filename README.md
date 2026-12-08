# Geo Informant

A browser-based tool for finding **articles** whose authors are affiliated with selected **institutions** or preloaded **consortia**, and for surfacing **affiliated authors** to commission from — powered by [OpenAlex](https://openalex.org).

**Live (planned):** [https://teowaits.github.io/geo_informant/](https://teowaits.github.io/geo_informant/)

Affiliation filtering uses OpenAlex **`authorships.institutions.lineage`**: each selected institution matches itself **and** its ROR children (labs, hospitals, institutes).

---

## Features

| Feature | Behaviour |
|---------|-----------|
| **Query panel** | Horizontal controls: consortium + institutions, time window, title phrases, topics, journals. |
| **Articles table** | Dense table with expandable rows (authors, topics, abstract, DOI/OpenAlex). |
| **Authors tab** | Authors **affiliated on the paper** with a selected institution/consortium; optional corresponding-only filter. |
| **Institutions tab** | Per selected/consortium institution: affiliated authors, articles, career cites. |
| **Consortium** | Preloaded transformative-agreement consortia (OpenAlex ID + ROR), with `taType` / `capped` in the menu. |
| **Export** | Articles CSV; shared-schema authors CSV; Authors-tab analysis CSV. |

---

## OpenAlex API key

OpenAlex usage is metered. Visitors (and local developers) supply their own key in the UI.

1. Get a free key at [openalex.org/settings/api](https://openalex.org/settings/api).
2. Paste it into **API key** in the app header (stored in `localStorage` in this browser only; sent only to OpenAlex).

**Public deployment rule:** the GitHub Pages build must **never** bake in `VITE_OPENALEX_API_KEY` (or any other OpenAlex key). A shared build-time key would be visible to every visitor and would share one budget across all public traffic. The deploy workflow documents this constraint.

For local optional convenience only:

```bash
cp .env.example .env.local   # gitignored — never commit
# edit .env.local with VITE_OPENALEX_API_KEY=…
```

---

## Running locally

**Requirements:** Node.js 18+ and npm.

```bash
npm install
npm run dev
```

Open [http://localhost:5173/geo_informant/](http://localhost:5173/geo_informant/).

```bash
npm run build
npm run preview
```

---

## How affiliation filtering works

1. Resolves names to stable OpenAlex `I…` IDs (never filters by free-text name).
2. Queries works with `authorships.institutions.lineage:I1|I2|…` so child units under a university/system are included.
3. Always adds `type:article`.

Umbrella organisations (e.g. CSIC, CERCA) can expand to many children via lineage; the UI warns when a selected record is marked `is_super_system`.

---

## Preloaded consortia

Consortia ship as JSON under [`src/consortia/`](src/consortia/). [`src/consortia/index.js`](src/consortia/index.js) loads every `*.json` via `import.meta.glob` — **no manual import list**.

Each file includes:

| Field | Meaning |
|-------|---------|
| `id` | Stable slug (filename without `.json`) |
| `displayName` | Label in the consortium menu |
| `countryHint` | ISO country code used as a soft hint when resolving names |
| `taType` | Agreement type, e.g. `hybrid` or `hybrid+OA` |
| `capped` | `yes` or `no` → shown as `capped` / `no-cap` |
| `members[]` | Institutions with `displayName`, `openalexId`, `ror`, optional metadata |

Menu label example: `CAUL (Council of Australian University Librarians) (51 · hybrid+OA, capped)`.

### Data source

Consortium membership and transformative-agreement metadata are drawn from Wiley’s public institutional / funder open-access pages (affiliation policies & payments), in particular:

- [Institutional & funder payments (Wiley Author Resources)](https://authors.wiley.com/author-resources/Journal-Authors/open-access/affiliation-policies-payments/institutional-funder-payments.html)

That listing is **public**; the members lists packaged here are not proprietary. Member rows are then linked to [OpenAlex](https://openalex.org) institution IDs and [ROR](https://ror.org) for querying. Agreement details were verified as **December 2–26** (see app footer).

Name-only working copy used by resolve scripts: [`scripts/member-names.json`](scripts/member-names.json).

---

## Adding, editing, or removing consortia

### Quick add (already have OpenAlex IDs + ROR)

1. Copy the template: [`templates/consortium.example.json`](templates/consortium.example.json).
2. Save as `src/consortia/<id>.json` (filename must match `"id"`).
3. Fill `displayName`, `taType`, `capped`, and `members` (`openalexId` + `ror` required for search).
4. Restart / refresh the dev server — the new file appears in the menu automatically.

### Add from display names only (resolve scripts)

1. Copy [`templates/member-names.example.json`](templates/member-names.example.json) into (or merge with) [`scripts/member-names.json`](scripts/member-names.json).
2. Optionally add hard overrides in [`scripts/resolve-consortia.mjs`](scripts/resolve-consortia.mjs) when OpenAlex search is ambiguous.
3. Resolve (uses your key’s daily budget; **resume-safe** — skips already linked members):

```bash
export OPENALEX_API_KEY=your_key_here

# Optional: ROR API + Wikidata first (saves OpenAlex search credits)
npm run resolve-via-ror

# Cheap: members that already have ROR but no OpenAlex ID (filter=ror, 1 credit each)
npm run map-ror-to-openalex

# Search remaining unresolved names (resume only — do not set RESOLVE_FORCE=1)
npm run resolve-consortia
```

4. Confirm `src/consortia/<id>.json` looks right. Review artifacts (`scripts/resolve-review.json`) are gitignored.

### Edit a consortium or its institutions

- **Rename / agreement meta:** edit `displayName`, `taType`, or `capped` in `src/consortia/<id>.json` (and keep `scripts/member-names.json` in sync if you use the resolve pipeline).
- **Add an institution:** append a member object with `displayName`, `openalexId`, and `ror`. Look up IDs in [OpenAlex](https://openalex.org) / [ROR](https://ror.org), or add the display name to `member-names.json` and re-run the resolve scripts.
- **Remove an institution:** delete that object from `members` in `src/consortia/<id>.json` (and from `member-names.json` if present).
- **Remove a whole consortium:** delete `src/consortia/<id>.json` and remove its key from `scripts/member-names.json`.

### Ad-hoc institutions in the UI

Without changing JSON, use **Institution search** in the query panel to add or remove individual OpenAlex institutions for a session. Clearing the consortium dropdown removes only members that came from the consortium (`_consortiumId`); manually added institutions stay.

---

## Practical limits

| Cap | Value |
|-----|-------|
| Results per search | 250 |
| Institution IDs per OR clause | 100 |
| Title phrases | 15 |
| Works page size | 200 (falls back to 100) |

---

## Deploy (GitHub Pages)

Repo: [github.com/teowaits/geo_informant](https://github.com/teowaits/geo_informant).  
Workflow: [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) builds on `main` with **no** OpenAlex env secrets.

Enable **Settings → Pages → Source: GitHub Actions** after the first push.

---

## Data & acknowledgements

Created by [teowaits](https://github.com/teowaits).

- Scholarly metadata: **[OpenAlex](https://openalex.org)** (OurResearch), CC0.
- Consortium composition / agreement type: public Wiley institutional & funder OA pages — [Institutional & funder payments](https://authors.wiley.com/author-resources/Journal-Authors/open-access/affiliation-policies-payments/institutional-funder-payments.html). Verified December 2–26.
- Institution identifiers also via [ROR](https://ror.org).

> Priem, J., Piwowar, H., & Orr, R. (2022). OpenAlex: A fully-open index of the world's research. *arXiv*. https://doi.org/10.48550/arXiv.2205.01833
