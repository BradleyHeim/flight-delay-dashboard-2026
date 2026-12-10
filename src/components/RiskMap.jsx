import { useMemo, useState } from 'react';
import { geoAlbersUsa, geoPath, geoInterpolate } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import us from 'us-atlas/states-10m.json';
import { pct, int, riskColor } from '../lib/format.js';

const W = 975, H = 610;
export const projection = geoAlbersUsa().scale(1300).translate([W / 2, H / 2]);
const path = geoPath(projection);
const STATES = feature(us, us.objects.states).features.filter((f) => !['72', '78', '60', '66', '69'].includes(f.id));
const NATION = mesh(us, us.objects.states, (a, b) => a === b);
const STATE_D = STATES.map((f) => path(f));
const NATION_D = path(NATION);

export function BaseMap({ children }) {
  return (
    <>
      {STATE_D.map((d, i) => <path key={i} d={d} className="state" />)}
      <path d={NATION_D} className="nation" />
      {children}
    </>
  );
}

export default function RiskMap({ meta, airports, selected, onSelect }) {
  const [hover, setHover] = useState(null);
  const maxAt = Math.max(1, ...airports.map((a) => a.atRisk));
  const pts = useMemo(() => airports.map((a) => {
    const info = meta.airport_info[a.code];
    const xy = projection([info.lon, info.lat]);
    return xy ? { ...a, info, x: xy[0], y: xy[1], r: 4 + 22 * Math.sqrt(a.atRisk / maxAt) } : null;
  }).filter(Boolean).sort((a, b) => b.r - a.r), [airports, meta, maxAt]);
  const labelled = new Set([...pts].sort((a, b) => b.atRisk - a.atRisk).slice(0, 9).map((p) => p.code));
  if (selected !== 'ALL') labelled.add(selected);

  return (
    <div className="map" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Map of origin airports sized by review-list departures and colored by average estimated delay risk">
        <BaseMap>
          {pts.map((p) => (
            <g key={p.code} className="ap-bubble" opacity={selected !== 'ALL' && selected !== p.code ? 0.35 : 1}
              onMouseEnter={() => setHover(p)} onFocus={() => setHover(p)} onBlur={() => setHover(null)}
              onClick={() => onSelect(p.code)} tabIndex={0} role="button" aria-label={`${p.code}: ${p.atRisk} on the review list of ${p.n} departures, average risk ${pct(p.mean)}`}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSelect(p.code))}>
              <circle cx={p.x} cy={p.y} r={p.r + 6} fill={riskColor(p.mean)} opacity="0.13" />
              <circle cx={p.x} cy={p.y} r={p.r} fill={riskColor(p.mean)} fillOpacity="0.85" stroke={selected === p.code ? 'var(--ink)' : '#ffffff'} strokeWidth={selected === p.code ? 2.5 : 1.2} />
            </g>
          ))}
          {pts.filter((p) => labelled.has(p.code)).map((p) => (
            <text key={p.code + 'l'} className="ap-label" x={p.x + p.r + 4} y={p.y + 4}>{p.code} {p.atRisk}</text>
          ))}
        </BaseMap>
      </svg>
      {hover && (
        <div className="tip" style={{ left: `${Math.min(70, (hover.x / W) * 100)}%`, top: `${(hover.y / H) * 100}%`, transform: 'translate(12px, -50%)' }}>
          <b>{hover.code}</b> · {hover.info.city}
          <div className="fsub" style={{ marginBottom: 4 }}>{hover.info.name}</div>
          <div className="row"><span>Departures in view</span><span>{int(hover.n)}</span></div>
          <div className="row"><span>Priority</span><span>{hover.prio}</span></div>
          <div className="row"><span>Monitor</span><span>{hover.mon}</span></div>
          <div className="row"><span>Average estimated risk</span><span>{pct(hover.mean, 1)}</span></div>
        </div>
      )}
    </div>
  );
}

export function arc(a, b, n = 64) {
  const it = geoInterpolate([a.lon, a.lat], [b.lon, b.lat]);
  const pts = [];
  for (let i = 0; i <= n; i++) { const xy = projection(it(i / n)); if (xy) pts.push(xy); }
  return 'M' + pts.map((p) => p.map((v) => v.toFixed(1)).join(',')).join('L');
}
