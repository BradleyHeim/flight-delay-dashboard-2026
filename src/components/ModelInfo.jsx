import { useEffect, useMemo, useRef, useState } from 'react';
import { breakEven, holdoutCosts, money, validCosts } from '../lib/business.js';

export default function ModelInfo({ meta, settings, setSettings, onClose }) {
  const m = meta.model;
  const ref = useRef(null);
  const [cal, setCal] = useState(null);
  const [ev, setEv] = useState(null);
  useEffect(() => {
    fetch('./data/calibration.json').then((r) => (r.ok ? r.json() : null)).then(setCal).catch(() => setCal(null));
    fetch('./data/model_evidence.json').then((r) => (r.ok ? r.json() : null)).then(setEv).catch(() => setEv(null));
  }, []);
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    ref.current?.focus();
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  const M = [
    [m.holdout_pr_auc.toFixed(6), 'Holdout PR-AUC (average precision)'],
    [m.holdout_roc_auc.toFixed(5), 'Holdout ROC-AUC'],
    [`${(m.top20_precision * 100).toFixed(1)}%`, 'Precision in top-20% risk'],
    [`${m.top20_lift.toFixed(3)}×`, 'Top-20% lift over base rate'],
    [m.holdout_flights.toLocaleString('en-US'), 'Eligible 2026 holdout flights'],
    [`${(m.holdout_delay_rate * 100).toFixed(2)}%`, 'Actual 15+ min delay rate'],
    [m.baseline_pr_auc.toFixed(6), 'PR-AUC of a no-skill baseline'],
  ];
  return (
    <div className="scrim" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="mi-t" onClick={(e) => e.stopPropagation()} tabIndex={-1} ref={ref}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          <div style={{ flex: 1 }}>
            <h2 id="mi-t">About the model</h2>
            <div className="sub">{m.name} · {m.predictors} predictors · BTS flight records + ECMWF forecasts via Open-Meteo</div>
          </div>
          <button className="btn" onClick={onClose} aria-label="Close">Close</button>
        </div>

        <h3>Verified final performance — locked, January–June 2026 holdout</h3>
        <div className="metrics">{M.map(([v, k]) => <div className="metric" key={k}><div className="v">{v}</div><div className="k">{k}</div></div>)}</div>
        <p className="note">These published results are fixed. They describe the whole 2026 holdout and <b>do not change</b> when you filter the dashboard. The July–December 2025 development results below (mean PR-AUC {m.dev_cv_pr_auc.toFixed(3)}) are a separate study used to choose the model; they are not the 2026 test.</p>

        <h3>What is predicted</h3>
        <ul>
          <li><b>Target:</b> whether a U.S. domestic flight arrives <b>15 or more minutes late</b> versus its scheduled arrival.</li>
          <li><b>Estimated delay risk:</b> the model’s <b>uncalibrated score</b> for that outcome, shown as a percentage. Its tested use is <b>ranking</b> flights; it is not a validated probability for any single flight, not a confidence interval and not a guarantee.</li>
          <li><b>Population:</b> completed, non-diverted flights between a fixed network of 30 major airports. Cancelled and diverted flights are outside the population, so this is not a cancellation predictor and not a complete live schedule.</li>
        </ul>

        <h3>How the model was chosen — July–December 2025 development</h3>
        <ModelChoice ev={ev} />

        <h3>What weather forecasts add</h3>
        <WeatherValue ev={ev} />

        <h3>How the 2026 holdout turned out</h3>
        <TierResults cal={cal} />

        <h3>How closely the estimates match reality</h3>
        <p>No calibration adjustment was applied: sigmoid and isotonic calibration were tested on late-2025 development data and did not clearly improve on the model’s own output.</p>
        <ul>
          <li><b>Where most flights are, scores tracked actual late rates closely.</b> Half of all flights score below 19% and 90% score below 43%. Up to a 45% score, the share that arrived late was within 1.7 points of the estimate.</li>
          <li><b>Above about 50%, fewer flights were late than estimated</b>: 64% → 60% late, 74% → 67%, 84% → 74%.</li>
          <li><b>Scores of 90%+ are rare</b> — 260 of 1.2 million flights (51 at 95%+). Flights scored 95–98% were late 83% of the time (46 flights; 95% interval 69–91%). Read very high values as “among the riskiest flights of the day”, not as a near-certain delay.</li>
          <li><b>December 2025</b> (development check) leaned the other way, with observed rates slightly above the estimates between 40% and 80%; by month in 2026 the average gap ranged from −0.8 to +3.4 points (March highest).</li>
        </ul>
        <Reliability cal={cal} />
        <p className="note">Points above the dashed line: more flights were late than estimated; below: fewer. 2026 values are exact (10 fixed score bands); the December 2025 curve is approximate. These are aggregate evaluation results only and never change scores, tiers or the policy.</p>

        <h3>Why tiers use rankings instead of a probability threshold</h3>
        <ul>
          <li>Within each airline and local departure date, flights are ranked by probability (ties broken by flight ID). The top <b>5%</b> (rounded up) are <b>Priority</b>; the next flights up to the top <b>20%</b> are <b>Monitor</b>; the rest are <b>Routine</b>.</li>
          <li>A fixed budget matches limited review capacity: every airline gets a workable list each day, whether that day is calm or disrupted. A fixed cut-off such as 0.50 or 0.20 would flag very different numbers of flights from one day to the next — <b>a 0.20 probability threshold is not a top-20% alert budget</b>.</li>
          <li>The review-list total always includes Priority flights; the two are never added twice. Each flight also shows a <b>yes/no call</b> that follows Settings: on the review list (default), estimate ≥ 50% (“likely late”), or above your business-case break-even (“review”). It never changes categories. The 50% call alone adds little: only 5.7% of 2026 flights scored 50%+, it caught 13.5% of late flights, and it was right for 77.0% of flights versus 76.2% for always saying “on time”. The business-case table below compares all three rules in dollars.</li>
          <li>In the all-airlines view, tiers are still each airline’s own day ranking — they are not re-ranked across airlines.</li>
        </ul>

        <h3>Business case: what your costs say about January–June 2026</h3>
        <BusinessCase settings={settings} setSettings={setSettings} />

        <h3>Timing</h3>
        <ul>
          <li>Each flight was scored <b>exactly 24 hours before its own scheduled departure</b>, using only information available at that cutoff (forecasts issued before it and cutoff-aware history).</li>
          <li>The dashboard simulates an operations clock: you pick a date and an Eastern-time hour, and it shows only flights that have not yet departed that day. Every departure day’s last prediction is issued by 02:59 ET that same day, so from 03:00 ET the full airline/day ranking (and therefore each flight’s category) already exists. Nothing after the simulated time is used.</li>
          <li>Predictions on the board were issued at different times (each 24 h before its own flight); none of this is a live forecast.</li>
        </ul>

        <h3>Limitations</h3>
        <ul>
          <li>Actual 2026 arrival results appear only in each flight’s <b>Outcome check</b> (Record details), hidden until you reveal it. They are never used by the model, the board, the categories or exports. No delay causes, gates, crew, passenger or aircraft-connection data are included.</li>
          <li>Weather and history are shown as context; the dashboard does not claim they caused any delay.</li>
          <li>How closely estimates match reality can shift with the season and the overall delay rate; one month of development data cannot guarantee it for every month or subgroup.</li>
          <li>The model, scores and policy are frozen: the dashboard never retrains, recalibrates or re-scores.</li>
        </ul>
      </div>
    </div>
  );
}

