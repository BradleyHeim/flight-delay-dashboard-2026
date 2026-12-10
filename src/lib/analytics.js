import { LEAD_BUCKETS, pct, wxLabel } from './format.js';

/** Flights of the selected airline that have not departed at the simulated clock simT (UTC minutes). */
export function scopeRows(rows, airline, simT) {
  if (!rows) return [];
  return rows.filter((r) => (airline === 'ALL' || r.al === airline) && r.depUtcMin > simT);
}

function norm(s) { return s.toUpperCase().replace(/[^A-Z0-9]/g, ''); }

export function applyFilters(rows, f, simT) {
  const q = f.q.trim();
  const qn = norm(q);
  return rows.filter((r) => {
    if (f.origin !== 'ALL' && r.o !== f.origin) return false;
    if (f.dest !== 'ALL' && r.d !== f.dest) return false;
    if (f.within !== null && r.depUtcMin - simT > f.within * 60) return false;
    if (f.tier !== 'all' && r.tier !== f.tier) return false;
    if (qn) {
      const hay = [norm(r.code), String(r.fn), r.o + r.d, r.o, r.d, r.tail ? norm(r.tail) : ''];
      // "123" matches flight number exactly; otherwise substring match on code/route/airport/tail
      if (/^\d+$/.test(qn)) { if (String(r.fn) !== qn) return false; }
      else if (!hay.some((h) => h.includes(qn))) return false;
    }
    return true;
  });
}

export function summarize(rows) {
  let prio = 0, mon = 0, sum = 0, max = 0;
  for (const r of rows) { if (r.tier === 'priority') prio++; else if (r.tier === 'monitor') mon++; sum += r.p; if (r.p > max) max = r.p; }
  return { n: rows.length, prio, mon, monitored: prio + mon, mean: rows.length ? sum / rows.length : null, max: rows.length ? max : null };
}

export function byAirport(rows, key = 'o') {
  const m = new Map();
  for (const r of rows) {
    const k = r[key];
    let a = m.get(k);
    if (!a) m.set(k, (a = { code: k, n: 0, prio: 0, mon: 0, sum: 0 }));
    a.n++; a.sum += r.p;
    if (r.tier === 'priority') a.prio++; else if (r.tier === 'monitor') a.mon++;
  }
  return [...m.values()].map((a) => ({ ...a, atRisk: a.prio + a.mon, mean: a.sum / a.n }));
}

export function byLead(rows, simT) {
  return LEAD_BUCKETS.map((b) => {
    const rs = rows.filter((r) => { const h = (r.depUtcMin - simT) / 60; return h > b.range[0] - (b.range[0] === 0 ? 1 : 0) && h <= b.range[1]; });
    return { ...b, ...summarize(rs) };
  });
}

export function topOrigin(rows) {
  const a = byAirport(rows).filter((x) => x.atRisk > 0);
  a.sort((x, y) => y.atRisk - x.atRisk || y.prio - x.prio || y.mean - x.mean || x.code.localeCompare(y.code));
  return a[0] || null;
}

