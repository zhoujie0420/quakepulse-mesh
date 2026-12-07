import {
  FALLBACK_QUAKES,
  FALLBACK_EONET_EVENTS,
  runHazardTriageCycle,
  buildCitizenActionPlan,
  exportSituationReport,
} from './hazard-engine.mjs';

const USGS_LIVE_URL =
  'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson';
const EONET_LIVE_URL =
  'https://eonet.gsfc.nasa.gov/api/v3/events?limit=12&status=open';

/**
 * Simplified offline-safe equirectangular continent/island polygons ([lon, lat] rings).
 */
const WORLD_COASTLINES = [
  // North America
  [
    [-168, 65], [-162, 55], [-151, 60], [-136, 58], [-125, 49], [-124, 40],
    [-117, 32], [-109, 23], [-105, 19], [-92, 15], [-84, 9], [-78, 8],
    [-83, 15], [-88, 21], [-97, 26], [-90, 29], [-81, 25], [-80, 32],
    [-75, 36], [-70, 42], [-66, 45], [-60, 47], [-55, 52], [-64, 60],
    [-78, 62], [-82, 70], [-95, 74], [-115, 73], [-135, 70], [-156, 71],
    [-168, 65],
  ],
  // Greenland
  [
    [-52, 60], [-43, 60], [-32, 68], [-20, 76], [-25, 82], [-48, 83],
    [-68, 77], [-56, 68], [-52, 60],
  ],
  // South America
  [
    [-78, 9], [-75, 11], [-67, 10], [-61, 10], [-52, 4], [-49, 0],
    [-35, -6], [-38, -14], [-41, -22], [-48, -28], [-54, -34], [-62, -41],
    [-67, -48], [-68, -55], [-74, -52], [-74, -42], [-71, -33], [-70, -18],
    [-77, -12], [-81, -5], [-79, 2], [-78, 9],
  ],
  // Europe
  [
    [-9, 37], [-9, 43], [-2, 44], [-5, 48], [2, 51], [8, 54], [10, 58],
    [5, 61], [15, 68], [28, 71], [32, 69], [28, 60], [21, 55], [14, 54],
    [18, 45], [14, 40], [18, 40], [24, 38], [26, 41], [29, 41], [22, 37],
    [15, 38], [9, 44], [3, 43], [-5, 36], [-9, 37],
  ],
  // UK & Ireland
  [
    [-6, 50], [-5, 55], [-2, 58], [1, 53], [-1, 50], [-6, 50],
  ],
  // Africa
  [
    [-6, 36], [10, 37], [12, 33], [25, 32], [33, 31], [39, 22], [43, 12],
    [51, 12], [47, 2], [40, -5], [40, -15], [35, -24], [28, -33], [18, -35],
    [14, -22], [12, -12], [9, 4], [2, 6], [-8, 5], [-17, 15], [-15, 25],
    [-6, 36],
  ],
  // Madagascar
  [
    [44, -25], [47, -25], [50, -15], [48, -12], [44, -18], [44, -25],
  ],
  // Asia
  [
    [27, 41], [36, 36], [35, 31], [43, 13], [55, 22], [59, 25], [67, 24],
    [73, 19], [77, 8], [81, 16], [89, 22], [94, 18], [98, 12], [103, 2],
    [104, 10], [109, 13], [108, 21], [116, 23], [122, 31], [120, 38],
    [126, 39], [129, 35], [131, 43], [140, 52], [142, 60], [162, 60],
    [172, 64], [178, 67], [160, 70], [130, 72], [105, 76], [85, 73],
    [68, 70], [58, 69], [52, 55], [48, 46], [40, 44], [32, 46], [27, 41],
  ],
  // Japan
  [
    [130, 31], [135, 34], [140, 36], [141, 41], [145, 44], [141, 45],
    [139, 39], [136, 36], [131, 34], [130, 31],
  ],
  // Indonesia / Sumatra / Java / Borneo
  [
    [95, 5], [104, -1], [106, -6], [114, -8], [109, -6], [101, 0], [95, 5],
  ],
  [
    [109, -3], [117, -3], [118, 5], [114, 4], [109, 1], [109, -3],
  ],
  // Australia
  [
    [114, -22], [122, -17], [131, -12], [136, -12], [142, -11], [146, -18],
    [153, -27], [150, -36], [144, -38], [137, -35], [129, -32], [115, -34],
    [114, -22],
  ],
  // New Zealand
  [
    [167, -46], [172, -43], [178, -37], [175, -35], [172, -40], [167, -46],
  ],
];

