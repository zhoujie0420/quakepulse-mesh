import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  FALLBACK_QUAKES,
  FALLBACK_EONET_EVENTS,
  TRIAGE_RULES,
  normalizeUsgsGeoJson,
  normalizeEonetEvents,
  scoreHazardSeverity,
  runHazardTriageCycle,
  buildCitizenActionPlan,
  exportSituationReport,
} from '../src/hazard-engine.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

test('Suite 1: USGS GeoJSON & NASA EONET normalization + invalid coordinate/null-property guards', () => {
  const dirtyUsgs = {
    type: 'FeatureCollection',
    features: [
      null,
      { type: 'Feature', id: 'bad_geom', properties: { mag: 5.0 }, geometry: null },
      { type: 'Feature', id: 'nan_coords', properties: { mag: 4.5 }, geometry: { type: 'Point', coordinates: ['bad', 35] } },
      { type: 'Feature', id: 'oob_lat', properties: { mag: 6.2 }, geometry: { type: 'Point', coordinates: [120, 95, 10] } },
      { type: 'Feature', id: 'oob_lon', properties: { mag: 6.2 }, geometry: { type: 'Point', coordinates: [181, 10, 10] } },
      {
        type: 'Feature',
        id: 'null_props_valid_coords',
        properties: null,
        geometry: { type: 'Point', coordinates: [-122.42, 37.77, null] },
      },
      {
        type: 'Feature',
        id: 'valid_quake',
        properties: { mag: 6.4, place: 'Near Coast of Honshu', time: 1700000000000, tsunami: 1, alert: 'orange' },
        geometry: { type: 'Point', coordinates: [142.1, 38.2, 12.5] },
      },
    ],
  };

  const quakes = normalizeUsgsGeoJson(dirtyUsgs);
  assert.equal(quakes.length, 2);
  assert.equal(quakes[0].id, 'null_props_valid_coords');
  assert.equal(quakes[0].magnitude, 0);
  assert.equal(quakes[0].depthKm, 10);
  assert.equal(quakes[1].id, 'valid_quake');
  assert.equal(quakes[1].tsunami, true);
  assert.equal(quakes[1].depthKm, 12.5);

  const dirtyEonet = {
    events: [
      null,
      { id: 'no_geom', title: 'Empty', geometry: [] },
      { id: 'bad_eonet_coords', title: 'Out of Range', categories: null, geometry: [{ type: 'Point', coordinates: [-200, 10] }] },
      {
        id: 'valid_poly_fire',
        title: null,
        categories: [{ id: 'wildfires', title: 'Wildfires' }],
        geometry: [
          {
            type: 'Polygon',
            date: '2026-12-01T12:00:00Z',
            magnitudeValue: 15000,
            magnitudeUnit: 'acres',
            coordinates: [[[-118.0, 34.0], [-118.2, 34.2], [-118.4, 34.0], [-118.0, 34.0]]],
          },
        ],
      },
    ],
  };

  const eonet = normalizeEonetEvents(dirtyEonet);
  assert.equal(eonet.length, 1);
  assert.equal(eonet[0].id, 'valid_poly_fire');
  assert.equal(eonet[0].categoryId, 'wildfires');
  assert.ok(eonet[0].lat >= 34 && eonet[0].lat <= 34.2);
  assert.equal(normalizeUsgsGeoJson(null).length, 0);
  assert.equal(normalizeEonetEvents(undefined).length, 0);
});

test('Suite 2: Composite severity scoring & CRITICAL / ELEVATED / WATCH / NOMINAL tier classification', () => {
  const nowMs = Date.UTC(2026, 11, 7, 12, 0, 0);

  const criticalQuake = {
    id: 'q_crit',
    source: 'usgs',
    kind: 'earthquake',
    title: 'M 7.3 Offshore Megathrust',
    magnitude: 7.3,
    depthKm: 8,
    lat: 38.0,
    lon: 142.0,
    timeMs: nowMs - 30 * 60 * 1000,
    tsunami: true,
  };
  const nearbyEonet = {
    id: 'e_near',
    source: 'eonet',
    kind: 'volcanoes',
    categoryId: 'volcanoes',
    category: 'Volcanoes',
    title: 'Nearby Volcanic Advisory',
    magnitude: null,
    lat: 38.2,
    lon: 141.0,
    timeMs: nowMs - 60 * 60 * 1000,
    tsunami: false,
  };
  const elevatedQuake = {
    id: 'q_elev',
    source: 'usgs',
    kind: 'earthquake',
    title: 'M 6.2 Shallow Inland',
    magnitude: 6.2,
    depthKm: 9,
    lat: 35.7,
    lon: -117.5,
    timeMs: nowMs - 2 * 3600 * 1000,
    tsunami: false,
  };
  const watchQuake = {
    id: 'q_watch',
    source: 'usgs',
    kind: 'earthquake',
    title: 'M 5.1 Moderate',
    magnitude: 5.1,
    depthKm: 20,
    lat: -32.9,
    lon: -72.0,
    timeMs: nowMs - 6 * 3600 * 1000,
    tsunami: false,
  };
  const nominalQuake = {
    id: 'q_nom',
    source: 'usgs',
    kind: 'earthquake',
    title: 'M 2.6 Deep Minor',
    magnitude: 2.6,
    depthKm: 95,
    lat: -37.9,
    lon: 176.2,
    timeMs: nowMs - 20 * 3600 * 1000,
    tsunami: false,
  };

  const critRes = scoreHazardSeverity(criticalQuake, { relatedEvents: [nearbyEonet], nowMs });
  const elevRes = scoreHazardSeverity(elevatedQuake, { relatedEvents: [], nowMs });
  const watchRes = scoreHazardSeverity(watchQuake, { relatedEvents: [], nowMs });
  const nomRes = scoreHazardSeverity(nominalQuake, { relatedEvents: [], nowMs });

  assert.equal(critRes.tier, 'CRITICAL');
  assert.ok(critRes.score >= TRIAGE_RULES.tiers.CRITICAL.minScore);
  assert.equal(critRes.breakdown.tsunami, TRIAGE_RULES.weights.tsunamiBonus);
  assert.ok(critRes.breakdown.multiHazardCluster > 0);

  assert.equal(elevRes.tier, 'ELEVATED');
  assert.equal(watchRes.tier, 'WATCH');
  assert.equal(nomRes.tier, 'NOMINAL');
  assert.ok(critRes.score > elevRes.score && elevRes.score > watchRes.score && watchRes.score > nomRes.score);
});

