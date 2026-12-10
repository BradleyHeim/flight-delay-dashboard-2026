import InfoTip from './InfoTip.jsx';
import { GLOSSARY } from '../lib/glossary.js';
import { useMemo, useEffect, useRef } from 'react';
import { pct, int, temp, wxLabel, wxSeverity, riskColor, until, TIERS } from '../lib/format.js';

const PAGE = 50;
const SORTS = {
  p: { label: 'Highest risk', fn: (a, b) => b.p - a.p || a.id.localeCompare(b.id) },
  dep: { label: 'Departing soonest', fn: (a, b) => a.depUtcMin - b.depUtcMin || b.p - a.p },
};

export function TierBadge({ tier, big }) {
  return <span className={`badge ${tier} ${big ? 'lg' : ''}`} title={TIERS[tier].desc}>{TIERS[tier].label}</span>;
}

export function Wx({ w, units, code }) {
  if (!w || w.wc === null) return <span className="wx" style={{ color: 'var(--faint)' }}>Forecast unavailable</span>;
  return <span className="wx"><i className={`dot ${wxSeverity(w.wc)}`} />{code} {wxLabel(w.wc)} · {temp(w.t, units)}</span>;
}

export default function FlightTable({ meta, rows, units, openFlight, state, setState, lastFlightId, onDownload, onCopy, airline, loading, simT }) {
  const sorted = useMemo(() => [...rows].sort(SORTS[state.sort].fn), [rows, state.sort]);
  const pages = Math.max(1, Math.ceil(sorted.length / PAGE));
  const page = Math.min(state.page, pages - 1);
  const view = sorted.slice(page * PAGE, page * PAGE + PAGE);
  const sel = state.selected;
  const selIn = rows.reduce((t, r) => t + (sel.has(r.id) ? 1 : 0), 0);
  const wrapRef = useRef(null);

  useEffect(() => { // restore scroll position to the flight we came back from
    if (!lastFlightId || !wrapRef.current) return;
    const el = wrapRef.current.querySelector(`[data-id="${lastFlightId}"]`);
    if (el) el.scrollIntoView({ block: 'center' });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (id) => setState((s) => { const n = new Set(s.selected); n.has(id) ? n.delete(id) : n.add(id); return { ...s, selected: n }; });
  const allOnPage = view.length > 0 && view.every((r) => sel.has(r.id));
  const togglePage = () => setState((s) => { const n = new Set(s.selected); view.forEach((r) => (allOnPage ? n.delete(r.id) : n.add(r.id))); return { ...s, selected: n }; });

  return (
    <section className="panel">
      <div className="ph">
        <h2>Upcoming flights</h2>
        <InfoTip text="Click any flight — its blue number or the View button — to open its full view: route, forecast weather, history and the outcome check." label="How to open a flight" />
        <span className="meta">{int(rows.length)} flights · sorted by {SORTS[state.sort].label.toLowerCase()} · times local to each departure airport{loading ? ' · updating…' : ''}</span>
        <span className="grow" />
        <div className="seg" role="group" aria-label="Sort">
          {Object.entries(SORTS).map(([k, s]) => <button key={k} aria-pressed={state.sort === k} onClick={() => setState((x) => ({ ...x, sort: k, page: 0 }))}>{s.label}</button>)}
        </div>
      </div>
      <div className="tierkey" aria-label="Category key">
        <span><TierBadge tier="priority" /> review first · riskiest 5%</span>
        <span><TierBadge tier="monitor" /> next 15%</span>
        <span><TierBadge tier="routine" /> the rest</span>
        <span className="tk-note">Priority + Monitor = the review list</span>
      </div>
      <div className="tbl-wrap" ref={wrapRef} style={{ maxHeight: 'min(68vh, 760px)', overflowY: 'auto' }}>
        {rows.length === 0 ? <div className="empty">No upcoming flights match these filters. Try a wider “Departs within” window, an earlier simulated clock, or resetting filters.</div> : (
          <table className="flights">
            <thead>
              <tr>
                <th><input type="checkbox" className="rowchk" checked={allOnPage} onChange={togglePage} aria-label="Select all on this page" /></th>
                <th>Flight</th><th>Route</th><th>Departs (local) <InfoTip text={GLOSSARY.localTime} label="Local time" size={11} /></th>
                <th>Estimated delay risk (15+ min late) <InfoTip text={GLOSSARY.risk} label="Estimated delay risk" size={11} /></th><th>Category <InfoTip text={GLOSSARY.category} label="Category" size={11} /></th>
                <th className="num">Airline/day rank <InfoTip text={GLOSSARY.rank} label="Airline/day rank" size={11} /></th>
                <th className="col-hide-sm">Origin forecast</th><th className="col-hide-sm">Destination forecast</th>
                <th className="col-view"><span className="sr-only">Open flight view</span></th>
              </tr>
            </thead>
            <tbody>
              {view.map((r) => (
                <tr key={r.id} data-id={r.id} className={sel.has(r.id) || r.id === lastFlightId ? 'sel' : ''} onClick={() => openFlight(r.id)} title={`Open ${r.code}’s full flight view`}>
                  <td onClick={(e) => e.stopPropagation()}><input type="checkbox" className="rowchk" checked={sel.has(r.id)} onChange={() => toggle(r.id)} aria-label={`Select ${r.code}`} /></td>
                  <td><button className="flink" tabIndex={-1} onClick={(e) => { e.stopPropagation(); openFlight(r.id); }}>{r.code}</button><div className="fsub">{r.carrier}</div></td>
                  <td className="route">{r.o} → {r.d}</td>
                  <td className="time">{r.depLocal} <span className="fsub">{r.dtz}</span><div className="fsub">in {until(r.depUtcMin - simT)}</div></td>
                  <td>
                    <div className="riskcell">
                      <div className="bar"><i style={{ width: `${r.p * 100}%`, background: riskColor(r.p) }} /></div>
                      <span className="riskpct">{pct(r.p)}</span>
                    </div>
                  </td>
                  <td><TierBadge tier={r.tier} /></td>
                  <td className="num">#{r.rk} <span className="fsub">of {int(r.n)}</span></td>
                  <td className="col-hide-sm"><Wx w={r.wx.o} units={units} code={r.o} /></td>
                  <td className="col-hide-sm"><Wx w={r.wx.d} units={units} code={r.d} /></td>
                  <td className="col-view">
                    <button className="viewbtn" onClick={(e) => { e.stopPropagation(); openFlight(r.id); }} aria-label={`Open ${r.code} ${r.o} to ${r.d} flight view`}>
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 3h6v6M10 14 21 3M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5" /></svg>
                      <span>View</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div className="tbl-foot">
        <span>{rows.length ? `${page * PAGE + 1}–${Math.min(rows.length, (page + 1) * PAGE)} of ${int(rows.length)}` : '0 flights'}</span>
        <button className="btn sm" disabled={page === 0} onClick={() => setState((s) => ({ ...s, page: page - 1 }))}>Previous</button>
        <button className="btn sm" disabled={page >= pages - 1} onClick={() => setState((s) => ({ ...s, page: page + 1 }))}>Next</button>
        <span className="grow" />
        {sel.size > 0 && <button className="btn sm ghost" onClick={() => setState((s) => ({ ...s, selected: new Set() }))}>Clear selection ({sel.size})</button>}
        <button className="btn sm" onClick={onCopy}>Copy CSV</button>
        <button className="btn sm primary" onClick={onDownload}>Export {selIn ? `${selIn} selected` : `all ${int(rows.length)}`} (CSV)</button>
      </div>
    </section>
  );
}