const state = {
  rawQuakes: FALLBACK_QUAKES,
  rawEonet: FALLBACK_EONET_EVENTS,
  quakesSource: 'snapshot',
  eonetSource: 'snapshot',
  lastFetchIso: new Date().toISOString(),
  demoMode: 'global',
  sourceFilter: 'all', // 'all' | 'seismic' | 'eonet'
  severityFilter: 'ALL', // 'ALL' | 'CRITICAL' | 'ELEVATED'
  sensitivity: 0,
  selectedId: null,
  checkedSteps: new Set(),
  cycle: null,
  visibleEvents: [],
};

const els = {
  feedStatusBadge: document.getElementById('feedStatusBadge'),
  refreshBtn: document.getElementById('refreshBtn'),
  downloadReportBtn: document.getElementById('downloadReportBtn'),
  modeBtns: Array.from(document.querySelectorAll('.mode-btn')),
  filterBtns: Array.from(document.querySelectorAll('.filter-btn')),
  sensitivitySlider: document.getElementById('sensitivitySlider'),
  sensitivityValue: document.getElementById('sensitivityValue'),
  radarCanvas: document.getElementById('radarCanvas'),
  canvasOverlayReadout: document.getElementById('canvasOverlayReadout'),
  radarSubtitle: document.getElementById('radarSubtitle'),
  kpiPosture: document.getElementById('kpiPosture'),
  kpiCritical: document.getElementById('kpiCritical'),
  kpiElevated: document.getElementById('kpiElevated'),
  kpiSeismicCount: document.getElementById('kpiSeismicCount'),
  kpiEonetCount: document.getElementById('kpiEonetCount'),
  kpiClustersCount: document.getElementById('kpiClustersCount'),
  hazardList: document.getElementById('hazardList'),
  feedCountMeta: document.getElementById('feedCountMeta'),
  lastUpdatedMeta: document.getElementById('lastUpdatedMeta'),
  triageDecisionPanel: document.getElementById('triageDecisionPanel'),
  dispatchPriorityBadge: document.getElementById('dispatchPriorityBadge'),
  triageHeadline: document.getElementById('triageHeadline'),
  triageRationale: document.getElementById('triageRationale'),
  selectedSourceTag: document.getElementById('selectedSourceTag'),
  selectedEventTitle: document.getElementById('selectedEventTitle'),
  selectedEventScore: document.getElementById('selectedEventScore'),
  selectedEventMeta: document.getElementById('selectedEventMeta'),
  scoreBreakdown: document.getElementById('scoreBreakdown'),
  clustersList: document.getElementById('clustersList'),
  checklistSubtitle: document.getElementById('checklistSubtitle'),
  checklistProgress: document.getElementById('checklistProgress'),
  checklistSummary: document.getElementById('checklistSummary'),
  actionChecklist: document.getElementById('actionChecklist'),
};

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getFeedModeLabel() {
  if (state.quakesSource === 'live' && state.eonetSource === 'live') {
    return 'LIVE';
  }
  if (state.quakesSource === 'live' || state.eonetSource === 'live') {
    return 'PARTIAL LIVE';
  }
  return 'SNAPSHOT';
}

async function fetchWithTimeout(url, timeoutMs = 6500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { signal: controller.signal });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    return await resp.json();
  } finally {
    clearTimeout(timer);
  }
}

async function refreshLiveFeeds() {
  els.refreshBtn.disabled = true;
  els.refreshBtn.textContent = 'Syncing...';

  const [quakesResult, eonetResult] = await Promise.allSettled([
    fetchWithTimeout(USGS_LIVE_URL),
    fetchWithTimeout(EONET_LIVE_URL),
  ]);

  if (
    quakesResult.status === 'fulfilled' &&
    quakesResult.value &&
    Array.isArray(quakesResult.value.features) &&
    quakesResult.value.features.length > 0
  ) {
    state.rawQuakes = quakesResult.value;
    state.quakesSource = 'live';
  } else {
    state.rawQuakes = FALLBACK_QUAKES;
    state.quakesSource = 'snapshot';
  }

  if (
    eonetResult.status === 'fulfilled' &&
    eonetResult.value &&
    Array.isArray(eonetResult.value.events) &&
    eonetResult.value.events.length > 0
  ) {
    state.rawEonet = eonetResult.value;
    state.eonetSource = 'live';
  } else {
    state.rawEonet = FALLBACK_EONET_EVENTS;
    state.eonetSource = 'snapshot';
  }

  state.lastFetchIso = new Date().toISOString();
  els.refreshBtn.disabled = false;
  els.refreshBtn.textContent = 'Refresh Live Feeds';
  recomputeAndRender();
}

