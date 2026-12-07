/**
 * QuakePulse Mesh — Pure ESM Global Seismic & Natural-Hazard AI Triage Engine
 * Zero external dependencies. Runs identically in Node.js (tests/CLI) and browsers (docs/).
 */

export const TRIAGE_RULES = Object.freeze({
  version: '0.3.0',
  tiers: Object.freeze({
    CRITICAL: Object.freeze({
      minScore: 75,
      label: 'CRITICAL',
      color: '#ff3b5c',
      dispatchPriority: 'P1-IMMEDIATE',
    }),
    ELEVATED: Object.freeze({
      minScore: 52,
      label: 'ELEVATED',
      color: '#f59e0b',
      dispatchPriority: 'P2-URGENT',
    }),
    WATCH: Object.freeze({
      minScore: 30,
      label: 'WATCH',
      color: '#38bdf8',
      dispatchPriority: 'P3-MONITOR',
    }),
    NOMINAL: Object.freeze({
      minScore: 0,
      label: 'NOMINAL',
      color: '#22c55e',
      dispatchPriority: 'P4-ROUTINE',
    }),
  }),
  thresholds: Object.freeze({
    shallowDepthKm: 30,
    veryShallowDepthKm: 10,
    proximityClusterKm: 350,
    aftershockClusterKm: 150,
    recentWindowHours: 24,
  }),
  weights: Object.freeze({
    magnitudeMax: 46,
    shallowDepthMax: 18,
    tsunamiBonus: 20,
    recencyMax: 10,
    multiHazardClusterMax: 16,
  }),
});

const EARTH_RADIUS_KM = 6371;
const SNAPSHOT_EPOCH_MS = Date.now();

/**
 * Built-in fallback USGS GeoJSON snapshot used when offline or when CORS/network fails.
 * Includes a realistic spread across CRITICAL, ELEVATED, WATCH, and NOMINAL tiers.
 */
export const FALLBACK_QUAKES = {
  type: 'FeatureCollection',
  metadata: {
    generated: SNAPSHOT_EPOCH_MS,
    title: 'QuakePulse Mesh Offline Snapshot — USGS M2.5+ Global Seismic Feed',
    status: 200,
    count: 8,
  },
  features: [
    {
      type: 'Feature',
      id: 'qp_snap_jp_01',
      properties: {
        mag: 7.2,
        place: '68 km ESE of Sendai, Japan',
        time: SNAPSHOT_EPOCH_MS - 35 * 60 * 1000,
        tsunami: 1,
        alert: 'red',
        sig: 980,
        title: 'M 7.2 - 68 km ESE of Sendai, Japan',
        url: 'https://earthquake.usgs.gov/earthquakes/map/',
      },
      geometry: { type: 'Point', coordinates: [141.68, 38.05, 11.4] },
    },
    {
      type: 'Feature',
      id: 'qp_snap_ca_02',
      properties: {
        mag: 6.3,
        place: '18 km NE of Ridgecrest, California',
        time: SNAPSHOT_EPOCH_MS - 2 * 3600 * 1000,
        tsunami: 0,
        alert: 'orange',
        sig: 760,
        title: 'M 6.3 - 18 km NE of Ridgecrest, California',
        url: 'https://earthquake.usgs.gov/earthquakes/map/',
      },
      geometry: { type: 'Point', coordinates: [-117.52, 35.74, 7.8] },
    },
    {
      type: 'Feature',
      id: 'qp_snap_id_03',
      properties: {
        mag: 6.1,
        place: '104 km SSW of Padang, Indonesia',
        time: SNAPSHOT_EPOCH_MS - 4.5 * 3600 * 1000,
        tsunami: 1,
        alert: 'yellow',
        sig: 690,
        title: 'M 6.1 - 104 km SSW of Padang, Indonesia',
        url: 'https://earthquake.usgs.gov/earthquakes/map/',
      },
      geometry: { type: 'Point', coordinates: [99.85, -1.78, 19.2] },
    },
    {
      type: 'Feature',
      id: 'qp_snap_cl_04',
      properties: {
        mag: 5.5,
        place: '42 km WNW of Valparaiso, Chile',
        time: SNAPSHOT_EPOCH_MS - 6 * 3600 * 1000,
        tsunami: 0,
        alert: 'green',
        sig: 470,
        title: 'M 5.5 - 42 km WNW of Valparaiso, Chile',
        url: 'https://earthquake.usgs.gov/earthquakes/map/',
      },
      geometry: { type: 'Point', coordinates: [-72.02, -32.91, 24.5] },
    },
    {
      type: 'Feature',
      id: 'qp_snap_ak_05',
      properties: {
        mag: 5.1,
        place: '88 km S of Sand Point, Alaska',
        time: SNAPSHOT_EPOCH_MS - 9 * 3600 * 1000,
        tsunami: 0,
        alert: null,
        sig: 400,
        title: 'M 5.1 - 88 km S of Sand Point, Alaska',
        url: 'https://earthquake.usgs.gov/earthquakes/map/',
      },
      geometry: { type: 'Point', coordinates: [-160.41, 54.55, 33.0] },
    },
    {
      type: 'Feature',
      id: 'qp_snap_gr_06',
      properties: {
        mag: 4.4,
        place: '26 km SW of Heraklion, Greece',
        time: SNAPSHOT_EPOCH_MS - 12 * 3600 * 1000,
        tsunami: 0,
        alert: null,
        sig: 298,
        title: 'M 4.4 - 26 km SW of Heraklion, Greece',
        url: 'https://earthquake.usgs.gov/earthquakes/map/',
      },
      geometry: { type: 'Point', coordinates: [24.89, 35.16, 14.0] },
    },
    {
      type: 'Feature',
      id: 'qp_snap_tw_07',
      properties: {
        mag: 4.8,
        place: '34 km E of Hualien City, Taiwan',
        time: SNAPSHOT_EPOCH_MS - 7 * 3600 * 1000,
        tsunami: 0,
        alert: null,
        sig: 354,
        title: 'M 4.8 - 34 km E of Hualien City, Taiwan',
        url: 'https://earthquake.usgs.gov/earthquakes/map/',
      },
      geometry: { type: 'Point', coordinates: [121.95, 23.97, 16.5] },
    },
    {
      type: 'Feature',
      id: 'qp_snap_nz_08',
      properties: {
        mag: 3.1,
        place: '19 km N of Rotorua, New Zealand',
        time: SNAPSHOT_EPOCH_MS - 19 * 3600 * 1000,
        tsunami: 0,
        alert: null,
        sig: 148,
        title: 'M 3.1 - 19 km N of Rotorua, New Zealand',
        url: 'https://earthquake.usgs.gov/earthquakes/map/',
      },
      geometry: { type: 'Point', coordinates: [176.27, -37.96, 82.0] },
    },
  ],
};

