# QuakePulse Mesh

**Real-Time Global Seismic & Natural-Hazard AI Triage Web App** with full **Worldwide Agentic Web MVP Profile 0.3** conformance (`quakepulse_triage`).

QuakePulse Mesh ingests live zero-key CORS telemetry from the **USGS M2.5+ Earthquake GeoJSON Feed** and **NASA EONET v3 Open Natural Hazards API** (wildfires, severe storms, floods, volcanoes), detects cross-hazard proximity clusters within 350 km, computes composite `0–100` impact scores (`CRITICAL`, `ELEVATED`, `WATCH`, `NOMINAL`), renders an animated equirectangular HTML5 radar cockpit, and generates actionable citizen safety checklists plus downloadable Markdown situation reports.

---

## Architecture & Agentic Web MVP Profile 0.3

- **Network:** `quakepulse_triage`
- **Front Agent:** `triage_commander_agent`
- **Resolved 3-Agent Graph (`docs/quakepulse_triage.network.json`):**
  1. `triage_commander_agent` — coordinates multi-hazard triage, sensitivity tuning, citizen safety plans, and Markdown report synthesis.
  2. `seismic_ingest_agent` — normalizes USGS GeoJSON (`normalizeUsgsGeoJson`), guards malformed coordinates/null properties, and evaluates magnitude, shallow-depth amplification, and tsunami alert flags.
  3. `eonet_hazard_correlator` — normalizes NASA EONET v3 events (`normalizeEonetEvents`) and detects cross-hazard great-circle proximity clusters (`<= 350 km`) around active seismic epicenters.
- **Discovery & Conformance Files:**
  - [`docs/agent-manifest.json`](docs/agent-manifest.json) (includes `allowed_peers` linking `medtrialmesh-web` and `opensignal-web`)
  - [`docs/quakepulse_triage.network.json`](docs/quakepulse_triage.network.json)
  - [`docs/.well-known/nsdeploy-agent.json`](docs/.well-known/nsdeploy-agent.json)

---

## Pure ESM Triage Engine (`src/hazard-engine.mjs` == `docs/hazard-engine.mjs`)

Zero external runtime or test dependencies (`"type": "module"`). Both `src/hazard-engine.mjs` and `docs/hazard-engine.mjs` are maintained byte-identical.

Exported symbols:
- `FALLBACK_QUAKES` — built-in USGS GeoJSON snapshot for offline / fallback execution
- `FALLBACK_EONET_EVENTS` — built-in NASA EONET v3 snapshot with multi-hazard overlap scenarios
- `TRIAGE_RULES` — deterministic tier cutoffs (`CRITICAL >= 75`, `ELEVATED >= 52`, `WATCH >= 30`, `NOMINAL >= 0`), weights, and proximity thresholds
- `normalizeUsgsGeoJson(geojson)` — coordinate range validation (`[-90, 90]`, `[-180, 180]`) and null-property guards
- `normalizeEonetEvents(payload)` — Point & Polygon centroid extraction with invalid-coordinate guards
- `scoreHazardSeverity(hazard, context)` — `0–100` composite severity score from magnitude/intensity, focal depth amplification, tsunami flag, recency decay, and multi-hazard proximity clustering
- `runHazardTriageCycle(input)` — ranks all events, computes cross-hazard clusters, and emits `aiTriageDecision` + `actionPlan`
- `buildCitizenActionPlan(hazardOrCycle)` — tailored emergency & preparedness checklist steps
- `exportSituationReport(triageCycle, options)` — generates a downloadable Markdown Situation Report (`.md`)

---

## Live Interactive Radar Cockpit (`docs/`)

- **Zero external CDN dependencies** — works cleanly offline and on static hosting (e.g., GitHub Pages `/docs`).
- **Live CORS Feeds (with graceful snapshot fallback & status indicator):**
  - `https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson`
  - `https://eonet.gsfc.nasa.gov/api/v3/events?limit=12&status=open`
- **Equirectangular `<canvas>` Radar (`requestAnimationFrame`):**
  - Vector coastlines, lat/lon graticule, sweeping scanline, color-coded USGS/EONET pins, expanding epicenter pulse rings, 350 km cluster arcs, and interactive selected-event crosshair.
- **Interactive Controls:**
  - View mode tabs (`Global`, `Seismic`, `NASA EONET`, `AI Triage`)
  - Severity Filter (`All`, `CRITICAL`, `ELEVATED`)
  - Threshold sensitivity slider (`-15` to `+15`)
  - Interactive Citizen Safety Action Plan checklist
  - One-click **Download Report (.md)**
  - Programmatic cockpit hook: `window.__quakepulseDemo('global' | 'seismic' | 'eonet' | 'triage')`

---

## Local Verification & Testing

```bash
npm run check
npm test
```

Individual checks:

```bash
node --check docs/app.js
node --check docs/hazard-engine.mjs
node --check src/hazard-engine.mjs
node --test tests/*.test.mjs
```

---

## Project Structure

```text
quakepulse-mesh/
├── .gitignore
├── LICENSE
├── README.md
├── package.json
├── src/
│   └── hazard-engine.mjs
├── docs/
│   ├── .well-known/
│   │   └── nsdeploy-agent.json
│   ├── agent-manifest.json
│   ├── quakepulse_triage.network.json
│   ├── hazard-engine.mjs
│   ├── index.html
│   ├── style.css
│   └── app.js
└── tests/
    └── hazard-engine.test.mjs
```

## License

MIT — see [LICENSE](LICENSE).