function recomputeAndRender() {
  state.cycle = runHazardTriageCycle({
    quakes: state.rawQuakes,
    eonet: state.rawEonet,
    sensitivity: state.sensitivity,
  });

  state.visibleEvents = state.cycle.events.filter((ev) => {
    if (state.sourceFilter === 'seismic' && ev.source !== 'usgs') return false;
    if (state.sourceFilter === 'eonet' && ev.source !== 'eonet') return false;
    if (state.severityFilter !== 'ALL' && ev.tier !== state.severityFilter) return false;
    return true;
  });

  if (
    !state.selectedId ||
    !state.visibleEvents.some((ev) => ev.id === state.selectedId)
  ) {
    state.selectedId =
      state.visibleEvents.length > 0
        ? state.visibleEvents[0].id
        : state.cycle.events[0]?.id || null;
  }

  renderHeaderAndKpis();
  renderHazardList();
  renderTriagePanel();
  renderChecklist();
}

function renderHeaderAndKpis() {
  const { summary, clusters } = state.cycle;
  const feedMode = getFeedModeLabel();

  els.feedStatusBadge.className = 'status-badge';
  if (feedMode === 'LIVE') {
    els.feedStatusBadge.classList.add('status-live');
    els.feedStatusBadge.textContent = 'LIVE USGS + EONET';
  } else if (feedMode === 'PARTIAL LIVE') {
    els.feedStatusBadge.classList.add('status-partial');
    els.feedStatusBadge.textContent =
      state.quakesSource === 'live' ? 'LIVE USGS / EONET SNAP' : 'USGS SNAP / LIVE EONET';
  } else {
    els.feedStatusBadge.classList.add('status-snapshot');
    els.feedStatusBadge.textContent = 'OFFLINE SNAPSHOT';
  }

  els.kpiPosture.textContent = summary.globalAlertLevel;
  els.kpiPosture.className = `kpi-value tier-text-${summary.globalAlertLevel}`;
  els.kpiCritical.textContent = String(summary.countsByTier.CRITICAL);
  els.kpiElevated.textContent = String(summary.countsByTier.ELEVATED);
  els.kpiSeismicCount.textContent = String(summary.seismicCount);
  els.kpiEonetCount.textContent = String(summary.eonetCount);
  els.kpiClustersCount.textContent = String(clusters.length);

  els.lastUpdatedMeta.textContent = `Updated ${new Date(state.lastFetchIso).toLocaleTimeString()}`;

  els.modeBtns.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === state.demoMode);
  });

  els.filterBtns.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.severity === state.severityFilter);
  });

  els.triageDecisionPanel.classList.toggle('triage-highlight', state.demoMode === 'triage');
  els.sensitivityValue.textContent =
    state.sensitivity > 0 ? `+${state.sensitivity}` : String(state.sensitivity);
}

function renderHazardList() {
  const list = state.visibleEvents;
  els.feedCountMeta.textContent = `${list.length} of ${state.cycle.events.length} events shown`;

  if (list.length === 0) {
    els.hazardList.innerHTML =
      '<div class="empty-state">No events match the current source/severity filter. Adjust severity filter or sensitivity slider.</div>';
    return;
  }

  els.hazardList.innerHTML = list
    .map((ev) => {
      const selectedClass = ev.id === state.selectedId ? ' selected' : '';
      const metric =
        ev.source === 'usgs'
          ? `M${ev.magnitude.toFixed(1)} · ${ev.depthKm} km depth${ev.tsunami ? ' · TSUNAMI' : ''}`
          : `${ev.category}${ev.magnitude !== null ? ` · ${ev.magnitude} ${ev.magnitudeUnit || ''}` : ''}`;

      return `
        <button class="hazard-item${selectedClass}" data-id="${escapeHtml(ev.id)}" type="button" role="listitem">
          <div class="hazard-score-box">
            <span class="hazard-score-num tier-text-${ev.tier}">${ev.score}</span>
            <span class="hazard-score-lbl">SCORE</span>
          </div>
          <div>
            <div class="hazard-title">${escapeHtml(ev.title)}</div>
            <div class="hazard-sub">${escapeHtml(ev.source.toUpperCase())} · ${escapeHtml(metric)} · ${ev.lat.toFixed(2)}, ${ev.lon.toFixed(2)}</div>
          </div>
          <span class="tier-badge tier-${ev.tier}">${ev.tier}</span>
        </button>
      `;
    })
    .join('');

  els.hazardList.querySelectorAll('.hazard-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedId = btn.dataset.id;
      renderHazardList();
      renderTriagePanel();
      renderChecklist();
    });
  });
}