/** Rule-based, data-grounded observations. Never claims causation or preventability. */
/** Rule-based observations using only flights visible at the simulated clock (no other days, no outcomes). */
export function insights(rows, ctx) {
  const out = [];
  const s = summarize(rows);
  if (!rows.length) return [{ kind: 'info', text: 'No upcoming flights match the current filters.' }];
  const { simT } = ctx;

  // 1. Near-term workload
  const soon = rows.filter((r) => r.depUtcMin - simT <= 240 && r.tier !== 'routine');
  if (soon.length) {
    const sp = soon.filter((r) => r.tier === 'priority').length;
    out.push({ kind: 'obs', text: `${soon.length} review-list flight${soon.length === 1 ? '' : 's'} depart within the next 4 hours (${sp} Priority) — the most time-sensitive part of the list.` });
  }
  // 2. Airport with the most Priority flights
  const ap = byAirport(rows).sort((a, b) => b.prio - a.prio || b.atRisk - a.atRisk || a.code.localeCompare(b.code));
  if (ap[0] && ap[0].prio > 0 && s.prio > 1) {
    out.push({ kind: 'obs', text: `${ap[0].code} accounts for the greatest number of Priority departures in this view: ${ap[0].prio} of ${s.prio} (${pct(ap[0].prio / s.prio)}).` });
  } else if (ap[0] && ap[0].atRisk > 0) {
    const t = topOrigin(rows);
    if (t) out.push({ kind: 'obs', text: `${t.code} has the most review-list departures in this view (${t.atRisk}).` });
  }
  // 3. Time-to-departure bucket with the highest concentration of monitored flights (min 10 flights)
  const wins = byLead(rows, simT).filter((w) => w.n >= 10);
  if (wins.length > 1 && s.monitored > 0) {
    const w = [...wins].sort((a, b) => b.monitored / b.n - a.monitored / a.n)[0];
    const share = w.monitored / w.n, overall = s.monitored / s.n;
    if (share > overall * 1.15) out.push({ kind: 'obs', text: `Departures ${w.label === 'Within 1 h' ? 'within the next hour' : w.label === '12 h or later' ? '12 or more hours out' : w.label + ' out'} have the highest share of review-list flights: ${pct(share)} of ${w.n} vs ${pct(overall)} across this view.` });
  }
  // 4. Route concentration
  const routes = new Map();
  for (const r of rows) { const k = `${r.o}→${r.d}`; const a = routes.get(k) || { k, n: 0, sum: 0, at: 0 }; a.n++; a.sum += r.p; if (r.tier !== 'routine') a.at++; routes.set(k, a); }
  const rt = [...routes.values()].filter((x) => x.n >= 3).sort((a, b) => b.sum / b.n - a.sum / a.n)[0];
  if (rt) out.push({ kind: 'obs', text: `Highest average risk among routes with 3+ flights: ${rt.k} (${rt.n} flights, mean ${pct(rt.sum / rt.n)}, ${rt.at} on the review list).` });
  // 5. Forecast weather co-occurrence (association only)
  const pri = rows.filter((r) => r.tier === 'priority');
  if (pri.length >= 3) {
    const wet = pri.filter((r) => (r.wx.o.wc ?? 0) >= 51 || (r.wx.d.wc ?? 0) >= 51);
    if (wet.length) {
      const codes = new Map();
      for (const r of wet) for (const c of [r.wx.o.wc, r.wx.d.wc]) if (c >= 51) codes.set(wxLabel(c), (codes.get(wxLabel(c)) || 0) + 1);
      const top = [...codes.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map((x) => x[0].toLowerCase()).join(', ');
      out.push({ kind: 'obs', text: `${wet.length} of ${pri.length} Priority flights have precipitation or storms in the origin or destination forecast (most common: ${top}). This is co-occurrence, not a confirmed cause.` });
    }
  }
  // 6. Suggested checks
  const top3 = [...rows].sort((a, b) => b.p - a.p).slice(0, 3);
  if (top3.length) out.push({ kind: 'chk', text: `Review contingency readiness for the highest-ranked flights: ${top3.map((r) => `${r.code} ${r.o}→${r.d} (${pct(r.p)})`).join(', ')}.` });
  if (s.monitored) out.push({ kind: 'chk', text: `Confirm aircraft rotations and crew connections for the ${s.monitored} review-list flights in airline operational systems — those data are not part of this dashboard.` });
  return out;
}

/** Latest prediction cutoff among rows (UTC minutes). */
export function latestCutoff(rows) {
  let b = -Infinity;
  for (const r of rows) if (r.depUtcMin > b) b = r.depUtcMin;
  return rows.length ? b - 1440 : null;
}

export function cutoffSpan(rows) {
  if (!rows.length) return null;
  let a = Infinity, b = -Infinity;
  for (const r of rows) { if (r.depUtcMin < a) a = r.depUtcMin; if (r.depUtcMin > b) b = r.depUtcMin; }
  return [a - 1440, b - 1440];
}

export function toCsv(objs) {
  if (!objs.length) return '';
  const cols = Object.keys(objs[0]);
  const esc = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [cols.join(','), ...objs.map((o) => cols.map((c) => esc(o[c])).join(','))].join('\n');
}