/**
 * Built-in fallback NASA EONET v3 natural-hazard snapshot.
 * Includes events geographically proximate to seismic zones to demonstrate multi-hazard clustering.
 */
export const FALLBACK_EONET_EVENTS = {
  title: 'QuakePulse Mesh Offline Snapshot — NASA EONET v3 Open Natural Hazards',
  description: 'Curated fallback EONET wildfires, severe storms, and volcanic events.',
  events: [
    {
      id: 'EONET_SNAP_WF_01',
      title: 'Sierra Foothills Complex Wildfire, California',
      link: 'https://eonet.gsfc.nasa.gov/api/v3/events',
      categories: [{ id: 'wildfires', title: 'Wildfires' }],
      sources: [{ id: 'IRWIN', url: 'https://irwin.doi.gov/' }],
      geometry: [
        {
          magnitudeValue: 42500,
          magnitudeUnit: 'acres',
          date: new Date(SNAPSHOT_EPOCH_MS - 3 * 3600 * 1000).toISOString(),
          type: 'Point',
          coordinates: [-118.42, 36.12],
        },
      ],
    },
    {
      id: 'EONET_SNAP_VOL_02',
      title: 'Mt. Zao & Offshore Volcanic Plume Advisory, Tohoku',
      link: 'https://eonet.gsfc.nasa.gov/api/v3/events',
      categories: [{ id: 'volcanoes', title: 'Volcanoes' }],
      sources: [{ id: 'SIVolcano', url: 'https://volcano.si.edu/' }],
      geometry: [
        {
          magnitudeValue: null,
          magnitudeUnit: null,
          date: new Date(SNAPSHOT_EPOCH_MS - 2.5 * 3600 * 1000).toISOString(),
          type: 'Point',
          coordinates: [140.44, 38.14],
        },
      ],
    },
    {
      id: 'EONET_SNAP_STM_03',
      title: 'Western Pacific Typhoon Corridor System',
      link: 'https://eonet.gsfc.nasa.gov/api/v3/events',
      categories: [{ id: 'severeStorms', title: 'Severe Storms' }],
      sources: [{ id: 'JTWC', url: 'https://www.metoc.navy.mil/jtwc/' }],
      geometry: [
        {
          magnitudeValue: 85,
          magnitudeUnit: 'kts',
          date: new Date(SNAPSHOT_EPOCH_MS - 4 * 3600 * 1000).toISOString(),
          type: 'Point',
          coordinates: [122.9, 23.1],
        },
      ],
    },
    {
      id: 'EONET_SNAP_FLD_04',
      title: 'West Sumatra Monsoon Flash Flood Basin',
      link: 'https://eonet.gsfc.nasa.gov/api/v3/events',
      categories: [{ id: 'floods', title: 'Floods' }],
      sources: [{ id: 'GDACS', url: 'https://www.gdacs.org/' }],
      geometry: [
        {
          magnitudeValue: null,
          magnitudeUnit: null,
          date: new Date(SNAPSHOT_EPOCH_MS - 8 * 3600 * 1000).toISOString(),
          type: 'Point',
          coordinates: [100.38, -0.95],
        },
      ],
    },
    {
      id: 'EONET_SNAP_WF_05',
      title: 'Aegean Peninsula Brush & Forest Fire',
      link: 'https://eonet.gsfc.nasa.gov/api/v3/events',
      categories: [{ id: 'wildfires', title: 'Wildfires' }],
      sources: [{ id: 'NASA_LANCE', url: 'https://lance.modaps.eosdis.nasa.gov/' }],
      geometry: [
        {
          magnitudeValue: 6400,
          magnitudeUnit: 'acres',
          date: new Date(SNAPSHOT_EPOCH_MS - 14 * 3600 * 1000).toISOString(),
          type: 'Point',
          coordinates: [25.22, 35.31],
        },
      ],
    },
    {
      id: 'EONET_SNAP_ICE_06',
      title: 'Southern Ocean Iceberg Drift A-84B',
      link: 'https://eonet.gsfc.nasa.gov/api/v3/events',
      categories: [{ id: 'seaLakeIce', title: 'Sea and Lake Ice' }],
      sources: [{ id: 'NATICE', url: 'https://usicecenter.gov/' }],
      geometry: [
        {
          magnitudeValue: 18,
          magnitudeUnit: 'NM',
          date: new Date(SNAPSHOT_EPOCH_MS - 30 * 3600 * 1000).toISOString(),
          type: 'Point',
          coordinates: [-52.4, -61.8],
        },
      ],
    },
  ],
};

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