function getSelectedEvent() {
  return (
    state.cycle.events.find((ev) => ev.id === state.selectedId) ||
    state.visibleEvents[0] ||
    state.cycle.events[0] ||
    null
  );
}

function renderTriagePanel() {
  const { aiTriageDecision, clusters } = state.cycle;
  els.dispatchPriorityBadge.textContent = aiTriageDecision.dispatchPriority;
  els.dispatchPriorityBadge.className = `tier-badge tier-${aiTriageDecision.globalAlertLevel}`;
  els.triageHeadline.textContent = aiTriageDecision.headline;
  els.triageRationale.textContent = aiTriageDecision.rationale;

  const selected = getSelectedEvent();
  if (!selected) {
    els.selectedEventTitle.textContent = 'No active event';
    els.selectedEventScore.textContent = '0';
    els.selectedEventMeta.textContent = '--';
    els.scoreBreakdown.innerHTML = '';
  } else {
    els.selectedSourceTag.textContent =
      selected.source === 'usgs' ? 'USGS SEISMIC' : `NASA EONET · ${selected.category.toUpperCase()}`;
    els.selectedEventTitle.textContent = selected.title;
    els.selectedEventScore.textContent = String(selected.score);
    els.selectedEventScore.className = `tier-text-${selected.tier}`;

    const ageHours = Math.max(0, (Date.now() - selected.timeMs) / 3600000);
    const depthOrUnit =
      selected.source === 'usgs'
        ? `M${selected.magnitude} · Depth ${selected.depthKm} km · Tsunami: ${selected.tsunami ? 'YES' : 'NO'}`
        : `Category: ${selected.category}${selected.magnitude !== null ? ` · ${selected.magnitude} ${selected.magnitudeUnit || ''}` : ''}`;
    els.selectedEventMeta.textContent = `${depthOrUnit} · ${selected.lat.toFixed(2)}, ${selected.lon.toFixed(2)} · ${ageHours.toFixed(1)}h ago`;

    const bd = selected.breakdown;
    const rows = [
      { label: 'Mag / Intensity', val: bd.magnitude, max: 55, color: '#38bdf8' },
      { label: 'Shallow Depth', val: bd.shallowDepth, max: 18, color: '#f59e0b' },
      { label: 'Tsunami Flag', val: bd.tsunami, max: 20, color: '#ff3b5c' },
      { label: 'Recency', val: bd.recency, max: 10, color: '#22c55e' },
      { label: 'Cluster Overlap', val: bd.multiHazardCluster, max: 16, color: '#a855f7' },
    ];

    els.scoreBreakdown.innerHTML = rows
      .map((r) => {
        const pct = Math.min(100, Math.round((r.val / r.max) * 100));
        return `
          <div class="breakdown-row">
            <span>${r.label}</span>
            <div class="bar-track">
              <div class="bar-fill" style="width:${pct}%;background:${r.color};"></div>
            </div>
            <span>${r.val}</span>
          </div>
        `;
      })
      .join('');
  }

  if (clusters.length === 0) {
    els.clustersList.innerHTML =
      '<div class="empty-state">No USGS + NASA EONET overlaps within 350 km.</div>';
  } else {
    els.clustersList.innerHTML = clusters
      .slice(0, 5)
      .map(
        (c) => `
          <div class="cluster-item" data-seismic-id="${escapeHtml(c.seismicEvent.id)}">
            <strong>${c.distanceKm} km overlap</strong> (Combined ${c.combinedScore}/100):
            ${escapeHtml(c.seismicEvent.title)} + ${escapeHtml(c.eonetEvent.title)}
          </div>
        `
      )
      .join('');

    els.clustersList.querySelectorAll('.cluster-item').forEach((node) => {
      node.addEventListener('click', () => {
        state.selectedId = node.dataset.seismicId;
        renderHazardList();
        renderTriagePanel();
        renderChecklist();
      });
    });
  }
}

