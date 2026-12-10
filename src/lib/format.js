// Formatting, units and weather-code helpers.
// Source units (Open-Meteo defaults, ECMWF IFS HRES Single Runs API):
//   temperature °C, visibility m, precipitation mm, wind speed/gusts km/h, cloud cover %.

export const TIERS = {
  priority: { label: 'Priority', short: 'P', desc: 'Top 5% of airline/day' },
  monitor: { label: 'Monitor', short: 'M', desc: 'Next 15% (within top 20%)' },
  routine: { label: 'Routine', short: 'R', desc: 'Remaining ~80%' },
};

export const pct = (p, d = 0) => (p === null || p === undefined ? '—' : `${(p * 100).toFixed(d)}%`);
export const int = (n) => (n === null || n === undefined ? '—' : Math.round(n).toLocaleString('en-US'));

export function fmtDate(iso, opts = { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) {
  const d = new Date(iso + 'T12:00:00Z');
  return d.toLocaleDateString('en-US', { ...opts, timeZone: 'UTC' });
}

export function fmtUtcMin(epochIso, m) {
  const d = new Date(Date.parse(epochIso) + m * 60000);
  return d.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
}

export const UNIT_SYSTEMS = {
  us: { label: 'US', temp: '°F', vis: 'mi', pr: 'in', wind: 'kt' },
  metric: { label: 'Metric', temp: '°C', vis: 'km', pr: 'mm', wind: 'km/h' },
};

export function temp(c, u) {
  if (c === null) return '—';
  return u === 'us' ? `${Math.round(c * 9 / 5 + 32)}°F` : `${c.toFixed(1)}°C`;
}
export function vis(m, u) {
  if (m === null) return '—';
  if (u === 'us') {
    const mi = m / 1609.344;
    return mi >= 10 ? '10+ mi' : `${mi < 1 ? mi.toFixed(2) : mi.toFixed(1)} mi`;
  }
  const km = m / 1000;
  return `${km < 1 ? km.toFixed(2) : km.toFixed(1)} km`;
}
export function precip(mm, u) {
  if (mm === null) return '—';
  return u === 'us' ? `${(mm / 25.4).toFixed(2)} in` : `${mm.toFixed(1)} mm`;
}
export function wind(kmh, u) {
  if (kmh === null) return '—';
  return u === 'us' ? `${Math.round(kmh / 1.852)} kt` : `${Math.round(kmh)} km/h`;
}
export const cloud = (c) => (c === null ? '—' : `${Math.round(c)}%`);

// WMO weather interpretation codes (as used by Open-Meteo)
const WMO = {
  0: 'Clear', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Rime fog',
  51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 56: 'Freezing drizzle', 57: 'Heavy freezing drizzle',
  61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Heavy freezing rain',
  71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains',
  80: 'Light showers', 81: 'Showers', 82: 'Heavy showers', 85: 'Snow showers', 86: 'Heavy snow showers',
  95: 'Thunderstorm', 96: 'Thunderstorm, hail', 99: 'Thunderstorm, heavy hail',
};
export const wxLabel = (code) => (code === null || code === undefined ? 'Forecast unavailable' : WMO[code] ?? `Code ${code}`);

/** Severity class of a WMO code, used only for coloring the weather chip. */
export function wxSeverity(code) {
  if (code === null || code === undefined) return 'na';
  if (code >= 95) return 'high';
  if (code === 65 || code === 67 || code === 75 || code === 82 || code === 86 || code === 57 || code === 56 || code === 66) return 'high';
  if (code >= 45) return 'mid';
  return 'low';
}

/** True when the forecast at an airport has a notable condition worth monitoring (display rule, not model logic). */
export function notableWx(w) {
  if (!w) return [];
  const out = [];
  if (w.wc !== null && w.wc >= 45) out.push(wxLabel(w.wc).toLowerCase());
  if (w.wg !== null && w.wg >= 50) out.push('strong gusts');
  if (w.vis !== null && w.vis < 5000) out.push('reduced visibility');
  return out;
}

// Time-to-departure buckets (hours after the simulated clock)
export const LEAD_BUCKETS = [
  { id: 'l1', label: 'Within 1 h', range: [0, 1] },
  { id: 'l2', label: '1–2 h', range: [1, 2] },
  { id: 'l4', label: '2–4 h', range: [2, 4] },
  { id: 'l8', label: '4–8 h', range: [4, 8] },
  { id: 'l12', label: '8–12 h', range: [8, 12] },
  { id: 'l24', label: '12 h or later', range: [12, 48] },
];
export const WITHIN_OPTIONS = [null, 1, 2, 4, 8, 12];

// ---- simulated operations clock (US Eastern) ----
function etOffsetHours(dateIso) {
  try {
    const n = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', timeZoneName: 'short' })
      .formatToParts(new Date(dateIso + 'T12:00:00Z')).find((p) => p.type === 'timeZoneName')?.value;
    if (n === 'EDT') return -4;
    if (n === 'EST') return -5;
  } catch { /* fall through */ }
  return dateIso >= '2026-03-08' && dateIso < '2026-11-01' ? -4 : -5; // 2026 US DST
}
/** Simulated clock (date + ET hour) -> minutes since the data epoch (UTC). */
export function simUtcMin(epochIso, dateIso, hour) {
  return (Date.parse(dateIso + 'T00:00:00Z') - Date.parse(epochIso)) / 60000 + (hour - etOffsetHours(dateIso)) * 60;
}
/** UTC minutes since epoch -> 'Mar 14, 22:12 ET' style string. */
export function fmtEt(epochIso, utcMin, withDate = true) {
  const d = new Date(Date.parse(epochIso) + utcMin * 60000);
  try {
    const s = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: withDate ? 'short' : undefined, day: withDate ? 'numeric' : undefined, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
    return `${s} ET`;
  } catch { return d.toISOString().slice(0, 16).replace('T', ' ') + ' UTC'; }
}
/** Minutes -> '2h 16m' / '45m'. */
export const until = (m) => (m < 60 ? `${Math.max(0, Math.round(m))}m` : `${Math.floor(m / 60)}h ${String(Math.round(m % 60)).padStart(2, '0')}m`);
export const hh = (h) => `${String(h).padStart(2, '0')}:00`;

/** Great-circle distance in statute miles. */
export function gcMiles(a, b) {
  const R = 3958.8, r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export const hm = (min) => `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m`;

/** Color for an estimated delay risk (slate → orange-red ramp). */
export function riskColor(p) {
  const t = Math.max(0, Math.min(1, (p - 0.1) / 0.6));
  const a = [148, 163, 184], b = [214, 69, 32]; // slate -> deep orange (light theme)
  const c = a.map((x, i) => Math.round(x + (b[i] - x) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}