/** Reliability (calibration) chart: estimated risk vs observed late share, one line per series in data/calibration.json. */
function Reliability({ cal }) {
  if (!cal?.series?.length) return <p className="note">Calibration chart unavailable.</p>;
  const W = 430, H = 300, L = 44, B = 36, T = 10, Rm = 22;
  const x = (v) => L + v * (W - L - Rm), y = (v) => H - B - v * (H - B - T);
  const colors = ['#9aa7bd', '#d6451f', '#2457c5']; // dev 2025 (muted), 2026 holdout (emphasis)
  const ticks = [0, 0.2, 0.4, 0.6, 0.8, 1];
  return (
    <div className="relwrap">
      <svg viewBox={`0 0 ${W} ${H}`} className="relchart" role="img" aria-label="Reliability chart: estimated delay risk versus observed share of late flights">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={y(0)} y2={y(1)} stroke="#eef1f5" />
            <line x1={x(0)} x2={x(1)} y1={y(t)} y2={y(t)} stroke="#eef1f5" />
            <text x={x(t)} y={H - B + 15} textAnchor="middle" className="rel-tick">{Math.round(t * 100)}%</text>
            <text x={L - 6} y={y(t) + 4} textAnchor="end" className="rel-tick">{Math.round(t * 100)}%</text>
          </g>
        ))}
        <line x1={x(0)} y1={y(0)} x2={x(1)} y2={y(1)} stroke="#9aa4b3" strokeDasharray="4 4" />
        {cal.series.map((s, i) => (
          <g key={s.id}>
            <polyline fill="none" stroke={colors[i % 3]} strokeWidth="2.2" points={s.bins.map((b) => `${x(b.predicted)},${y(b.observed)}`).join(' ')} />
            {s.bins.map((b, j) => <circle key={j} cx={x(b.predicted)} cy={y(b.observed)} r="3.4" fill={colors[i % 3]}><title>{`${s.label}: estimated ${Math.round(b.predicted * 100)}% → observed ${Math.round(b.observed * 100)}%${b.n ? ` (${b.n.toLocaleString('en-US')} flights)` : ''}`}</title></circle>)}
          </g>
        ))}
        <text x={(x(0) + x(1)) / 2} y={H - 4} textAnchor="middle" className="rel-axis">Estimated delay risk</text>
        <text transform={`translate(12 ${(y(0) + y(1)) / 2}) rotate(-90)`} textAnchor="middle" className="rel-axis">Observed share late</text>
      </svg>
      <ul className="rel-legend">
        {cal.series.map((s, i) => (
          <li key={s.id}><i style={{ background: colors[i % 3] }} />{s.label}{s.flights ? ` · ${s.flights.toLocaleString('en-US')} flights` : ''}{s.approximate ? ' · approximate' : ''}</li>
        ))}
        <li><i className="dash" />Perfect match</li>
      </ul>
    </div>
  );
}