function renderChecklist() {
  const selected = getSelectedEvent();
  const plan = buildCitizenActionPlan(selected);
  const allSteps = [...plan.immediateSteps, ...plan.preparednessSteps];

  els.checklistSubtitle.textContent = `${plan.tier} Protocol`;
  els.checklistSummary.textContent = plan.emergencySummary;

  const completedCount = allSteps.filter((s) =>
    state.checkedSteps.has(`${plan.hazardId || 'base'}:${s.id}`)
  ).length;
  els.checklistProgress.textContent = `${completedCount} / ${allSteps.length} done`;

  els.actionChecklist.innerHTML = allSteps
    .map((step) => {
      const key = `${plan.hazardId || 'base'}:${step.id}`;
      const isChecked = state.checkedSteps.has(key);
      return `
        <li class="checklist-item${isChecked ? ' checked' : ''}">
          <label>
            <input type="checkbox" data-step-key="${escapeHtml(key)}" ${isChecked ? 'checked' : ''} />
            <span><strong>[${escapeHtml(step.priority)}]</strong> ${escapeHtml(step.text)}</span>
          </label>
        </li>
      `;
    })
    .join('');

  els.actionChecklist.querySelectorAll('input[type="checkbox"]').forEach((box) => {
    box.addEventListener('change', () => {
      const key = box.dataset.stepKey;
      if (box.checked) {
        state.checkedSteps.add(key);
      } else {
        state.checkedSteps.delete(key);
      }
      renderChecklist();
    });
  });
}

function projectToCanvas(lat, lon, width, height) {
  const x = ((lon + 180) / 360) * width;
  const y = ((90 - lat) / 180) * height;
  return { x, y };
}

function canvasToLatLon(x, y, width, height) {
  const lon = (x / width) * 360 - 180;
  const lat = 90 - (y / height) * 180;
  return { lat, lon };
}