function toFiniteNumber(value, fallback = null) {
  if (value === null || value === undefined || value === '') return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function isValidLatLon(lat, lon) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}

/**
 * Great-circle Haversine distance in kilometers between two coordinates.
 */
export function haversineDistanceKm(lat1, lon1, lat2, lon2) {
  if (!isValidLatLon(lat1, lon1) || !isValidLatLon(lat2, lon2)) {
    return Infinity;
  }
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

/**
 * Normalizes a USGS GeoJSON FeatureCollection (or array of features) into canonical hazard records.
 * Guards against null properties, missing geometries, NaN values, and out-of-range coordinates.
 */
export function normalizeUsgsGeoJson(geojson) {
  if (!geojson || typeof geojson !== 'object') {
    return [];
  }

  const features = Array.isArray(geojson)
    ? geojson
    : Array.isArray(geojson.features)
      ? geojson.features
      : [];

  const normalized = [];

  for (let i = 0; i < features.length; i += 1) {
    const feature = features[i];
    if (!feature || typeof feature !== 'object') continue;

    const geometry = feature.geometry;
    if (!geometry || typeof geometry !== 'object' || !Array.isArray(geometry.coordinates)) {
      continue;
    }

    const coords = geometry.coordinates;
    if (coords.length < 2) continue;

    const lon = toFiniteNumber(coords[0]);
    const lat = toFiniteNumber(coords[1]);
    if (!isValidLatLon(lat, lon)) continue;

    const rawDepth = coords.length >= 3 ? toFiniteNumber(coords[2], 10) : 10;
    const depthKm = Math.max(0, round1(rawDepth));

    const props =
      feature.properties && typeof feature.properties === 'object' ? feature.properties : {};

    const mag = toFiniteNumber(props.mag, 0);
    const timeMs = toFiniteNumber(props.time, SNAPSHOT_EPOCH_MS);
    const place =
      typeof props.place === 'string' && props.place.trim().length > 0
        ? props.place.trim()
        : `${lat.toFixed(2)}, ${lon.toFixed(2)}`;
    const title =
      typeof props.title === 'string' && props.title.trim().length > 0
        ? props.title.trim()
        : `M ${round1(mag)} - ${place}`;

    normalized.push({
      id: String(feature.id || `usgs_${i}_${Math.round(timeMs)}`),
      source: 'usgs',
      kind: 'earthquake',
      category: 'Earthquakes',
      categoryId: 'earthquakes',
      title,
      place,
      magnitude: round1(mag),
      depthKm,
      lat: round1(lat * 100) / 100,
      lon: round1(lon * 100) / 100,
      timeMs,
      tsunami: props.tsunami === 1 || props.tsunami === true,
      alert: typeof props.alert === 'string' ? props.alert : null,
      significance: toFiniteNumber(props.sig, 0),
      url: typeof props.url === 'string' ? props.url : null,
    });
  }

  return normalized;
}

function extractPointCoordinates(geomEntry) {
  if (!geomEntry || typeof geomEntry !== 'object' || !Array.isArray(geomEntry.coordinates)) {
    return null;
  }

  if (geomEntry.type === 'Polygon' && Array.isArray(geomEntry.coordinates[0])) {
    const ring = geomEntry.coordinates[0];
    if (ring.length === 0) return null;
    let sumLon = 0;
    let sumLat = 0;
    let count = 0;
    for (const pt of ring) {
      if (!Array.isArray(pt) || pt.length < 2) continue;
      const pLon = toFiniteNumber(pt[0]);
      const pLat = toFiniteNumber(pt[1]);
      if (isValidLatLon(pLat, pLon)) {
        sumLon += pLon;
        sumLat += pLat;
        count += 1;
      }
    }
    if (count === 0) return null;
    return { lon: sumLon / count, lat: sumLat / count };
  }

  const lon = toFiniteNumber(geomEntry.coordinates[0]);
  const lat = toFiniteNumber(geomEntry.coordinates[1]);
  if (!isValidLatLon(lat, lon)) return null;
  return { lon, lat };
}

/**
 * Normalizes a NASA EONET v3 events payload (or event array) into canonical hazard records.
 * Guards against null properties, empty geometries, and invalid coordinates.
 */
export function normalizeEonetEvents(payload) {
  if (!payload || typeof payload !== 'object') {
    return [];
  }

  const events = Array.isArray(payload)
    ? payload
    : Array.isArray(payload.events)
      ? payload.events
      : [];

  const normalized = [];

  for (let i = 0; i < events.length; i += 1) {
    const event = events[i];
    if (!event || typeof event !== 'object') continue;

    const geomList = Array.isArray(event.geometry)
      ? event.geometry
      : Array.isArray(event.geometries)
        ? event.geometries
        : [];

    let chosenGeom = null;
    let chosenCoords = null;
    for (let g = geomList.length - 1; g >= 0; g -= 1) {
      const candidate = geomList[g];
      const coords = extractPointCoordinates(candidate);
      if (coords) {
        chosenGeom = candidate;
        chosenCoords = coords;
        break;
      }
    }

    if (!chosenCoords) continue;

    const categories = Array.isArray(event.categories) ? event.categories : [];
    const primaryCat =
      categories[0] && typeof categories[0] === 'object' ? categories[0] : {};
    const categoryId =
      typeof primaryCat.id === 'string' && primaryCat.id.trim().length > 0
        ? primaryCat.id.trim()
        : 'naturalHazard';
    const categoryTitle =
      typeof primaryCat.title === 'string' && primaryCat.title.trim().length > 0
        ? primaryCat.title.trim()
        : 'Natural Hazard';

    const parsedDateMs = chosenGeom && chosenGeom.date ? Date.parse(chosenGeom.date) : NaN;
    const timeMs = Number.isFinite(parsedDateMs) ? parsedDateMs : SNAPSHOT_EPOCH_MS;

    const title =
      typeof event.title === 'string' && event.title.trim().length > 0
        ? event.title.trim()
        : `${categoryTitle} Event`;

    const magnitudeValue = chosenGeom ? toFiniteNumber(chosenGeom.magnitudeValue, null) : null;
    const magnitudeUnit =
      chosenGeom && typeof chosenGeom.magnitudeUnit === 'string'
        ? chosenGeom.magnitudeUnit
        : null;

    normalized.push({
      id: String(event.id || `eonet_${i}_${Math.round(timeMs)}`),
      source: 'eonet',
      kind: categoryId,
      category: categoryTitle,
      categoryId,
      title,
      place: title,
      magnitude: magnitudeValue,
      magnitudeUnit,
      depthKm: null,
      lat: round1(chosenCoords.lat * 100) / 100,
      lon: round1(chosenCoords.lon * 100) / 100,
      timeMs,
      tsunami: false,
      alert: null,
      url: typeof event.link === 'string' ? event.link : null,
    });
  }

  return normalized;
}

function classifyTier(score, sensitivity = 0, rules = TRIAGE_RULES) {
  const shift = clamp(toFiniteNumber(sensitivity, 0), -20, 20);
  const criticalCut = clamp(rules.tiers.CRITICAL.minScore - shift, 50, 95);
  const elevatedCut = clamp(rules.tiers.ELEVATED.minScore - shift, 30, criticalCut - 5);
  const watchCut = clamp(rules.tiers.WATCH.minScore - shift, 10, elevatedCut - 5);

  if (score >= criticalCut) return 'CRITICAL';
  if (score >= elevatedCut) return 'ELEVATED';
  if (score >= watchCut) return 'WATCH';
  return 'NOMINAL';
}

function computeProximityClusterBonus(hazard, relatedEvents, rules = TRIAGE_RULES) {
  if (!Array.isArray(relatedEvents) || relatedEvents.length === 0) {
    return { bonus: 0, correlatedIds: [], nearestDistanceKm: null };
  }

  const maxRadius = rules.thresholds.proximityClusterKm;
  const aftershockRadius = rules.thresholds.aftershockClusterKm;
  const correlatedIds = [];
  let nearestDistanceKm = null;
  let crossHazardScore = 0;
  let sameDomainScore = 0;

  for (const other of relatedEvents) {
    if (!other || other.id === hazard.id) continue;
    const dist = haversineDistanceKm(hazard.lat, hazard.lon, other.lat, other.lon);
    if (!Number.isFinite(dist)) continue;

    const isCrossDomain = other.source !== hazard.source;
    const threshold = isCrossDomain ? maxRadius : aftershockRadius;

    if (dist <= threshold) {
      correlatedIds.push(other.id);
      if (nearestDistanceKm === null || dist < nearestDistanceKm) {
        nearestDistanceKm = round1(dist);
      }
      const proximityWeight = 1 - dist / threshold;
      if (isCrossDomain) {
        crossHazardScore += 6 + proximityWeight * 6;
      } else {
        sameDomainScore += 2 + proximityWeight * 3;
      }
    }
  }

  const bonus = clamp(
    round1(Math.min(12, crossHazardScore) + Math.min(6, sameDomainScore)),
    0,
    rules.weights.multiHazardClusterMax
  );

  return { bonus, correlatedIds, nearestDistanceKm };
}

function getEonetCategoryBaseScore(categoryId) {
  switch (categoryId) {
    case 'volcanoes':
      return 46;
    case 'severeStorms':
      return 44;
    case 'floods':
    case 'landslides':
      return 40;
    case 'wildfires':
      return 38;
    case 'drought':
    case 'dustHaze':
      return 28;
    case 'seaLakeIce':
      return 22;
    default:
      return 30;
  }
}

/**
 * Scores composite hazard severity (0-100) and assigns tier:
 * CRITICAL | ELEVATED | WATCH | NOMINAL.
 */
export function scoreHazardSeverity(hazard, context = {}) {
  const opts = Array.isArray(context) ? { relatedEvents: context } : context || {};
  const rules = opts.rules || TRIAGE_RULES;
  const nowMs = toFiniteNumber(opts.nowMs, Date.now());
  const sensitivity = toFiniteNumber(opts.sensitivity, 0);
  const relatedEvents = Array.isArray(opts.relatedEvents) ? opts.relatedEvents : [];

  if (!hazard || typeof hazard !== 'object') {
    return {
      score: 0,
      tier: 'NOMINAL',
      dispatchPriority: rules.tiers.NOMINAL.dispatchPriority,
      color: rules.tiers.NOMINAL.color,
      breakdown: {
        magnitude: 0,
        shallowDepth: 0,
        tsunami: 0,
        recency: 0,
        multiHazardCluster: 0,
      },
      correlatedIds: [],
      nearestClusterKm: null,
    };
  }

  const ageHours = Math.max(0, (nowMs - toFiniteNumber(hazard.timeMs, nowMs)) / 3600000);
  const recencyPts = round1(clamp(rules.weights.recencyMax * Math.exp(-ageHours / 14), 0, rules.weights.recencyMax));
  const clusterInfo = computeProximityClusterBonus(hazard, relatedEvents, rules);

  let magnitudePts = 0;
  let shallowDepthPts = 0;
  let tsunamiPts = 0;

  if (hazard.source === 'usgs' || hazard.kind === 'earthquake') {
    const mag = Math.max(0, toFiniteNumber(hazard.magnitude, 0));
    magnitudePts = round1(
      clamp(((mag - 1.5) / 6.5) * rules.weights.magnitudeMax, 0, rules.weights.magnitudeMax)
    );

    const depth = Math.max(0, toFiniteNumber(hazard.depthKm, 35));
    let depthFactor = 0;
    if (depth <= rules.thresholds.veryShallowDepthKm) {
      depthFactor = 1;
    } else if (depth <= 70) {
      depthFactor = 1 - ((depth - 10) / 60) * 0.75;
    } else {
      depthFactor = Math.max(0, 0.25 * (1 - (depth - 70) / 230));
    }
    const magScale = clamp((mag - 2.0) / 4.0, 0.25, 1);
    shallowDepthPts = round1(depthFactor * magScale * rules.weights.shallowDepthMax);

    tsunamiPts = hazard.tsunami ? rules.weights.tsunamiBonus : 0;
  } else {
    const basePts = getEonetCategoryBaseScore(hazard.categoryId || hazard.kind);
    let intensityPts = 0;
    const mv = toFiniteNumber(hazard.magnitude, null);
    if (mv !== null && mv > 0) {
      if (hazard.categoryId === 'severeStorms') {
        intensityPts = clamp((mv / 130) * 18, 2, 18);
      } else if (hazard.categoryId === 'wildfires') {
        intensityPts = clamp((Math.log10(mv + 1) / 5.5) * 16, 2, 16);
      } else {
        intensityPts = clamp((Math.log10(mv + 1) / 4) * 10, 1, 10);
      }
    }
    magnitudePts = round1(basePts + intensityPts);
  }

  const rawTotal = magnitudePts + shallowDepthPts + tsunamiPts + recencyPts + clusterInfo.bonus;
  const score = Math.round(clamp(rawTotal, 0, 100));
  const tier = classifyTier(score, sensitivity, rules);
  const tierMeta = rules.tiers[tier];

  return {
    score,
    tier,
    dispatchPriority: tierMeta.dispatchPriority,
    color: tierMeta.color,
    breakdown: {
      magnitude: magnitudePts,
      shallowDepth: shallowDepthPts,
      tsunami: tsunamiPts,
      recency: recencyPts,
      multiHazardCluster: clusterInfo.bonus,
    },
    correlatedIds: clusterInfo.correlatedIds,
    nearestClusterKm: clusterInfo.nearestDistanceKm,
  };
}

/**
 * Runs a full multi-hazard AI triage cycle across USGS seismic and NASA EONET events.
 * Detects cross-hazard proximity clusters, ranks prioritized events, and outputs citizen guidance.
 */
export function runHazardTriageCycle(input = {}) {
  const nowMs = toFiniteNumber(input.nowMs, Date.now());
  const sensitivity = clamp(toFiniteNumber(input.sensitivity, 0), -20, 20);
  const proximityKm = toFiniteNumber(
    input.proximityKm,
    TRIAGE_RULES.thresholds.proximityClusterKm
  );

  const rawQuakes = input.quakes !== undefined ? input.quakes : FALLBACK_QUAKES;
  const rawEonet = input.eonet !== undefined ? input.eonet : FALLBACK_EONET_EVENTS;

  const normalizedQuakes = Array.isArray(rawQuakes) && rawQuakes.every((q) => q && q.source === 'usgs')
    ? rawQuakes.filter((q) => isValidLatLon(q.lat, q.lon))
    : normalizeUsgsGeoJson(rawQuakes);

  const normalizedEonet = Array.isArray(rawEonet) && rawEonet.every((e) => e && e.source === 'eonet')
    ? rawEonet.filter((e) => isValidLatLon(e.lat, e.lon))
    : normalizeEonetEvents(rawEonet);

  const allEvents = [...normalizedQuakes, ...normalizedEonet];

  const scoredEvents = allEvents.map((event) => {
    const assessment = scoreHazardSeverity(event, {
      relatedEvents: allEvents,
      nowMs,
      sensitivity,
    });
    return {
      ...event,
      ...assessment,
    };
  });

  scoredEvents.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.timeMs - a.timeMs;
  });

  const clusters = [];
  const seenPairs = new Set();
  for (let i = 0; i < scoredEvents.length; i += 1) {
    for (let j = i + 1; j < scoredEvents.length; j += 1) {
      const a = scoredEvents[i];
      const b = scoredEvents[j];
      if (a.source === b.source) continue;
      const dist = haversineDistanceKm(a.lat, a.lon, b.lat, b.lon);
      if (dist <= proximityKm) {
        const key = [a.id, b.id].sort().join('::');
        if (seenPairs.has(key)) continue;
        seenPairs.add(key);
        clusters.push({
          id: `cluster_${clusters.length + 1}`,
          distanceKm: round1(dist),
          combinedScore: Math.min(100, Math.round((a.score + b.score) / 2 + 12)),
          seismicEvent: a.source === 'usgs' ? { id: a.id, title: a.title, score: a.score, tier: a.tier } : { id: b.id, title: b.title, score: b.score, tier: b.tier },
          eonetEvent: a.source === 'eonet' ? { id: a.id, title: a.title, category: a.category, score: a.score, tier: a.tier } : { id: b.id, title: b.title, category: b.category, score: b.score, tier: b.tier },
        });
      }
    }
  }

  clusters.sort((a, b) => a.distanceKm - b.distanceKm);

  const countsByTier = {
    CRITICAL: 0,
    ELEVATED: 0,
    WATCH: 0,
    NOMINAL: 0,
  };
  for (const ev of scoredEvents) {
    countsByTier[ev.tier] = (countsByTier[ev.tier] || 0) + 1;
  }

  const topHazard = scoredEvents.length > 0 ? scoredEvents[0] : null;
  const globalAlertLevel =
    countsByTier.CRITICAL > 0
      ? 'CRITICAL'
      : countsByTier.ELEVATED > 0
        ? 'ELEVATED'
        : countsByTier.WATCH > 0
          ? 'WATCH'
          : 'NOMINAL';

  const leadTierMeta = TRIAGE_RULES.tiers[globalAlertLevel];
  const aiTriageDecision = {
    globalAlertLevel,
    dispatchPriority: leadTierMeta.dispatchPriority,
    leadHazardId: topHazard ? topHazard.id : null,
    headline: topHazard
      ? `${globalAlertLevel} posture: ${topHazard.title} (score ${topHazard.score}/100)`
      : 'NOMINAL posture: No active hazards above threshold',
    rationale: topHazard
      ? buildTriageRationale(topHazard, clusters, countsByTier)
      : 'All monitored seismic and EONET telemetry channels remain nominal.',
    recommendedAgents: [
      'triage_commander_agent',
      'seismic_ingest_agent',
      'eonet_hazard_correlator',
    ],
    correlatedClustersCount: clusters.length,
  };

  const actionPlan = buildCitizenActionPlan(topHazard);

  return {
    generatedAt: new Date(nowMs).toISOString(),
    rulesVersion: TRIAGE_RULES.version,
    sensitivity,
    summary: {
      totalEvents: scoredEvents.length,
      seismicCount: normalizedQuakes.length,
      eonetCount: normalizedEonet.length,
      countsByTier,
      globalAlertLevel,
      topHazardId: topHazard ? topHazard.id : null,
    },
    events: scoredEvents,
    clusters,
    aiTriageDecision,
    actionPlan,
  };
}