function CostInput({ label, sub, value, onChange }) {
  const [v, setV] = useState(String(value));
  useEffect(() => { setV((cur) => (Number(cur) === value ? cur : String(value))); }, [value]);
  return (
    <label className="bc-in">
      <span>{label}<small>{sub}</small></span>
      <span className="money-in"><i>$</i><input inputMode="decimal" value={v} aria-label={`${label} cost in dollars`}
        onChange={(e) => { setV(e.target.value); const n = Number(e.target.value.replace(/[$,\s]/g, '')); if (e.target.value !== '' && Number.isFinite(n) && n >= 0) onChange(n); }} /></span>
    </label>
  );
}

/** Totals the viewer's own costs over the 2026 holdout (aggregate table), for the review list vs cost-based rules. */
function BusinessCase({ settings, setSettings }) {
  const [table, setTable] = useState(null);
  useEffect(() => {
    fetch('./data/holdout_cost_table.json').then((r) => (r.ok ? r.json() : null)).then(setTable).catch(() => setTable(null));
  }, []);
  const res = useMemo(() => holdoutCosts(table, settings), [table, settings]);
  const t = breakEven(settings);
  const n = (x) => x.toLocaleString('en-US');
  const rows = res && [
    ['Review list (top 20% of each airline’s day)', res.list, 'The frozen policy'],
    [`Your break-even rule (risk ≥ ${(res.cutoff * 100).toFixed(1)}%)`, res.rule, 'Same scores, your costs'],
    ['50% line (“likely late”)', res.half, 'The model’s default yes/no'],
    ['Review nothing', res.none, 'Every late flight is a false negative'],
    ['Review everything', res.all, 'Every on-time flight is a false positive'],
  ];
  const best = rows && Math.min(...rows.map((r) => r[1].cost));
  return (
    <>
      <p>Enter what a wrong call costs your operation. A <b>false positive</b> is a flight you prepare for (extra checks, spare crew on standby, early passenger messages) that then arrives on time. A <b>false negative</b> is a late flight you did not prepare for (missed connections, rebooking, crew overtime, compensation). Correct calls count as $0, so the totals compare the cost of mistakes.</p>
      <div className="bc-inputs">
        <CostInput label="False positive" sub="reviewed, arrived on time" value={settings.fp} onChange={(v) => setSettings((s) => ({ ...s, fp: v }))} />
        <CostInput label="False negative" sub="not reviewed, arrived 15+ min late" value={settings.fn} onChange={(v) => setSettings((s) => ({ ...s, fn: v }))} />
        <div className="bc-be">{validCosts(settings) ? <>Break-even cut-off<b>{(t * 100).toFixed(1)}%</b><small>FP ÷ (FP + FN)</small></> : <small>Enter two non-negative costs, not both zero.</small>}</div>
      </div>
      {!table && <p className="note">Business-case table unavailable.</p>}
      {rows && (
        <div className="scrollx"><table className="tiertbl bctbl">
          <thead><tr><th>Plan</th><th className="num">Flights reviewed</th><th className="num">False positives</th><th className="num">False negatives</th><th className="num">Cost of mistakes</th><th className="num">vs review list</th></tr></thead>
          <tbody>{rows.map(([name, r, sub]) => (
            <tr key={name} className={r.cost === best ? 'best' : ''}>
              <td>{name}<small>{sub}</small></td>
              <td className="num">{n(r.n)}<small>{((r.n / res.flights) * 100).toFixed(0)}% of flights</small></td>
              <td className="num">{n(r.fp)}</td><td className="num">{n(r.fn)}</td>
              <td className="num"><b>{money(r.cost)}</b></td>
              <td className="num">{r === res.list ? '—' : `${r.cost <= res.list.cost ? '−' : '+'}${money(Math.abs(r.cost - res.list.cost))}`}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      <p className="note">All {res ? n(res.flights) : '1.2 M'} flights in the 2026 holdout ({res ? n(res.late) : ''} late); aggregate counts only. The break-even rule’s cut-off comes from your costs, not from these results, so this is a fair test (rounded to 0.1 point). It assumes every flagged flight can be reviewed: a low cut-off can mean reviewing far more flights than a team can handle, which is why the board keeps the fixed top-20% list. On the board, Settings → <b>Business case</b> shows the same comparison for each flight.</p>
    </>
  );
}

const f3 = (x) => x.toFixed(3);
const sgn = (x, d = 3) => `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(d)}`;

/** Six-fold development comparison of the four configurations (aggregate results only). */
function ModelChoice({ ev }) {
  if (!ev) return <p className="note">Development results unavailable.</p>;
  const best = Math.max(...ev.models.map((x) => x.mean));
  const P = ev.paired;
  return (
    <>
      <p>Each configuration was trained and tested on the same flights in <b>six monthly folds</b> (July–December 2025): every fold trains only on earlier months (up to {ev.training_cap_per_fold.toLocaleString('en-US')} flights), leaves a {ev.embargo_days}-day gap, then predicts the next month. Higher PR-AUC is better; a no-skill model scores about the delay rate (≈0.24).</p>
      <div className="scrollx"><table className="tiertbl devtbl">
        <thead><tr><th>Configuration</th><th className="num">Mean PR-AUC</th><th className="num">Spread across folds (SD)</th><th className="bar-col" aria-hidden="true">0 – 0.5 scale</th></tr></thead>
        <tbody>{ev.models.map((x) => (
          <tr key={x.id} className={x.mean === best ? 'best' : ''}>
            <td>{x.name}</td><td className="num"><b>{f3(x.mean)}</b></td><td className="num">{f3(x.sd)}</td>
            <td className="bar-col"><span className="devbar"><i style={{ width: `${(x.mean / 0.5) * 100}%` }} /></span></td>
          </tr>
        ))}</tbody>
      </table></div>
      <ul>
        <li><b>CatBoost vs Logistic Regression:</b> {sgn(P.logistic.mean)} PR-AUC on average (fold SD {f3(P.logistic.sd)}), ahead in all six months.</li>
        <li><b>CatBoost vs XGBoost:</b> {sgn(P.xgboost.mean)} (fold SD {f3(P.xgboost.sd)}) — below the pre-declared +{ev.margin.toFixed(3)} margin and not ahead in every month, so the two perform about the same. CatBoost was kept for its native handling of categories such as airline, airport and route, and for consistency with the rest of the pipeline.</li>
      </ul>
      <p className="note">Fold SD describes how results varied month to month; it is not a confidence interval. The development mean ({f3(ev.models[0].mean)}) is not the 2026 holdout result ({'0.425'}), which is the independent test.</p>
    </>
  );
}

/** Weather contribution: same CatBoost pipeline with and without the 16 forecast features, on matched flights. */
function WeatherValue({ ev }) {
  if (!ev) return null;
  const w = ev.paired.weather, op = ev.weather_operational;
  const months = Object.entries(w.monthly);
  const mx = Math.max(...months.map(([, v]) => v));
  const nw = ev.models.find((x) => x.id === 'CatBoost_NoWeather'), cw = ev.models.find((x) => x.id === 'CatBoost');
  const label = (k) => new Date(k + '-15T12:00:00Z').toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
  return (
    <>
      <div className="wxgain">
        <div className="wx-big"><b>{sgn(w.mean)}</b><span>PR-AUC from adding {ev.features_with_weather - ev.features_without_weather} weather-forecast features ({f3(nw.mean)} → {f3(cw.mean)}), about {Math.round((w.mean / nw.mean) * 100)}% better</span></div>
        <div className="wx-big"><b>6 of 6</b><span>months where weather helped (fold SD {f3(w.sd)}); every month clears the +{ev.margin.toFixed(3)} margin</span></div>
        <div className="wx-big"><b>≈{Math.round(op.additional_identified_per_day)}</b><span>more late flights identified per day ({op.additional_identified_total.toLocaleString('en-US')} over {op.calendar_days} days) when reviewing the same top 20%</span></div>
      </div>
      <div className="wxbars" role="img" aria-label={`PR-AUC gain from weather by month: ${months.map(([k, v]) => `${label(k)} ${sgn(v)}`).join(', ')}`}>
        {months.map(([k, v]) => (
          <div className="wxb" key={k}>
            <span className="wxb-v">{sgn(v)}</span>
            <span className="wxb-bar"><i style={{ height: `${(v / mx) * 100}%` }} /></span>
            <span className="wxb-k">{label(k)}</span>
          </div>
        ))}
      </div>
      <p className="note">Same CatBoost pipeline and the same validation flights, with and without the {ev.features_with_weather - ev.features_without_weather} ECMWF forecast features for the origin and destination. The ≈{Math.round(op.additional_identified_per_day)}/day figure ranks each validation month’s flights globally (not the dashboard’s per-airline daily list) and counts delays <b>identified</b> in advance, not delays prevented.</p>
    </>
  );
}

/** 2026 holdout results by operational tier (aggregate, from calibration.json). */
function TierResults({ cal }) {
  const t = cal?.holdout_2026_summary?.tiers;
  if (!t) return <p className="note">Tier results unavailable.</p>;
  const pc = (v, d = 0) => `${(v * 100).toFixed(d)}%`;
  const label = { priority: 'Priority · top 5%', monitor: 'Monitor · next 15%', routine: 'Routine · other 80%' };
  const pm = t[0].share_of_all_delays + t[1].share_of_all_delays;
  return (
    <>
      <div className="scrollx"><table className="tiertbl">
        <thead><tr><th>Category</th><th className="num">Flights</th><th className="num">Avg. estimated risk</th><th className="num">Actually late</th><th className="num">vs. all flights</th><th className="num">Share of all late flights</th></tr></thead>
        <tbody>{t.map((r) => (
          <tr key={r.tier}><td><span className={`badge ${r.tier}`}>{label[r.tier]}</span></td><td className="num">{r.flights.toLocaleString('en-US')}</td><td className="num">{pc(r.mean_score, 1)}</td><td className="num"><b>{pc(r.observed_late, 1)}</b></td><td className="num">{r.lift.toFixed(2)}×</td><td className="num">{pc(r.share_of_all_delays, 1)}</td></tr>
        ))}</tbody>
      </table></div>
      <p>Priority flights were late about <b>half the time ({pc(t[0].observed_late)})</b> — {t[0].lift.toFixed(1)}× the network rate of {pc(cal.holdout_2026_summary.observed_rate, 1)}. Priority and Monitor together are 20% of flights but held <b>{pc(pm)} of all late arrivals</b>. Each category’s average estimate was within 2.3 points of its actual late rate.</p>
    </>
  );
}
