import { useMemo, useState } from 'react';
import OutcomeCheck from './OutcomeCheck.jsx';
import { airlineDayAverage, expectedCosts, money, flightCall } from '../lib/business.js';
import { BaseMap, projection, arc } from './RiskMap.jsx';
import { TierBadge } from './FlightTable.jsx';
import { pct, int, fmtDate, fmtEt, until, temp, vis, precip, wind, cloud, wxLabel, notableWx, gcMiles, hm, riskColor } from '../lib/format.js';

function WxCard({ title, code, info, w, units, when }) {
  return (
    <div className="wxcard">
      <h3><span>{title} · {code}</span><span className="fsub">{when}</span></h3>
      <div className="fsub">{info.name}</div>
      {w.wc === null ? <div className="cond" style={{ color: 'var(--faint)' }}>Forecast unavailable</div> : <div className="cond">{wxLabel(w.wc)}</div>}
      <div className="kv">
        <span>Temperature</span><span>{temp(w.t, units)}</span>
        <span>Visibility</span><span>{vis(w.vis, units)}</span>
        <span>Wind speed (10 m)</span><span>{wind(w.ws, units)}</span>
        <span>Wind gusts (10 m)</span><span>{wind(w.wg, units)}</span>
        <span>Precipitation</span><span>{precip(w.pr, units)}</span>
        <span>Cloud cover</span><span>{cloud(w.cc)}</span>
        <span>Weather code (WMO)</span><span>{w.wc ?? '—'}</span>
      </div>
    </div>
  );
}

function HistCard({ title, rate, n, unit, note }) {
  const small = n !== null && n < 10;
  return (
    <div className="hcard">
      <div className="k">{title}</div>
      <div className="v">{rate === null ? '—' : pct(rate)}</div>
      <div className="bar"><i style={{ width: `${(rate ?? 0) * 100}%`, background: 'var(--hist)' }} /></div>
      <div className="s">{rate === null ? 'No prior eligible records before the cutoff' : `of ${int(n)} prior ${unit} arrived 15+ min late`}{small && rate !== null ? ' · small sample, interpret cautiously' : ''}</div>
      <div className="s" style={{ marginTop: 4 }}>{note}</div>
    </div>
  );
}

/** Yes/no call under the rule chosen in Settings. */
export function CallChip({ f, settings, small }) {
  const c = flightCall(f, settings);
  return <span className={`callchip ${c.yes ? 'yes' : 'no'} ${small ? 'sm' : ''}`} title={`Yes/no call — rule: ${c.rule} (change in Settings)`}>{c.label}</span>;
}

const BAND = { priority: 'top 5%', monitor: 'next 15% (top 20%)', routine: 'outside the top 20%' };
const TIERNAME = { priority: 'Priority', monitor: 'Monitor', routine: 'Routine' };