function buildTriageRationale(topHazard, clusters, countsByTier) {
  const parts = [];
  if (topHazard.source === 'usgs') {
    parts.push(
      `Peak seismic signal M${topHazard.magnitude} at ${topHazard.depthKm} km depth`
    );
    if (topHazard.tsunami) {
      parts.push('with active tsunami advisory flag');
    }
  } else {
    parts.push(`Peak natural-hazard event (${topHazard.category}) scored ${topHazard.score}/100`);
  }

  if (clusters.length > 0) {
    parts.push(
      `and ${clusters.length} cross-hazard seismic/EONET proximity cluster(s) within ${TRIAGE_RULES.thresholds.proximityClusterKm} km`
    );
  }

  parts.push(
    `(${countsByTier.CRITICAL} CRITICAL, ${countsByTier.ELEVATED} ELEVATED, ${countsByTier.WATCH} WATCH).`
  );

  return parts.join(' ');
}

/**
 * Builds a structured citizen safety action plan checklist for a hazard or triage cycle.
 */
export function buildCitizenActionPlan(hazardOrCycle) {
  const hazard =
    hazardOrCycle && Array.isArray(hazardOrCycle.events)
      ? hazardOrCycle.events[0] || null
      : hazardOrCycle || null;

  if (!hazard) {
    return {
      hazardId: null,
      title: 'Global Baseline Readiness',
      tier: 'NOMINAL',
      score: 0,
      kind: 'baseline',
      tsunamiWarning: false,
      immediateSteps: [
        {
          id: 'base_1',
          priority: 'ROUTINE',
          category: 'Preparedness',
          text: 'Verify 72-hour go-bag water (3L/person/day), medications, and offline battery bank.',
        },
        {
          id: 'base_2',
          priority: 'ROUTINE',
          category: 'Communications',
          text: 'Confirm local emergency alert notifications and family rally point.',
        },
      ],
      preparednessSteps: [
        {
          id: 'base_3',
          priority: 'ROUTINE',
          category: 'Monitoring',
          text: 'Keep live USGS seismic and NASA EONET situational awareness active.',
        },
      ],
      emergencySummary: 'No acute hazard selected. Maintain standard household readiness.',
    };
  }

  const tier = hazard.tier || 'WATCH';
  const immediateSteps = [];
  const preparednessSteps = [];

  if (hazard.tsunami) {
    immediateSteps.push({
      id: 'tsu_1',
      priority: 'IMMEDIATE',
      category: 'Tsunami Evacuation',
      text: 'Move immediately on foot to high ground (>=30 m elevation) or >=3 km inland; do not wait for secondary sirens.',
    });
    immediateSteps.push({
      id: 'tsu_2',
      priority: 'IMMEDIATE',
      category: 'Coastal Exclusion',
      text: 'Stay clear of beaches, harbors, and coastal river mouths until official civil-defense all-clear.',
    });
  }

  if (hazard.source === 'usgs' || hazard.kind === 'earthquake') {
    immediateSteps.push({
      id: 'eq_1',
      priority: tier === 'CRITICAL' ? 'IMMEDIATE' : 'URGENT',
      category: 'Life Safety',
      text: 'DROP, COVER, and HOLD ON away from glass, heavy shelving, and exterior masonry walls.',
    });
    immediateSteps.push({
      id: 'eq_2',
      priority: 'URGENT',
      category: 'Utilities',
      text: 'Inspect for gas odor, sparking lines, or structural cracks; shut off main gas valve only if leak suspected.',
    });
    preparednessSteps.push({
      id: 'eq_3',
      priority: 'FOLLOW-UP',
      category: 'Aftershocks',
      text: 'Expect aftershocks over the next 24-72 hours; keep sturdy shoes and flashlight beside bed.',
    });
  } else if (hazard.categoryId === 'wildfires' || hazard.kind === 'wildfires') {
    immediateSteps.push({
      id: 'wf_1',
      priority: 'IMMEDIATE',
      category: 'Evacuation',
      text: 'Follow local fire-zone evacuation orders immediately; stage go-bag and vehicle facing exit route.',
    });
    immediateSteps.push({
      id: 'wf_2',
      priority: 'URGENT',
      category: 'Air Quality',
      text: 'Seal windows/vents, switch HVAC to recirculate, and wear fitted N95/P100 masks outdoors.',
    });
  } else if (hazard.categoryId === 'volcanoes' || hazard.kind === 'volcanoes') {
    immediateSteps.push({
      id: 'vol_1',
      priority: 'IMMEDIATE',
      category: 'Exclusion Zone',
      text: 'Avoid river valleys and low-lying drainages subject to lahars/pyroclastic flows; respect exclusion perimeter.',
    });
    preparednessSteps.push({
      id: 'vol_2',
      priority: 'URGENT',
      category: 'Ash Protection',
      text: 'Protect airways with N95 masks, seal electronics from fine ash, and avoid driving in heavy ashfall.',
    });
  } else {
    immediateSteps.push({
      id: 'nh_1',
      priority: 'URGENT',
      category: 'Shelter & Routing',
      text: 'Avoid flooded underpasses, downed power lines, and unstable slopes; monitor official weather/civil advisories.',
    });
    preparednessSteps.push({
      id: 'nh_2',
      priority: 'FOLLOW-UP',
      category: 'Power & Comms',
      text: 'Charge mobile devices and portable power packs; keep SMS/low-bandwidth emergency channels ready.',
    });
  }

  if (Array.isArray(hazard.correlatedIds) && hazard.correlatedIds.length > 0) {
    preparednessSteps.push({
      id: 'cluster_1',
      priority: 'URGENT',
      category: 'Compounding Hazard',
      text: `Multi-hazard overlap detected (${hazard.correlatedIds.length} nearby event(s) within ${hazard.nearestClusterKm ?? 350} km): verify evacuation routes clear of secondary fire/flood/slide zones.`,
    });
  }

  return {
    hazardId: hazard.id,
    title: hazard.title,
    tier,
    score: hazard.score ?? 0,
    kind: hazard.kind || hazard.categoryId || 'hazard',
    tsunamiWarning: Boolean(hazard.tsunami),
    immediateSteps,
    preparednessSteps,
    emergencySummary: `${tier} (${hazard.score ?? 0}/100) — ${hazard.title}. Follow ${immediateSteps.length} immediate and ${preparednessSteps.length} follow-up safety steps.`,
  };
}

