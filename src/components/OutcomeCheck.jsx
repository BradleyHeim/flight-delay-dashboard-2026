import { useEffect, useState } from 'react';
import { loadOutcomes } from '../data/store.js';
import { airlineDayAverage, money, flightCall } from '../lib/business.js';

const pc = (v) => `${Math.round(v * 100)}%`;

function fmtMinutes(m) {
  if (m === 0) return 'On time (0 min)';
  const a = Math.abs(m);
  const hm = a >= 60 ? ` (${Math.floor(a / 60)} h ${String(a % 60).padStart(2, '0')} min)` : '';
  return m > 0 ? `+${a} min late${hm}` : `${a} min early${hm}`;
}

/**
 * After-the-fact check, hidden by default. Fetches the day's outcome file only when revealed.
 * Shows the observed arrival delay and how the frozen model / review list compared with it.
 */
export default function OutcomeCheck({ flight: f, rows, settings, open, setOpen }) {
  const [state, setState] = useState({ status: 'idle' });
  const [tiers, setTiers] = useState(null);

  useEffect(() => {
    if (!open) return;
    let live = true;
    setState({ status: 'loading' });
    loadOutcomes(f.date)
      .then((m) => { if (live) setState(m.has(f.id) ? { status: 'ok', min: m.get(f.id) } : { status: 'missing' }); })
      .catch(() => { if (live) setState({ status: 'error' }); });
    fetch('./data/calibration.json').then((r) => (r.ok ? r.json() : null))
      .then((c) => { if (live && c?.holdout_2026_summary?.tiers) setTiers(Object.fromEntries(c.holdout_2026_summary.tiers.map((t) => [t.tier, t]))); })
      .catch(() => {});
    return () => { live = false; };
  }, [open, f.id, f.date]);

  let body = null;
  if (open && state.status === 'loading') body = <p className="oc-muted">Loading the recorded outcome…</p>;
  if (open && state.status === 'error') body = <p className="oc-muted">The outcome file could not be loaded.</p>;
  if (open && state.status === 'missing') body = <p className="oc-muted">No recorded outcome for this flight.</p>;
  if (open && state.status === 'ok') {
    const m = state.min;
    const late = m >= 15;
    const flagged = f.tier !== 'routine';
    const tierName = f.tier[0].toUpperCase() + f.tier.slice(1);
    let verdict, kind, context = null;
    if (flagged && late) { verdict = `${tierName} flight, and it arrived 15+ min late — the review list caught it.`; kind = 'hit'; }
    else if (flagged && !late) {
      verdict = `${tierName} flight, but it did not arrive 15+ min late — a false alarm for the review list.`; kind = 'miss';
      if (tiers?.[f.tier]) context = `Expected fairly often: across January–June 2026, ${pc(tiers[f.tier].observed_late)} of ${f.tier} flights were late, so ${pc(1 - tiers[f.tier].observed_late)} were not.`;
    } else if (!flagged && late) {
      verdict = 'Routine flight, but it arrived 15+ min late — the review list missed it.'; kind = 'miss';
      if (tiers?.routine) context = `Routine flights were late ${pc(tiers.routine.observed_late)} of the time in January–June 2026 and accounted for ${pc(tiers.routine.share_of_all_delays)} of all late arrivals.`;
    } else { verdict = 'Routine flight, and it was not 15+ min late — consistent with its category.'; kind = 'hit'; }
    const call = flightCall(f, settings);
    const mode = call.mode;
    const callRight = call.yes === late;
    let refNote;
    if (mode === 'cost') {
      const t = call.t;
      const take = call.yes;
      const what = (flag) => (flag ? (late ? ['caught the delay', 0] : ['flagged it, but it arrived on time (a false positive)', settings.fp]) : (late ? ['missed the delay (a false negative)', settings.fn] : ['correctly left it alone', 0]));
      const [lw, lc] = what(flagged), [rw, rc] = what(take);
      refNote = <>With your costs: the review list {lw} → <b>{money(lc)}</b>. Your break-even rule ({(t * 100).toFixed(1)}%) would have {rw} → <b>{money(rc)}</b>. One flight is luck either way — About the model totals both over all of January–June 2026.</>;
    } else if (mode === 'list') {
      const avg = airlineDayAverage(rows, f.al);
      refNote = <>The estimate was <b>{(f.p / avg).toFixed(1)}× {f.al}’s average today</b> ({(avg * 100).toFixed(1)}%). One flight can’t confirm or refute a risk estimate; the category check above is what the review list is judged on.</>;
    } else {
      refNote = <>One flight can’t confirm or refute a risk estimate. Across January–June 2026 the 50% call was right for 77.0% of flights — only a little above the 76.2% from always saying “on time”, because 15+ minute delays are uncommon and hard to call a day ahead. That is why the review list ranks flights instead.</>;
    }
    body = (
      <>
        <div className="oc-grid">
          <div className="oc-cell"><span>Actual arrival vs schedule</span><b className={m >= 15 ? 'oc-late' : m > 0 ? '' : 'oc-early'}>{fmtMinutes(m)}</b></div>
          <div className="oc-cell"><span>Arrived 15+ min late?</span><b>{late ? 'Yes' : 'No'}</b></div>
          <div className="oc-cell"><span>Estimated delay risk</span><b>{(f.p * 100).toFixed(1)}%</b></div>
          <div className="oc-cell"><span>Call · {call.rule}</span><b>{call.label} <em className={callRight ? 'oc-right' : 'oc-wrong'}>{callRight ? '✓ right' : '✗ wrong'}</em></b></div>
        </div>
        <p className={`oc-verdict ${kind}`}>{verdict}</p>
        {context && <p className="oc-muted">{context}</p>}
        <p className="oc-muted">{refNote}</p>
      </>
    );
  }

  return (
    <div className="outcome">
      <div className="oc-head">
        <div>
          <b>Outcome check</b>
          <span className="oc-muted"> · after-the-fact, not known at the simulated time; never used by the model, the board or exports</span>
        </div>
        <button className="btn sm" aria-expanded={open} onClick={() => setOpen(!open)}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            {open ? <><path d="M3 3l18 18" /><path d="M10.6 6.1A9.9 9.9 0 0 1 12 6c5 0 9 6 9 6a17 17 0 0 1-3.2 3.7M6.3 7.6C4.2 9.1 3 12 3 12s4 6 9 6c1.4 0 2.7-.4 3.9-1" /></> : <><path d="M3 12s4-6 9-6 9 6 9 6-4 6-9 6-9-6-9-6z" /><circle cx="12" cy="12" r="2.5" /></>}
          </svg>
          {open ? 'Hide actual outcome' : 'Show actual outcome'}
        </button>
      </div>
      {open && <div className="oc-body">{body}</div>}
    </div>
  );
}