function drawRadarFrame(timestampMs) {
  const canvas = els.radarCanvas;
  const ctx = canvas.getContext('2d');
  if (!ctx || !state.cycle) {
    requestAnimationFrame(drawRadarFrame);
    return;
  }

  const w = canvas.width;
  const h = canvas.height;
  const t = timestampMs * 0.001;

  // Deep ocean radar background
  const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
  bgGrad.addColorStop(0, '#040914');
  bgGrad.addColorStop(0.5, '#071122');
  bgGrad.addColorStop(1, '#040914');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Equirectangular graticule lines
  ctx.lineWidth = 1;
  for (let lon = -150; lon <= 150; lon += 30) {
    const { x } = projectToCanvas(0, lon, w, h);
    ctx.strokeStyle = lon === 0 ? 'rgba(56, 189, 248, 0.22)' : 'rgba(56, 189, 248, 0.08)';
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const { y } = projectToCanvas(lat, 0, w, h);
    ctx.strokeStyle = lat === 0 ? 'rgba(56, 189, 248, 0.24)' : 'rgba(56, 189, 248, 0.08)';
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Coastlines / landmasses
  ctx.fillStyle = '#0e1b30';
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.34)';
  ctx.lineWidth = 1.1;
  for (const poly of WORLD_COASTLINES) {
    ctx.beginPath();
    poly.forEach(([lon, lat], idx) => {
      const pt = projectToCanvas(lat, lon, w, h);
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Sweeping vertical telemetry beam
  const sweepX = ((t * 58) % (w + 120)) - 60;
  const sweepGrad = ctx.createLinearGradient(sweepX - 55, 0, sweepX + 10, 0);
  sweepGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
  sweepGrad.addColorStop(0.85, 'rgba(56, 189, 248, 0.09)');
  sweepGrad.addColorStop(1, 'rgba(56, 189, 248, 0.28)');
  ctx.fillStyle = sweepGrad;
  ctx.fillRect(sweepX - 55, 0, 65, h);

  // Graticule labels
  ctx.fillStyle = 'rgba(142, 161, 189, 0.55)';
  ctx.font = '10px monospace';
  ctx.fillText('60°N', 6, projectToCanvas(60, -180, w, h).y - 4);
  ctx.fillText('0° EQ', 6, projectToCanvas(0, -180, w, h).y - 4);
  ctx.fillText('60°S', 6, projectToCanvas(-60, -180, w, h).y - 4);

  // Proximity cluster connector arcs
  ctx.save();
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.65)';
  ctx.lineWidth = 1.4;
  for (const cluster of state.cycle.clusters) {
    const evA = state.cycle.events.find((e) => e.id === cluster.seismicEvent.id);
    const evB = state.cycle.events.find((e) => e.id === cluster.eonetEvent.id);
    if (!evA || !evB) continue;
    const pA = projectToCanvas(evA.lat, evA.lon, w, h);
    const pB = projectToCanvas(evB.lat, evB.lon, w, h);
    ctx.beginPath();
    ctx.moveTo(pA.x, pA.y);
    ctx.lineTo(pB.x, pB.y);
    ctx.stroke();
  }
  ctx.restore();

  // Event pins & expanding epicenter pulse rings
  const eventsToDraw = state.visibleEvents;
  const selected = getSelectedEvent();

  for (let i = 0; i < eventsToDraw.length; i += 1) {
    const ev = eventsToDraw[i];
    const { x, y } = projectToCanvas(ev.lat, ev.lon, w, h);

    // Expanding pulse rings for seismic events & high-severity alerts
    if (ev.source === 'usgs' || ev.tier === 'CRITICAL' || ev.tier === 'ELEVATED') {
      const speed = ev.tier === 'CRITICAL' ? 1.15 : 0.72;
      const maxRadius = ev.source === 'usgs' ? 14 + (ev.magnitude || 3) * 4.2 : 22;
      const phase = (t * speed + i * 0.27) % 1;
      const radius = 5 + phase * maxRadius;
      ctx.strokeStyle = ev.color;
      ctx.globalAlpha = (1 - phase) * 0.72;
      ctx.lineWidth = ev.tier === 'CRITICAL' ? 2 : 1.3;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Tsunami warning halo
    if (ev.tsunami) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x, y, 10 + Math.sin(t * 5) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Pin marker: circle for USGS, diamond for EONET
    ctx.fillStyle = ev.color;
    ctx.strokeStyle = '#040914';
    ctx.lineWidth = 1.5;

    if (ev.source === 'eonet') {
      const r = 6;
      ctx.beginPath();
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r, y);
      ctx.lineTo(x, y + r);
      ctx.lineTo(x - r, y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      const r = Math.max(4, Math.min(9.5, 3 + (ev.magnitude || 2.5) * 0.85));
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // Selected event radar crosshair & callout
  if (selected) {
    const { x, y } = projectToCanvas(selected.lat, selected.lon, w, h);
    const pulse = 15 + Math.sin(t * 4) * 2.5;

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.32)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();

    // Bracket reticle
    ctx.strokeStyle = '#e6edf7';
    ctx.lineWidth = 2;
    const b = 6;
    const drawCorner = (cx, cy, dx, dy) => {
      ctx.beginPath();
      ctx.moveTo(cx, cy + dy * b);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + dx * b, cy);
      ctx.stroke();
    };
    drawCorner(x - pulse, y - pulse, 1, 1);
    drawCorner(x + pulse, y - pulse, -1, 1);
    drawCorner(x - pulse, y + pulse, 1, -1);
    drawCorner(x + pulse, y + pulse, -1, -1);

    // Floating label badge
    const label = `${selected.tier} ${selected.score}/100 · ${selected.title.slice(0, 34)}`;
    ctx.font = 'bold 11px monospace';
    const textW = ctx.measureText(label).width;
    const boxW = textW + 14;
    const boxX = Math.min(w - boxW - 8, Math.max(8, x + 18));
    const boxY = Math.max(8, y - 24);

    ctx.fillStyle = 'rgba(7, 11, 18, 0.9)';
    ctx.strokeStyle = selected.color;
    ctx.lineWidth = 1.2;
    ctx.fillRect(boxX, boxY, boxW, 20);
    ctx.strokeRect(boxX, boxY, boxW, 20);

    ctx.fillStyle = '#e6edf7';
    ctx.fillText(label, boxX + 7, boxY + 13.5);
  }

  requestAnimationFrame(drawRadarFrame);
}

function setDemoMode(mode = 'global') {
  const normalizedMode = ['global', 'seismic', 'eonet', 'triage'].includes(mode)
    ? mode
    : 'global';
  state.demoMode = normalizedMode;

  if (normalizedMode === 'global') {
    state.sourceFilter = 'all';
    state.severityFilter = 'ALL';
    els.radarSubtitle.textContent = 'Global multi-hazard radar: USGS M2.5+ & NASA EONET';
  } else if (normalizedMode === 'seismic') {
    state.sourceFilter = 'seismic';
    state.severityFilter = 'ALL';
    els.radarSubtitle.textContent = 'Seismic-only radar: USGS epicenters & tsunami flags';
  } else if (normalizedMode === 'eonet') {
    state.sourceFilter = 'eonet';
    state.severityFilter = 'ALL';
    els.radarSubtitle.textContent = 'NASA EONET radar: wildfires, storms, floods & volcanoes';
  } else if (normalizedMode === 'triage') {
    state.sourceFilter = 'all';
    state.severityFilter = 'ALL';
    els.radarSubtitle.textContent = 'AI Triage Commander: peak severity & 350 km cluster view';
  }

  recomputeAndRender();

  if (normalizedMode === 'triage' && state.cycle.events.length > 0) {
    state.selectedId = state.cycle.events[0].id;
    renderHazardList();
    renderTriagePanel();
    renderChecklist();
  }

  return {
    mode: state.demoMode,
    sourceFilter: state.sourceFilter,
    severityFilter: state.severityFilter,
    sensitivity: state.sensitivity,
    selectedId: state.selectedId,
    totalVisible: state.visibleEvents.length,
    globalAlertLevel: state.cycle.summary.globalAlertLevel,
  };
}

function bindEvents() {
  els.refreshBtn.addEventListener('click', () => {
    refreshLiveFeeds();
  });

  els.downloadReportBtn.addEventListener('click', () => {
    const md = exportSituationReport(state.cycle, { feedMode: getFeedModeLabel() });
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `quakepulse-sitrep-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  });

  els.modeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      setDemoMode(btn.dataset.mode);
    });
  });

  els.filterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.severityFilter = btn.dataset.severity;
      recomputeAndRender();
    });
  });

  els.sensitivitySlider.addEventListener('input', () => {
    state.sensitivity = Number(els.sensitivitySlider.value);
    recomputeAndRender();
  });

  els.radarCanvas.addEventListener('mousemove', (evt) => {
    const rect = els.radarCanvas.getBoundingClientRect();
    const scaleX = els.radarCanvas.width / rect.width;
    const scaleY = els.radarCanvas.height / rect.height;
    const x = (evt.clientX - rect.left) * scaleX;
    const y = (evt.clientY - rect.top) * scaleY;
    const { lat, lon } = canvasToLatLon(x, y, els.radarCanvas.width, els.radarCanvas.height);
    els.canvasOverlayReadout.textContent = `LAT ${lat.toFixed(2)}° · LON ${lon.toFixed(2)}°`;
  });

  els.radarCanvas.addEventListener('click', (evt) => {
    const rect = els.radarCanvas.getBoundingClientRect();
    const scaleX = els.radarCanvas.width / rect.width;
    const scaleY = els.radarCanvas.height / rect.height;
    const clickX = (evt.clientX - rect.left) * scaleX;
    const clickY = (evt.clientY - rect.top) * scaleY;

    let closest = null;
    let bestDist = 26;
    for (const ev of state.visibleEvents) {
      const pt = projectToCanvas(ev.lat, ev.lon, els.radarCanvas.width, els.radarCanvas.height);
      const dist = Math.hypot(pt.x - clickX, pt.y - clickY);
      if (dist < bestDist) {
        bestDist = dist;
        closest = ev;
      }
    }

    if (closest) {
      state.selectedId = closest.id;
      renderHazardList();
      renderTriagePanel();
      renderChecklist();
    }
  });
}

// Expose programmatic demo switcher required by cockpit verification
window.__quakepulseDemo = setDemoMode;

bindEvents();
recomputeAndRender();
requestAnimationFrame(drawRadarFrame);
refreshLiveFeeds();