/**
 * Generates a downloadable Markdown Situation Report (.md) from a triage cycle result.
 */
export function exportSituationReport(triageCycle, options = {}) {
  const cycle =
    triageCycle && triageCycle.summary && Array.isArray(triageCycle.events)
      ? triageCycle
      : runHazardTriageCycle(triageCycle || {});

  const feedMode = options.feedMode || 'SNAPSHOT';
  const maxEvents = clamp(toFiniteNumber(options.maxEvents, 12), 1, 50);
  const topEvents = cycle.events.slice(0, maxEvents);
  const plan = cycle.actionPlan || buildCitizenActionPlan(cycle);

  const lines = [
    '# QuakePulse Mesh — Global Seismic & Natural-Hazard Situation Report',
    '',
    `- **Generated (UTC):** ${cycle.generatedAt}`,
    `- **Telemetry Mode:** ${feedMode}`,
    `- **Global Alert Level:** ${cycle.summary.globalAlertLevel} (${cycle.aiTriageDecision.dispatchPriority})`,
    `- **Triage Sensitivity Offset:** ${cycle.sensitivity >= 0 ? `+${cycle.sensitivity}` : cycle.sensitivity}`,
    `- **Ruleset Version:** ${cycle.rulesVersion}`,
    '',
    '## 1. AI Triage Commander Decision',
    '',
    `> **${cycle.aiTriageDecision.headline}**`,
    '',
    `${cycle.aiTriageDecision.rationale}`,
    '',
    `- **Active Agent Graph:** \`${cycle.aiTriageDecision.recommendedAgents.join('` -> `')}\``,
    `- **Multi-Hazard Clusters Detected:** ${cycle.clusters.length}`,
    '',
    '## 2. Global Severity Breakdown',
    '',
    '| Tier | Count | Dispatch Priority |',
    '| :--- | :---: | :--- |',
    `| CRITICAL | ${cycle.summary.countsByTier.CRITICAL} | P1-IMMEDIATE |`,
    `| ELEVATED | ${cycle.summary.countsByTier.ELEVATED} | P2-URGENT |`,
    `| WATCH | ${cycle.summary.countsByTier.WATCH} | P3-MONITOR |`,
    `| NOMINAL | ${cycle.summary.countsByTier.NOMINAL} | P4-ROUTINE |`,
    '',
    '## 3. Prioritized Hazard Feed',
    '',
    '| Rank | Score | Tier | Source | Event | Coordinates | Tsunami |',
    '| :---: | :---: | :--- | :--- | :--- | :--- | :---: |',
  ];

  topEvents.forEach((ev, idx) => {
    const safeTitle = String(ev.title || '').replace(/\|/g, '/');
    const coords = `${ev.lat.toFixed(2)}, ${ev.lon.toFixed(2)}`;
    const tsu = ev.tsunami ? 'YES' : 'NO';
    lines.push(
      `| ${idx + 1} | ${ev.score}/100 | ${ev.tier} | ${ev.source.toUpperCase()} | ${safeTitle} | ${coords} | ${tsu} |`
    );
  });

  lines.push('', '## 4. Multi-Hazard Proximity Clusters', '');
  if (cycle.clusters.length === 0) {
    lines.push('No cross-hazard USGS + NASA EONET proximity overlaps detected within 350 km.');
  } else {
    for (const c of cycle.clusters) {
      lines.push(
        `- **${c.id}** (${c.distanceKm} km apart, combined score ${c.combinedScore}/100): \`${c.seismicEvent.title}\` + \`${c.eonetEvent.title}\``
      );
    }
  }

  lines.push('', `## 5. Citizen Safety Action Plan — ${plan.title} (${plan.tier})`, '');
  for (const step of [...plan.immediateSteps, ...plan.preparednessSteps]) {
    lines.push(`- [ ] **[${step.priority} / ${step.category}]** ${step.text}`);
  }

  lines.push(
    '',
    '---',
    '_Generated by QuakePulse Mesh (`quakepulse_triage`) — Worldwide Agentic Web MVP Profile 0.3._'
  );

  return lines.join('\n');
}
