import { useEffect, useMemo, useRef, useState } from 'react';
import { hh } from '../lib/format.js';
import { CLOCK_HOURS } from '../lib/constants.js';
import InfoTip from './InfoTip.jsx';
import { GLOSSARY } from '../lib/glossary.js';
import { REF_OPTIONS, DEFAULT_SETTINGS, breakEven, validCosts } from '../lib/business.js';

/** Close a popover on outside click or Escape. */
function useDismiss(open, setOpen, ref) {
  useEffect(() => {
    if (!open) return;
    const down = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const key = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key); };
  }, [open, setOpen, ref]);
}

const CalIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>
);
const ClockIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>
);
const Chevron = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="m6 9 6 6 6-6" /></svg>
);

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const pad = (n) => String(n).padStart(2, '0');

/** Simulated operations time: a calendar + clock popover, with one-hour step buttons. */
export function OpsClock({ meta, date, hour, setClock }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useDismiss(open, setOpen, ref);
  const [view, setView] = useState(date.slice(0, 7)); // YYYY-MM shown in the calendar
  useEffect(() => { if (open) setView(date.slice(0, 7)); }, [open, date]);
  const avail = useMemo(() => new Set(meta.dates), [meta]);
  const months = useMemo(() => [...new Set(meta.dates.map((d) => d.slice(0, 7)))], [meta]);
  const mi = months.indexOf(view);
  const [y, m] = view.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => `${view}-${pad(i + 1)}`)];
  const di = meta.dates.indexOf(date);
  const hi = CLOCK_HOURS.indexOf(hour);
  const step = (dh) => {
    const j = hi + dh;
    if (j >= 0 && j < CLOCK_HOURS.length) setClock(null, CLOCK_HOURS[j]);
    else if (dh > 0 && di < meta.dates.length - 1) setClock(meta.dates[di + 1], CLOCK_HOURS[0]);
    else if (dh < 0 && di > 0) setClock(meta.dates[di - 1], CLOCK_HOURS[CLOCK_HOURS.length - 1]);
  };
  const label = new Date(date + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

  return (
    <div className="opsclock" ref={ref}>
      <span className="hc-label">Simulated ops time <InfoTip text={GLOSSARY.clock} label="Simulated ops time" size={11} /></span>
      <div className="oc-row">
        <button className="oc-step" aria-label="One hour earlier" onClick={() => step(-1)} disabled={di <= 0 && hi <= 0}>‹</button>
        <button className="oc-main" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <span className="oc-part"><CalIcon />{label}</span>
          <span className="oc-sep" />
          <span className="oc-part"><ClockIcon />{hh(hour)} ET</span>
          <Chevron />
        </button>
        <button className="oc-step" aria-label="One hour later" onClick={() => step(1)} disabled={di >= meta.dates.length - 1 && hi >= CLOCK_HOURS.length - 1}>›</button>
      </div>
      {open && (
        <div className="pop oc-pop" role="dialog" aria-label="Set simulated operations time">
          <div className="cal">
            <div className="cal-head">
              <button className="oc-step" aria-label="Previous month" disabled={mi <= 0} onClick={() => setView(months[mi - 1])}>‹</button>
              <b>{MONTHS[m - 1]} {y}</b>
              <button className="oc-step" aria-label="Next month" disabled={mi >= months.length - 1} onClick={() => setView(months[mi + 1])}>›</button>
            </div>
            <div className="cal-grid">
              {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <span key={i} className="cal-dow">{d}</span>)}
              {cells.map((d, i) => d === null ? <span key={'e' + i} /> : (
                <button key={d} className="cal-day" disabled={!avail.has(d)} aria-pressed={d === date} onClick={() => setClock(d)}>{Number(d.slice(8))}</button>
              ))}
            </div>
          </div>
          <div className="clk">
            <div className="clk-head"><b>Clock (ET)</b></div>
            <div className="clk-grid">
              {CLOCK_HOURS.map((h) => <button key={h} className="clk-h" aria-pressed={h === hour} onClick={() => setClock(null, h)}>{hh(h)}</button>)}
            </div>
            <p className="clk-note">03:00 is the earliest time at which every prediction for the day has been issued.</p>
            <button className="btn sm primary" onClick={() => setOpen(false)}>Done</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Operator identity: who the coordinator is working for. A neutral monogram (no airline branding). */
export function OperatorBadge({ meta, airline, setAirline }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useDismiss(open, setOpen, ref);
  const list = useMemo(() => meta.airlines.slice().sort((a, b) => b.flights - a.flights), [meta]);
  const cur = airline === 'ALL' ? { code: 'ALL', name: 'All airlines' } : meta.airlines.find((a) => a.code === airline);
  return (
    <div className="operator" ref={ref}>
      <button className="op-main" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className={`mono ${cur.code === 'ALL' ? 'net' : ''}`} aria-hidden="true">{cur.code === 'ALL' ? '✦' : cur.code}</span>
        <span className="op-text">
          <span className="hc-label">{cur.code === 'ALL' ? 'Network view' : 'Operator view'}</span>
          <span className="op-name">{cur.name}</span>
        </span>
        <Chevron />
      </button>
      {open && (
        <ul className="pop op-pop" role="listbox" aria-label="Choose operator">
          {list.map((a) => (
            <li key={a.code} role="option" aria-selected={a.code === airline}>
              <button onClick={() => { setAirline(a.code); setOpen(false); }}>
                <span className="mono sm" aria-hidden="true">{a.code}</span>
                <span className="op-li-name">{a.name}</span>
                <span className="op-li-n">{a.flights.toLocaleString('en-US')} flights</span>
              </button>
            </li>
          ))}
          <li role="option" aria-selected={airline === 'ALL'} className="op-net">
            <button onClick={() => { setAirline('ALL'); setOpen(false); }}>
              <span className="mono sm net" aria-hidden="true">✦</span>
              <span className="op-li-name">All airlines — network view</span>
              <span className="op-li-n">{meta.rows.toLocaleString('en-US')} flights</span>
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}

/** Viewer settings: risk reference on flight pages + an optional business case (display-only). */
function SettingsButton({ settings, setSettings }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useDismiss(open, setOpen, ref);
  const [draft, setDraft] = useState({ fp: String(settings.fp), fn: String(settings.fn) });
  useEffect(() => { if (open) setDraft({ fp: String(settings.fp), fn: String(settings.fn) }); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const setCost = (k, v) => {
    setDraft((d) => ({ ...d, [k]: v }));
    const n = Number(String(v).replace(/[$,\s]/g, ''));
    if (v !== '' && Number.isFinite(n) && n >= 0) setSettings((s) => ({ ...s, [k]: n }));
  };
  const t = breakEven(settings);
  return (
    <div className="settings" ref={ref}>
      <button className="icon-btn" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((o) => !o)} title="Settings" aria-label="Settings">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2.2" /><circle cx="10" cy="17" r="2.2" /></svg>
      </button>
      {open && (
        <div className="pop set-pop" role="dialog" aria-label="Settings">
          <div className="set-h">Yes/no call on each flight — flag it when…</div>
          <div className="set-opts" role="radiogroup" aria-label="Yes/no rule">
            {REF_OPTIONS.map((o) => (
              <label key={o.id} className={`set-opt ${settings.ref === o.id ? 'on' : ''}`}>
                <input type="radio" name="riskref" checked={settings.ref === o.id} onChange={() => setSettings((s) => ({ ...s, ref: o.id }))} />
                <span><b>{o.label}</b><small>{o.hint}</small></span>
              </label>
            ))}
          </div>
          {settings.ref === 'cost' && (
            <div className="set-cost">
              <label>
                <span>False positive<small>flagged for review, but arrived on time</small></span>
                <span className="money-in"><i>$</i><input inputMode="decimal" value={draft.fp} onChange={(e) => setCost('fp', e.target.value)} aria-label="Cost of a false positive in dollars" /></span>
              </label>
              <label>
                <span>False negative<small>not flagged, but arrived 15+ min late</small></span>
                <span className="money-in"><i>$</i><input inputMode="decimal" value={draft.fn} onChange={(e) => setCost('fn', e.target.value)} aria-label="Cost of a false negative in dollars" /></span>
              </label>
              <div className="set-be">{validCosts(settings)
                ? <>Break-even cut-off <b>{(t * 100).toFixed(1)}%</b><small>review when estimated risk ≥ FP ÷ (FP + FN). Correct calls count as $0.</small></>
                : <small>Enter two non-negative costs (not both zero).</small>}</div>
              <p className="set-note">The ${DEFAULT_SETTINGS.fp} / ${DEFAULT_SETTINGS.fn} defaults are placeholders — enter your own. Assumes the estimate is a fair chance; on the 2026 holdout, estimates above about 50% ran a few points high.</p>
            </div>
          )}
          <p className="set-note">Display only: categories, ranks, KPIs and exports never change. Saved in this browser.</p>
          <button className="btn sm" onClick={() => setSettings({ ...DEFAULT_SETTINGS })}>Reset to defaults</button>
        </div>
      )}
    </div>
  );
}

/** Compact icon buttons: units toggle, settings, model info. */
export function UtilityButtons({ units, setUnits, onInfo, onTour, settings, setSettings }) {
  return (
    <div className="utils">
      <button className="icon-btn" onClick={() => setUnits(units === 'us' ? 'metric' : 'us')} title="Switch weather units" aria-label={`Weather units: ${units === 'us' ? 'US' : 'Metric'}. Switch.`}>
        {units === 'us' ? '°F' : '°C'}
      </button>
      <SettingsButton settings={settings} setSettings={setSettings} />
      <button className="icon-btn" onClick={onTour} title="Take the tour" aria-label="Take the tour">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9.5" /><path d="M9.3 9.2a2.8 2.8 0 0 1 5.4 1c0 1.9-2.7 2.4-2.7 4" /><path d="M12 17.2v.3" /></svg>
      </button>
      <button className="icon-btn" onClick={onInfo} title="About the model" aria-label="About the model">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9.5" /><path d="M12 11v6M12 7.5v.5" strokeLinecap="round" /></svg>
      </button>
    </div>
  );
}