/** Record details: the estimate, read against the viewer's chosen reference, beside the category. */
function RiskReading({ f, rows, settings }) {
  const avg = useMemo(() => airlineDayAverage(rows, f.al), [rows, f.al]);
  const flagged = f.tier !== 'routine';
  const c = flightCall(f, settings);
  const x = avg ? f.p / avg : null;
  const refLine = x === null ? null : `${x.toFixed(1)}× ${f.al}’s average today (${pct(avg, 1)})`;
  let refLine2 = null, why;
  if (c.mode === 'list') {
    const rel = x === null ? '' : x >= 1.15 ? 'above' : x <= 0.87 ? 'below' : 'close to';
    refLine2 = `Call: ${c.yes ? 'on' : 'not on'} ${f.al}’s review list`;
    why = flagged
      ? `The review list ranks each flight against the rest of ${f.al}’s day. At ${x.toFixed(1)}× the day’s average this flight is among the riskiest ${f.al} flights today — that is what “${TIERNAME[f.tier]}” means: review it first. ${f.p < 0.5 ? 'It is not a prediction that it will be late: at ' + pct(f.p, 1) + ' the model still expects it to arrive on time more often than not.' : 'At ' + pct(f.p, 1) + ' the model also rates it more likely late than on time.'}`
      : `Routine means outside today’s top-20% review list for ${f.al}. Its estimate is ${rel} the day’s average${x > 1.15 ? ' — on a high-risk day the review list fills with even riskier flights' : ''}.`;
  } else if (c.mode === 'half') {
    refLine2 = `Call: ${c.yes ? '50% or higher → likely late' : 'below 50% → likely on time'}`;
    why = flagged && !c.yes
      ? `Likely on time, yet ${TIERNAME[f.tier]}? The category ranks each flight against the rest of ${f.al}’s day to build a limited review list — it is not a late/on-time prediction. This flight is among the riskiest ${f.al} flights today even though the model still expects it to arrive on time more often than not.`
      : !flagged && c.yes
      ? `Likely late, yet Routine? The category ranks each flight against the rest of ${f.al}’s day. On a disrupted day many flights score high, and this one fell outside the top-20% review list even though the model thinks it is more likely late than not.`
      : flagged
      ? `The call and the category agree: more likely late than not, and among the riskiest ${f.al} flights today.`
      : 'The call and the category agree: more likely on time, and outside today’s top-20% review list.';
  } else {
    const e = expectedCosts(f.p, settings);
    refLine2 = `Call: ${c.yes ? 'review' : 'skip'} — ${c.yes ? 'above' : 'below'} your break-even (${pct(c.t, 1)}). Expected cost if reviewed ${money(e.review)} · if not ${money(e.skip)}`;
    why = flagged === c.yes
      ? `The category and your business case agree: ${c.yes ? `reviewing this flight has the lower expected cost (${money(e.review)} vs ${money(e.skip)}), and it is on ${f.al}’s review list today.` : `not reviewing has the lower expected cost (${money(e.skip)} vs ${money(e.review)}), and it is outside ${f.al}’s review list today.`} “Review” means worth acting on at your costs, not that the flight will be late.`
      : flagged
      ? `On ${f.al}’s review list (${TIERNAME[f.tier]}), but with your costs a review is expected to cost more than it saves: ${money(e.review)} if reviewed vs ${money(e.skip)} if not. The list is a fixed share of the day; your business case would review fewer flights here.`
      : `Outside ${f.al}’s top-20% review list, but with your costs it is worth reviewing: ${money(e.review)} if reviewed vs ${money(e.skip)} if not. “Review” means worth acting on at your costs — ${f.p < 0.5 ? `at ${pct(f.p, 1)} the flight is still more likely on time.` : `at ${pct(f.p, 1)} it is also more likely late than not.`} If the team has capacity beyond the review list, it is a candidate.`;
  }
  return (
    <div className="readgrid">
      <div className="readcell">
        <span>Estimated delay risk</span>
        <b>{pct(f.p, 1)} <CallChip f={f} settings={settings} small /></b>
        {refLine && <small>{refLine}</small>}
        {refLine2 && <small>{refLine2}</small>}
      </div>
      <div className="readcell">
        <span>Category</span>
        <b><TierBadge tier={f.tier} /></b>
        <small>Ranked #{f.rk} of {int(f.n)} {f.al} flights today · {BAND[f.tier]}</small>
      </div>
      <p className="readwhy">{why}</p>
    </div>
  );
}