test('Suite 3: Multi-hazard cycle correlation, citizen action plan, and Markdown situation report', () => {
  const cycle = runHazardTriageCycle({
    quakes: FALLBACK_QUAKES,
    eonet: FALLBACK_EONET_EVENTS,
  });

  assert.equal(cycle.summary.seismicCount, FALLBACK_QUAKES.features.length);
  assert.equal(cycle.summary.eonetCount, FALLBACK_EONET_EVENTS.events.length);
  assert.equal(cycle.summary.totalEvents, FALLBACK_QUAKES.features.length + FALLBACK_EONET_EVENTS.events.length);
  assert.ok(cycle.clusters.length >= 2, 'Expected cross-hazard USGS + EONET clusters in fallback snapshot');
  assert.equal(cycle.summary.globalAlertLevel, 'CRITICAL');

  // Verify sorting descending by score
  for (let i = 1; i < cycle.events.length; i += 1) {
    assert.ok(cycle.events[i - 1].score >= cycle.events[i].score);
  }

  const topEvent = cycle.events[0];
  const plan = buildCitizenActionPlan(topEvent);
  assert.equal(plan.hazardId, topEvent.id);
  assert.equal(plan.tsunamiWarning, true);
  assert.ok(plan.immediateSteps.some((s) => /high ground/i.test(s.text)));
  assert.ok(plan.preparednessSteps.length >= 1);

  const report = exportSituationReport(cycle, { feedMode: 'SNAPSHOT' });
  assert.match(report, /# QuakePulse Mesh — Global Seismic & Natural-Hazard Situation Report/);
  assert.match(report, /## 1\. AI Triage Commander Decision/);
  assert.match(report, /## 4\. Multi-Hazard Proximity Clusters/);
  assert.match(report, /## 5\. Citizen Safety Action Plan/);
  assert.match(report, /- \[ \]/);
});

test('Suite 4: Worldwide Agentic Web MVP Profile 0.3 JSON schema integrity', () => {
  const manifestPath = path.join(ROOT_DIR, 'docs', 'agent-manifest.json');
  const networkPath = path.join(ROOT_DIR, 'docs', 'quakepulse_triage.network.json');
  const wellKnownPath = path.join(ROOT_DIR, 'docs', '.well-known', 'nsdeploy-agent.json');

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const network = JSON.parse(fs.readFileSync(networkPath, 'utf8'));
  const wellKnown = JSON.parse(fs.readFileSync(wellKnownPath, 'utf8'));

  // agent-manifest.json checks
  assert.equal(manifest.networks[0].name, 'quakepulse_triage');
  assert.equal(manifest.networks[0].front_man, 'triage_commander_agent');
  assert.equal(manifest.networks[0].hocon, './quakepulse_triage.network.json');
  assert.ok(manifest.allowed_peers.includes('https://zhoujie0420.github.io/medtrialmesh-web/agent-manifest.json'));
  assert.ok(manifest.allowed_peers.includes('https://zhoujie0420.github.io/opensignal-web/agent-manifest.json'));
  assert.equal(manifest.actions.module, './hazard-engine.mjs');

  // quakepulse_triage.network.json checks (3-agent resolved graph + explicit JSON Schema)
  assert.equal(network.metadata.name, 'quakepulse_triage');
  assert.equal(network.metadata.profile, 'worldwide-agentic-web-mvp-0.3');
  const toolNames = network.tools.map((t) => t.name);
  assert.deepEqual(toolNames, [
    'triage_commander_agent',
    'seismic_ingest_agent',
    'eonet_hazard_correlator',
  ]);
  for (const agentTool of network.tools) {
    assert.equal(agentTool.function.parameters.type, 'object');
    assert.ok(Array.isArray(agentTool.function.parameters.required));
    assert.ok(Object.keys(agentTool.function.parameters.properties).length >= 1);
  }
  assert.ok(network.tools[0].tools.includes('seismic_ingest_agent'));
  assert.ok(network.tools[0].tools.includes('eonet_hazard_correlator'));

  // .well-known/nsdeploy-agent.json checks
  assert.equal(wellKnown.protocol, 'nsdeploy-agent/v1');
  assert.equal(wellKnown.manifest, '/agent-manifest.json');
  assert.equal(wellKnown.profile, 'worldwide-agentic-web-mvp-0.3');
});

test('Suite 5: Byte-for-byte parity between src/hazard-engine.mjs and docs/hazard-engine.mjs', () => {
  const srcBytes = fs.readFileSync(path.join(ROOT_DIR, 'src', 'hazard-engine.mjs'));
  const docsBytes = fs.readFileSync(path.join(ROOT_DIR, 'docs', 'hazard-engine.mjs'));
  assert.equal(Buffer.compare(srcBytes, docsBytes), 0, 'src/hazard-engine.mjs and docs/hazard-engine.mjs must be byte-identical');
});
