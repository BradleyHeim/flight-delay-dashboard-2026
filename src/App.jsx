import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { loadMeta, loadDay, prefetch } from './data/store.js';
import Overview from './components/Overview.jsx';
import Detail from './components/Detail.jsx';
import ModelInfo from './components/ModelInfo.jsx';
import { simUtcMin } from './lib/format.js';
import { OpsClock, OperatorBadge, UtilityButtons } from './components/HeaderControls.jsx';
import { DEFAULT_FILTERS, DEFAULT_HOUR, CLOCK_HOURS } from './lib/constants.js';
import { normaliseSettings } from './lib/business.js';
import Tour, { TourPrompt, buildSteps } from './components/Tour.jsx';

const store = {
  get(k, d) { try { const v = localStorage.getItem('fdrm.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('fdrm.' + k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
};

// Hash routes (plain names only, so they survive inside the Claude artifact frame):
//   #board-AA-2026-03-15-0600              overview: airline (or ALL), simulated date, simulated ET clock
//   #flight-2026-03-15-0600-2026030001234  flight detail at that simulated clock
function parseHash(meta) {
  const h = (location.hash || '').slice(1);
  const okHour = (x) => CLOCK_HOURS.includes(x);
  let m = h.match(/^board-([A-Z0-9]{2,3})-(\d{4}-\d{2}-\d{2})(?:-(\d{2})00)?$/);
  if (m && meta.dates.includes(m[2]) && (m[1] === 'ALL' || meta.airlines.some((a) => a.code === m[1]))) {
    const hr = m[3] ? +m[3] : DEFAULT_HOUR;
    return { view: 'overview', airline: m[1], date: m[2], hour: okHour(hr) ? hr : DEFAULT_HOUR };
  }
  m = h.match(/^flight-(\d{4}-\d{2}-\d{2})-(?:(\d{2})00-)?(\d{13})$/);
  if (m && meta.dates.includes(m[1])) {
    const hr = m[2] ? +m[2] : DEFAULT_HOUR;
    return { view: 'detail', date: m[1], hour: okHour(hr) ? hr : DEFAULT_HOUR, flightId: m[3] };
  }
  return null;
}
const hh2 = (h) => String(h).padStart(2, '0') + '00';

export default function App() {
  const [meta, setMeta] = useState(null);
  const [err, setErr] = useState(null);
  const [airline, setAirline] = useState(null);
  const [date, setDate] = useState(null);
  const [hour, setHour] = useState(DEFAULT_HOUR);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [view, setView] = useState('overview');
  const [flightId, setFlightId] = useState(null);
  const [rows, setRows] = useState(null);
  const [loading, setLoading] = useState(false);
  const [units, setUnits] = useState(() => store.get('units', 'us'));
  const [settings, setSettings] = useState(() => normaliseSettings(store.get('settings', {})));
  const [showModel, setShowModel] = useState(false);
  const [tableState, setTableState] = useState({ sort: 'p', page: 0, selected: new Set() });
  const [tour, setTour] = useState(false);
  const [tourPrompt, setTourPrompt] = useState(() => !store.get('tourSeen', false));
  const snap = useRef(null);
  const rowsRef = useRef(null);
  rowsRef.current = rows;

  useEffect(() => {
    loadMeta().then((m) => {
      setMeta(m);
      const r = parseHash(m);
      if (r?.view === 'detail') {
        setDate(r.date); setHour(r.hour); setFlightId(r.flightId); setView('detail'); setAirline(null);
      } else {
        setAirline(r?.airline ?? m.default.airline);
        setDate(r?.date ?? m.default.date);
        setHour(r?.hour ?? DEFAULT_HOUR);
      }
    }).catch((e) => setErr(String(e)));
  }, []);

  // Load the departure day being simulated (each file holds every airline's flights for that local date)
  useEffect(() => {
    if (!meta || !date) return;
    let live = true;
    setLoading(true);
    loadDay(date, meta).then((r) => {
      if (!live) return;
      setRows(r); setLoading(false);
      const i = meta.dates.indexOf(date);
      prefetch(meta.dates[i + 1], meta); prefetch(meta.dates[i - 1], meta);
    }).catch((e) => { if (live) { setErr(String(e)); setLoading(false); } });
    return () => { live = false; };
  }, [meta, date]);

  useEffect(() => {
    if (rows && !airline && flightId) {
      const f = rows.find((r) => r.id === flightId);
      setAirline(f ? f.al : meta.default.airline);
    }
  }, [rows, airline, flightId, meta]);

  useEffect(() => {
    if (!meta || !date) return;
    const want = view === 'detail' && flightId ? `#flight-${date}-${hh2(hour)}-${flightId}` : airline ? `#board-${airline}-${date}-${hh2(hour)}` : '';
    if (want && location.hash !== want) history.replaceState(null, '', want);
  }, [meta, view, date, hour, airline, flightId]);

  useEffect(() => {
    if (!meta) return;
    const onHash = () => {
      const r = parseHash(meta);
      if (!r) return;
      setDate(r.date); setHour(r.hour);
      if (r.view === 'detail') { setFlightId(r.flightId); setView('detail'); }
      else { setAirline(r.airline); setView('overview'); }
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [meta]);

  useEffect(() => store.set('units', units), [units]);
  useEffect(() => store.set('settings', settings), [settings]);

  const simT = useMemo(() => (meta && date ? simUtcMin(meta.epoch_utc, date, hour) : null), [meta, date, hour]);
  const resetTable = () => setTableState((s) => ({ ...s, page: 0, selected: new Set() }));
  const openFlight = useCallback((id) => { setFlightId(id); setView('detail'); window.scrollTo({ top: 0 }); }, []);
  const back = useCallback(() => { setView('overview'); }, []);
  // Changing the operator or the simulated clock returns to the board (a flight may no longer be upcoming / in scope)
  const changeClock = useCallback((d, h) => { if (d) setDate(d); if (h !== undefined && h !== null) setHour(h); resetTable(); setView('overview'); }, []);
  const changeAirline = useCallback((a) => { setAirline(a); setFilters((f) => ({ ...f, origin: 'ALL', dest: 'ALL' })); resetTable(); setView('overview'); }, []);

  const flight = useMemo(() => (rows && flightId ? rows.find((r) => r.id === flightId) : null), [rows, flightId]);

  // Guided tour: runs on the default view, then puts the viewer back exactly where they were.
  const startTour = useCallback(() => {
    snap.current = { airline, date, hour, filters, view, flightId, tableState };
    setTourPrompt(false); store.set('tourSeen', true); setShowModel(false); setTour(true);
  }, [airline, date, hour, filters, view, flightId, tableState]);
  const endTour = useCallback(() => {
    setTour(false);
    const s = snap.current;
    if (s) { setAirline(s.airline); setDate(s.date); setHour(s.hour); setFilters(s.filters); setTableState(s.tableState); setFlightId(s.flightId); setView(s.view); }
    window.scrollTo({ top: 0 });
  }, []);
  const tourRun = useCallback((action) => {
    const d = meta.default;
    if (action === 'board') {
      setAirline(d.airline); setDate(d.date); setHour(DEFAULT_HOUR); setFilters(DEFAULT_FILTERS);
      setTableState((s) => ({ ...s, sort: 'p', page: 0 })); setView('overview');
    } else if (action === 'flight') {
      const t = simUtcMin(meta.epoch_utc, d.date, DEFAULT_HOUR);
      const r = rowsRef.current;
      if (!r) return;
      let best = null;
      for (const x of r) if (x.al === d.airline && x.depUtcMin > t && (!best || x.rk < best.rk)) best = x;
      if (best) { setAirline(d.airline); setDate(d.date); setHour(DEFAULT_HOUR); setFlightId(best.id); setView('detail'); }
    }
  }, [meta]);
  const tourSteps = useMemo(() => (meta ? buildSteps({ airline: meta.default.airline }) : []), [meta]);

  if (err) return <div className="app"><div className="panel empty">Could not load data: {err}<br />If you opened index.html directly from disk, serve the folder over HTTP instead (see README).</div></div>;
  if (!meta || !airline || !date) return <div className="app"><div className="loading"><div><div className="spin" />Loading flight risk data…</div></div></div>;

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <div>
            <h1>Flight Delay Risk Monitor</h1>
            <div className="sub">Historical replay · 24-hour-ahead delay risk</div>
          </div>
        </div>
        <div className="hc">
          <OpsClock meta={meta} date={date} hour={hour} setClock={changeClock} />
          <OperatorBadge meta={meta} airline={airline} setAirline={changeAirline} />
          <UtilityButtons units={units} setUnits={setUnits} onInfo={() => setShowModel(true)} onTour={startTour} settings={settings} setSettings={setSettings} />
        </div>
      </header>

      {view === 'overview' || !flight ? (
        view === 'detail' && rows && !flight && !loading ? (
          <div className="panel empty">Flight {flightId} was not found on {date}. <button className="btn sm" onClick={back}>Back to overview</button></div>
        ) : (
          <Overview
            meta={meta} rows={rows} loading={loading} airline={airline} date={date} hour={hour} simT={simT} filters={filters} units={units} settings={settings}
            setFilters={setFilters} openFlight={openFlight}
            tableState={tableState} setTableState={setTableState} lastFlightId={flightId}
          />
        )
      ) : (
        <Detail meta={meta} flight={flight} rows={rows} units={units} settings={settings} back={back} openFlight={openFlight} airlineScope={airline} simT={simT} />
      )}

      <footer className="footer">
        <span>Historical replay of locked 24-hour-ahead model predictions. Decision support only — not a dispatch system.</span>
        <span>{meta.rows.toLocaleString('en-US')} scored flights · v1.2.0</span>
      </footer>
      {tour && <Tour steps={tourSteps} run={tourRun} onClose={endTour} />}
      {tourPrompt && !tour && view === 'overview' && rows && (
        <TourPrompt onStart={startTour} onDismiss={() => { setTourPrompt(false); store.set('tourSeen', true); }} />
      )}
      {showModel && <ModelInfo meta={meta} settings={settings} setSettings={setSettings} onClose={() => setShowModel(false)} />}
    </div>
  );
}