export default function Detail({ meta, flight: f, rows, units, settings, back, openFlight, airlineScope, simT }) {
  const [showOutcome, setShowOutcome] = useState(false); // hidden by default every time the flight view opens
  const O = meta.airport_info[f.o], D = meta.airport_info[f.d];
  const miles = gcMiles(O, D);
  const oxy = projection([O.lon, O.lat]), dxy = projection([D.lon, D.lat]);
  const routePath = useMemo(() => arc(O, D), [O, D]);
  // Frame the map on the route (padded), so the two airports and their labels are legible.
  const viewBox = useMemo(() => {
    if (!oxy || !dxy) return '0 0 975 610';
    const x0 = Math.min(oxy[0], dxy[0]), x1 = Math.max(oxy[0], dxy[0]);
    const y0 = Math.min(oxy[1], dxy[1]), y1 = Math.max(oxy[1], dxy[1]);
    const ar = 3; // matches the panel's wide shape
    let w = Math.max(x1 - x0 + 420, 480), h = Math.max(y1 - y0 + 150, 160);
    if (w / h < ar) w = h * ar; else h = w / ar;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    return `${(cx - w / 2).toFixed(1)} ${(cy - h / 2).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`;
  }, [oxy, dxy]);
  const sameRoute = useMemo(() => rows.filter((r) => r.al === f.al && r.o === f.o && r.d === f.d).sort((a, b) => a.depUtcMin - b.depUtcMin), [rows, f]);
  const nextDay = f.arrDate !== f.date;

  const recs = [];
  if (f.tier === 'priority') recs.push({ t: 'Review operational readiness for this flight', s: `Priority: ranked #${f.rk} of ${int(f.n)} ${f.al} flights on this date (top 5%).` });
  else if (f.tier === 'monitor') recs.push({ t: 'Keep on the review list and watch closely', s: `Monitor: ranked #${f.rk} of ${int(f.n)} ${f.al} flights on this date (top 20%, outside the top 5%).` });
  else recs.push({ t: 'Handle through standard processes', s: `Routine: ranked #${f.rk} of ${int(f.n)} — outside the top 20% for ${f.al} on this date.` });
  const on = notableWx(f.wx.o), dn = notableWx(f.wx.d);
  if (on.length || dn.length) recs.push({ t: 'Monitor updated weather forecasts', s: [on.length ? `${f.o}: ${on.join(', ')}` : null, dn.length ? `${f.d}: ${dn.join(', ')}` : null].filter(Boolean).join(' · ') + ' in the 24-hour-ahead forecast.' });
  else if (f.tier !== 'routine') recs.push({ t: 'Watch for forecast changes', s: 'No notable precipitation, fog, strong gusts or low visibility in the 24-hour-ahead forecast at either airport.' });
  if (f.tier !== 'routine') recs.push({ t: 'Verify aircraft and crew connections in airline systems', s: 'Inbound aircraft, crew legality and connections are not part of this dashboard.' });
  if (f.ofr !== null && f.ofn >= 5 && f.ofr >= 0.4) recs.push({ t: 'Note the recent performance of this flight number', s: `${pct(f.ofr)} of its last ${f.ofn} eligible operations (14 days before cutoff) arrived 15+ min late.` });
  if (f.tier === 'priority') recs.push({ t: 'Prepare contingency passenger communications', s: 'To use only if a delay becomes confirmed through operational systems.' });

  return (
    <>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <button className="btn backbtn" onClick={back}>← Back to {airlineScope === 'ALL' ? 'all airlines’' : (meta.airlines.find((a) => a.code === airlineScope)?.name ?? airlineScope)} flights</button>
        <span className="fsub">Filters and selection on the overview are preserved.</span>
      </div>

      <section className="panel dhead">
        <div className="dtitle">
          <h1>{f.code} <span className="rt">{O.city} ({f.o}) → {D.city} ({f.d})</span></h1>
          <div className="sub">{f.carrier} · {fmtDate(f.date)} · {f.depUtcMin > simT ? `departs in ${until(f.depUtcMin - simT)}` : 'departed before the simulated time'}</div>
          <div className="dfacts">
            <div>Departs<b>{f.depLocal} {f.dtz}</b></div>
            <div>Arrives<b>{f.arrLocal} {f.atz}{nextDay ? ' +1' : ''}</b></div>
            <div>Block time<b>{hm(f.dur)}</b></div>
            <div>Distance<b>{int(miles)} mi</b></div>
            <div>Tail<b>{f.tail ?? 'Unknown'}</b></div>
            <div>Prediction issued<b>{fmtEt(meta.epoch_utc, f.depUtcMin - 1440)}</b></div>
          </div>
        </div>
        <div className="riskbox">
          <div className="lbl">Estimated delay risk · 15+ min late arrival</div>
          <div className="big" style={{ color: riskColor(f.p) }}>{pct(f.p, 1)}</div>
          <div className="riskmeta"><TierBadge tier={f.tier} big /><span>#{f.rk} of {int(f.n)} {f.al} flights today</span></div>
          <div className="riskcalls"><span className="lbl">Call · {flightCall(f, settings).rule}</span><CallChip f={f} settings={settings} /></div>
        </div>
      </section>

      <div className="dgrid">
        <section className="panel">
          <div className="ph"><h2>Route</h2><span className="meta">illustrative great-circle path — not the flown route or filed plan</span></div>
          <div className="map routemap">
            <svg viewBox={viewBox} preserveAspectRatio="xMidYMid slice" role="img" aria-label={`Route map ${f.o} to ${f.d}`}>
              <BaseMap>
                <path d={routePath} fill="none" stroke="var(--route)" strokeWidth="3" strokeLinecap="round" />
                {[[oxy, f.o, f.wx.o, dxy], [dxy, f.d, f.wx.d, oxy]].map(([xy, c, w, other]) => { if (!xy) return null; const out = other && xy[0] < other[0]; const lx = xy[0] + (out ? -13 : 13), anc = out ? 'end' : 'start'; return (
                  <g key={c}>
                    <circle cx={xy[0]} cy={xy[1]} r="13" fill="var(--route)" opacity="0.15" />
                    <circle cx={xy[0]} cy={xy[1]} r="6.5" fill={c === f.o ? 'var(--route)' : 'var(--panel)'} stroke="var(--route)" strokeWidth="2.5" />
                    <text className="ap-label" style={{ fontSize: 14 }} x={lx} y={xy[1] - 9} textAnchor={anc}>{c}</text>
                    <text className="ap-label sub" x={lx} y={xy[1] + 9} textAnchor={anc}>{w.wc === null ? 'forecast n/a' : `${wxLabel(w.wc)} · ${temp(w.t, units)}`}</text>
                  </g>
                ); })}
              </BaseMap>
            </svg>
          </div>
        </section>

        <section className="panel">
          <div className="ph"><h2>Suggested follow-up</h2><span className="meta">rule-based from the tier, forecast and history</span></div>
          <div className="pb">
            <ol className="recs">{recs.map((r, i) => <li key={i}><span className="n">{i + 1}</span><span>{r.t}<small>{r.s}</small></span></li>)}</ol>
          </div>
        </section>

        <section className="panel">
          <div className="ph"><h2>Forecast weather</h2><span className="meta">24-hour-ahead forecast the model used · not observed conditions</span></div>
          <div className="pb">
            <div className="wxgrid">
              <WxCard title="Origin" code={f.o} info={O} w={f.wx.o} units={units} when="forecast" />
              <WxCard title="Destination" code={f.d} info={D} w={f.wx.d} units={units} when="forecast" />
            </div>
            <p className="wxwhy">Why it matters: adding these forecasts improved the model in all six development months (PR-AUC 0.399 → 0.444). See About the model.</p>
          </div>
        </section>

        <section className="panel">
          <div className="ph"><h2>{f.al} flights on {f.o} → {f.d} today</h2><span className="meta">{sameRoute.length} scheduled</span></div>
          <div className="pb">
            <table className="mini">
              <thead><tr><th>Flight</th><th>Departs</th><th className="num">Est. risk</th><th>Category</th></tr></thead>
              <tbody>{sameRoute.map((r) => { const gone = r.depUtcMin <= simT; return (
                <tr key={r.id} className={`${r.id === f.id ? 'cur' : ''} ${gone ? 'gone' : ''}`} onClick={() => !gone && r.id !== f.id && openFlight(r.id)}>
                  <td className="fcode">{r.code}</td><td>{r.depLocal} {r.dtz}{gone ? ' · departed' : ''}</td><td className="num">{pct(r.p)}</td><td><TierBadge tier={r.tier} /></td>
                </tr>); })}</tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="panel">
        <div className="ph"><h2>Historical performance context</h2><span className="meta">as of the prediction cutoff · aggregate rates only, not individual past flights</span></div>
        <div className="pb">
          <div className="hist">
            <HistCard title={`Route ${f.o} → ${f.d}, all carriers · 30 days`} rate={f.hr} n={f.hn} unit="flights" note="Model input (cutoff-aware)." />
            <HistCard title={`${f.al} on ${f.o} → ${f.d} · 30 days`} rate={f.orr} n={f.orn} unit={`${f.al} flights`} note="Dashboard context; not a model predictor." />
            <HistCard title={`Flight number ${f.code} · 14 days`} rate={f.ofr} n={f.ofn} unit="operations" note="Dashboard context; not a model predictor." />
          </div>
                  </div>
      </section>

      <section className="panel">
        <div className="ph"><h2>Record details</h2><span className="meta">how to read this flight’s risk and category</span></div>
        <div className="pb">
          <RiskReading f={f} rows={rows} settings={settings} />
          <div className="kv techkv">
            <span>Flight ID</span><span>{f.id}</span>
            <span>Departure date (local)</span><span>{f.date}</span>
            <span>Prediction issued (origin local date)</span><span>{f.simDate}</span>
          </div>
          <OutcomeCheck flight={f} rows={rows} settings={settings} open={showOutcome} setOpen={setShowOutcome} />
        </div>
      </section>

      <section className="aboutview" aria-label="Notes">
        <h2>Notes</h2>
        <p>Not available in this dashboard: gate assignments, crew duty status, passenger loads and connections, inbound aircraft and downstream legs. Check the airline’s operational systems for these.</p>
        <p>Delay-risk values are the model’s uncalibrated scores, issued once, 24 hours before departure. No calibration adjustment was applied. On the 2026 holdout, estimates up to 45% were within about 2 points of the actual late rate; above about 50%, fewer flights were late than estimated (flights scored 80–90% were late 74% of the time; 95–98% about 83%). Treat high values as among the day’s riskiest flights rather than an exact chance. Forecasts are ECMWF IFS HRES values (Open-Meteo Single Runs API) available before that cutoff; source units °C, m, mm, km/h, shown in {units === 'us' ? 'US' : 'metric'} units. Historical rates describe past performance and do not prove what caused any delay.</p>
      </section>
    </>
  );
}
