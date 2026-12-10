import { useEffect, useMemo, useRef, useState } from 'react';
import { scopeRows, applyFilters, summarize, byAirport, byLead, topOrigin, insights, latestCutoff, toCsv } from '../lib/analytics.js';
import { pct, int, fmtDate, fmtEt, hh, WITHIN_OPTIONS } from '../lib/format.js';
import { toSourceRow } from '../data/decode.js';
import { DEFAULT_FILTERS } from '../lib/constants.js';
import { expectedPlanCosts, money, validCosts } from '../lib/business.js';
import FlightTable from './FlightTable.jsx';
import RiskMap from './RiskMap.jsx';
import InfoTip from './InfoTip.jsx';
import { GLOSSARY } from '../lib/glossary.js';

export default function Overview({ meta, rows, loading, airline, date, hour, simT, filters, units, settings, setFilters, openFlight, tableState, setTableState, lastFlightId }) {
  const [toast, setToast] = useState(null);
  // Inside a Claude artifact, file saves go through the platform 'downloads' capability.
  // Elsewhere (GitHub Pages, Hugging Face) window.claude is absent and a normal download is used.
  const dlRef = useRef(null);
  useEffect(() => {
    try { window.claude?.use?.('downloads').then((ns) => { dlRef.current = ns; }).catch(() => {}); } catch { /* not in an artifact */ }
  }, []);

  const dayAll = useMemo(() => (rows ? (airline === 'ALL' ? rows : rows.filter((r) => r.al === airline)) : []), [rows, airline]);
  const scope = useMemo(() => scopeRows(rows, airline, simT), [rows, airline, simT]);
  const filtered = useMemo(() => applyFilters(scope, filters, simT), [scope, filters, simT]);
  const s = useMemo(() => summarize(filtered), [filtered]);
  const airports = useMemo(() => byAirport(filtered), [filtered]);
  const leads = useMemo(() => byLead(filtered, simT), [filtered, simT]);
  const top = useMemo(() => topOrigin(filtered), [filtered]);
  const ins = useMemo(() => {
    const base = insights(filtered, { simT });
    if (settings?.ref !== 'cost' || !validCosts(settings) || !filtered.length) return base;
    const c = expectedPlanCosts(filtered, settings);
    const listN = filtered.filter((r) => r.tier !== 'routine').length;
    const diff = c.list - c.rule;
    return [{ kind: 'biz', text: `Business case (break-even ${pct(c.t, 1)}): ${int(c.above)} of ${int(filtered.length)} upcoming flights in view are worth reviewing on expected cost; the review list holds ${int(listN)}. Estimated cost of these flights: review list ${money(c.list)} vs your break-even rule ${money(c.rule)}${Math.abs(diff) >= 1 ? ` (${money(Math.abs(diff))} ${diff > 0 ? 'less' : 'more'} with the rule)` : ''}. Estimates only — actual 2026 totals are in About the model.` }, ...base];
  }, [filtered, simT, settings]);
  const lastCut = useMemo(() => latestCutoff(rows || []), [rows]);
  const oOpts = useMemo(() => [...new Set(scope.map((r) => r.o))].sort(), [scope]);
  const dOpts = useMemo(() => [...new Set(scope.map((r) => r.d))].sort(), [scope]);
  const airlineName = airline === 'ALL' ? 'all airlines' : meta.airlines.find((a) => a.code === airline)?.name;
  const departed = dayAll.length - scope.length;
  const set = (patch) => { setFilters((f) => ({ ...f, ...patch })); setTableState((t) => ({ ...t, page: 0 })); };
  const isDefault = JSON.stringify(filters) === JSON.stringify(DEFAULT_FILTERS);
  const flash = (t) => { setToast(t); setTimeout(() => setToast(null), 2600); };
  const median = useMemo(() => { const v = meta.daily_network.map((d) => d[1]).sort((a, b) => a - b); return v[Math.floor(v.length / 2)]; }, [meta]);
  const lowCoverage = rows && rows.length < 0.6 * median;
  const exportRows = () => {
    const sel = tableState.selected;
    const picked = filtered.filter((r) => sel.has(r.id));
    const src = picked.length ? picked : filtered;
    return { csv: toCsv(src.map((r) => toSourceRow(r, meta))), n: src.length };
  };
  const doDownload = async () => {
    const { csv, n } = exportRows();
    const filename = `fdrm_${airline}_${date}_${hh(hour).replace(':', '')}ET_${n}_flights.csv`;
    if (dlRef.current) {
      try { await dlRef.current.save({ filename, data: csv }); flash(`Saved ${n} flight records as CSV.`); }
      catch (e) { flash(e?.code === 'declined' ? 'Download cancelled.' : 'Download unavailable in this view — use Copy CSV.'); }
      return;
    }
    try {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      a.download = filename;
      document.body.appendChild(a); a.click(); a.remove();
      flash(`Download started: ${n} flight records.`);
    } catch { flash('Download blocked here — use Copy CSV.'); }
  };
  const doCopy = async () => {
    const { csv, n } = exportRows();
    try { await navigator.clipboard.writeText(csv); flash(`Copied ${n} flight records as CSV.`); }
    catch { flash('Clipboard unavailable in this browser.'); }
  };

  const who = airline === 'ALL' ? 'Across all airlines' : airlineName;
  const headline = !rows ? null : !filtered.length
    ? `It’s ${hh(hour)} ET on ${fmtDate(date)}. No upcoming ${airline === 'ALL' ? '' : airline + ' '}flights match the current filters.`
    : `It’s ${hh(hour)} ET on ${fmtDate(date)}. ${airline === 'ALL' ? `Across all airlines, ${int(s.n)} flight${s.n === 1 ? ' is' : 's are'} left today` : `${who} has ${int(s.n)} flight${s.n === 1 ? '' : 's'} left today`}${isDefault ? '' : ' matching your filters'}; ${int(s.monitored)} ${s.monitored === 1 ? 'is' : 'are'} on the review list (${int(s.prio)} Priority)${top && top.atRisk && filters.origin === 'ALL' ? `, and the largest group departs ${top.code} (${int(top.atRisk)})` : ''}.`;

  return (
    <>
      {headline && <p className="headline" aria-live="polite">{headline}</p>}
      <section className="filters" aria-label="Filters">
        <label className="fx"><span>Origin</span>
          <select value={filters.origin} onChange={(e) => set({ origin: e.target.value })}>
            <option value="ALL">All origins</option>{oOpts.map((c) => <option key={c} value={c}>{c} · {meta.airport_info[c].city}</option>)}
            {filters.origin !== 'ALL' && !oOpts.includes(filters.origin) && <option value={filters.origin}>{filters.origin} (no upcoming)</option>}
          </select>
        </label>
        <label className="fx"><span>Destination</span>
          <select value={filters.dest} onChange={(e) => set({ dest: e.target.value })}>
            <option value="ALL">All destinations</option>{dOpts.map((c) => <option key={c} value={c}>{c} · {meta.airport_info[c].city}</option>)}
            {filters.dest !== 'ALL' && !dOpts.includes(filters.dest) && <option value={filters.dest}>{filters.dest} (no upcoming)</option>}
          </select>
        </label>
        <label className="fx"><span>Departs within <InfoTip text={GLOSSARY.within} label="Departs within" size={12} /></span>
          <select value={filters.within ?? 'rest'} onChange={(e) => set({ within: e.target.value === 'rest' ? null : +e.target.value })}>
            {WITHIN_OPTIONS.map((w) => <option key={w ?? 'rest'} value={w ?? 'rest'}>{w === null ? 'Rest of today' : `Next ${w} h`}</option>)}
          </select>
        </label>
        <div className="seg" role="group" aria-label="Risk tier">
          {[['all', 'All'], ['priority', 'Priority'], ['monitor', 'Monitor'], ['routine', 'Routine']].map(([k, l]) => (
            <button key={k} className={`t-${k}`} aria-pressed={filters.tier === k} onClick={() => set({ tier: k })}>{l}</button>
          ))}
        </div>
        <label className="fx fsearch">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" strokeLinecap="round" /></svg>
          <input type="search" aria-label="Search flight, airport, route or tail" placeholder="Search flight, airport, route (DFW-LGA) or tail" value={filters.q} onChange={(e) => set({ q: e.target.value })} />
        </label>
        <button className="btn ghost sm" disabled={isDefault} onClick={() => { setFilters(DEFAULT_FILTERS); setTableState((t) => ({ ...t, page: 0, selected: new Set() })); }}>Reset</button>
        {lowCoverage && <a className="cov-chip" href="#about-this-view" title="This date has unusually few eligible flights in the source data">Low data coverage</a>}
      </section>

      {loading && !rows ? <div className="panel loading"><div><div className="spin" />Loading {date}…</div></div> : (
        <>
          <section className="kpis" aria-label="Key indicators">
            <div className="kpi"><div className="k">Flights left today</div><div className="v">{int(s.n)}</div><div className="s">{int(departed)} already departed{isDefault ? '' : ' · filters applied'}</div></div>
            <div className="kpi priority"><div className="k">Review first (Priority) <InfoTip text={GLOSSARY.priority} label="Priority" size={12} /></div><div className="v">{int(s.prio)}</div><div className="s">riskiest 5% of {airline === 'ALL' ? 'each airline’s' : 'the airline’s'} day</div></div>
            <div className="kpi monitor"><div className="k">On the review list <InfoTip text={GLOSSARY.reviewList} label="Review list" size={12} /></div><div className="v">{int(s.monitored)}</div><div className="s">{int(s.prio)} Priority + {int(s.mon)} Monitor</div></div>
            <div className="kpi"><div className="k">Average delay risk <InfoTip text={GLOSSARY.risk} label="Estimated delay risk" size={12} /></div><div className="v">{pct(s.mean, 1)}</div><div className="s">uncalibrated model score · highest {pct(s.max, 1)}</div></div>
            <div className="kpi"><div className="k">Busiest airport for risk <InfoTip text={GLOSSARY.busiest} label="Busiest airport for risk" size={12} /></div><div className="v">{top ? top.code : '—'}</div><div className="s">{top ? `${int(top.atRisk)} of its ${int(top.n)} departures on the review list` : 'no review-list flights in view'}</div></div>
          </section>

          <div className="main">
            <div className="col">
              <FlightTable meta={meta} rows={filtered} units={units} openFlight={openFlight} state={tableState} setState={setTableState} lastFlightId={lastFlightId}
                onDownload={doDownload} onCopy={doCopy} airline={airline} loading={loading} simT={simT} />
            </div>
            <div className="col">
              <section className="panel">
                <div className="ph"><h2>Airport risk map</h2><span className="meta">upcoming departures by origin · {filtered.length} flights in view</span><span className="grow" />
                  {filters.origin !== 'ALL' && <button className="btn sm" onClick={() => set({ origin: 'ALL' })}>Clear {filters.origin}</button>}</div>
                <RiskMap meta={meta} airports={airports} selected={filters.origin} onSelect={(c) => set({ origin: filters.origin === c ? 'ALL' : c })} />
                <div className="legend">
                  <span>Bubble size: review-list departures (Priority + Monitor)</span>
                  <span>Color: average estimated delay risk <span className="ramp" />10% → 70%+</span>
                  <span>Click an airport to filter</span>
                </div>
              </section>

              <section className="panel">
                <div className="ph"><h2>Review-list flights by time to departure</h2><span className="meta">from {hh(hour)} ET</span></div>
                <div className="pb">
                  <div className="keyrow"><span><i className="sw" style={{ background: 'var(--priority)' }} />Priority</span><span><i className="sw" style={{ background: 'var(--monitor)' }} />Monitor</span><span>value = review-list / all upcoming departures</span></div>
                  <div className="hours">
                    {(() => {
                      const mx = Math.max(1, ...leads.map((w) => w.monitored));
                      return leads.map((w) => (
                        <div key={w.id} className={`hrow ${w.id === 'l1' || w.id === 'l2' ? 'top' : ''}`}>
                          <span className="hl"><b>{w.label}</b></span>
                          <div className="hbar" title={`${w.prio} Priority, ${w.mon} Monitor, ${w.n} departures`}>
                            <i style={{ width: `${(w.prio / mx) * 100}%`, background: 'var(--priority)' }} />
                            <i style={{ width: `${(w.mon / mx) * 100}%`, background: 'var(--monitor)' }} />
                          </div>
                          <span className="hv">{w.monitored} / {w.n}</span>
                        </div>
                      ));
                    })()}
                  </div>
                </div>
              </section>

              <section className="panel">
                <div className="ph"><h2>Operational insights</h2><span className="meta">rule-based, from upcoming flights in view</span></div>
                <div className="pb">
                  <ul className="insights">
                    {ins.map((x, i) => <li key={i} className={`ins-${x.kind}`}><span className="ic">{x.kind === 'chk' ? '✓' : x.kind === 'biz' ? '$' : 'i'}</span><span>{x.text}</span></li>)}
                  </ul>
                  <div className="note">Observations describe the model’s risk ranking and forecast data available at the simulated time. They are suggested checks, not claims that a delay will occur or can be prevented.</div>
                </div>
              </section>
            </div>
          </div>
        </>
      )}

      <section className="aboutview" id="about-this-view" aria-label="About this view">
        <h2>About this view</h2>
        <p>
          You are viewing <b>{airlineName}</b> flights scheduled to depart after <b>{hh(hour)} ET</b> on {fmtDate(date)} (local departure date): {int(scope.length)} upcoming, {int(departed)} already departed.
          Each prediction was issued at its own cutoff, 24 hours before that flight’s scheduled departure; the last of today’s predictions was issued {lastCut !== null ? fmtEt(meta.epoch_utc, lastCut) : '—'}, so every score and category shown was available at this simulated time.
          The board uses nothing from after the simulated time; actual arrival results are available only in each flight’s hidden Outcome check. This is a historical replay, not a live feed.
        </p>
        {lowCoverage && (
          <p>
            <b>Data coverage:</b> the source data contains only {int(rows.length)} eligible flights network-wide for this date, versus a median of {int(median)} per day.
            The prediction population covers completed, non-diverted flights with a matched forecast, so low counts can reflect cancellations or data coverage rather than the full schedule.
          </p>
        )}
      </section>
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
