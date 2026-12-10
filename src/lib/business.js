// Viewer settings: which reference to read a flight's risk against, and an optional business case.
// Display-only: nothing here changes scores, categories, ranks, KPIs or exports.

export const DEFAULT_SETTINGS = {
  ref: 'list', // yes/no rule: 'list' = on the review list (top 20% of the airline's day) · 'half' = 50% · 'cost' = break-even
  fp: 100,     // cost of a false positive: flagged / reviewed, but arrived on time (example value)
  fn: 400,     // cost of a false negative: not flagged, but arrived 15+ min late (example value)
};

export const REF_OPTIONS = [
  { id: 'list', label: 'Review list', hint: 'top 20% of the airline’s day (Priority + Monitor)' },
  { id: 'half', label: '50% line', hint: '“likely late” when the estimate is 50% or higher' },
  { id: 'cost', label: 'Business case', hint: 'flag when risk is above your cost break-even' },
];

/** Normalise stored settings (older versions used ref 'avg'). */
export function normaliseSettings(v) {
  const out = { ...DEFAULT_SETTINGS, ...v };
  if (out.ref === 'avg') out.ref = 'list';
  if (!['list', 'half', 'cost'].includes(out.ref)) out.ref = 'list';
  return out;
}

export const validCosts = (s) => Number.isFinite(s.fp) && Number.isFinite(s.fn) && s.fp >= 0 && s.fn >= 0 && s.fp + s.fn > 0;

/** Break-even cut-off: flag when risk ≥ FP / (FP + FN). Correct decisions are treated as costing 0. */
export const breakEven = (s) => (validCosts(s) ? s.fp / (s.fp + s.fn) : null);

/** Expected cost of each choice for one flight with estimated risk p. */
export const expectedCosts = (p, s) => ({ review: (1 - p) * s.fp, skip: p * s.fn });

export function money(v) {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  const a = Math.abs(v);
  const s = a >= 1e6 ? `${(a / 1e6).toFixed(a >= 1e7 ? 1 : 2)}M` : a >= 10 || Number.isInteger(a) ? Math.round(a).toLocaleString('en-US') : a.toFixed(2);
  return `${v < 0 ? '−' : ''}$${s}`;
}

/** Airline × date average estimated risk over all of that airline's flights today (all scored by 02:59 ET). */
export function airlineDayAverage(rows, al) {
  let s = 0, n = 0;
  for (const r of rows) if (r.al === al) { s += r.p; n++; }
  return n ? s / n : null;
}

/** Expected cost (from the estimates alone) of a set of flights under the review list and under the cost rule. */
export function expectedPlanCosts(rows, s) {
  const t = breakEven(s);
  let list = 0, rule = 0, above = 0;
  for (const r of rows) {
    const flagged = r.tier !== 'routine';
    list += flagged ? (1 - r.p) * s.fp : r.p * s.fn;
    const take = r.p >= t;
    if (take) above++;
    rule += take ? (1 - r.p) * s.fp : r.p * s.fn;
  }
  return { t, list, rule, above };
}

/**
 * Actual cost over the 2026 holdout from the aggregate table (counts by 0.1-point score bin and list membership).
 * Returns costs for: the review list, the cost-based cut-off (rounded to 0.1 point), review none, review all.
 */
export function holdoutCosts(table, s) {
  if (!table || !validCosts(s)) return null;
  const k = Math.round(breakEven(s) * table.bins); // first bin at or above the cut-off
  const A = { n: 0, late: 0 }, groups = [table.routine, table.review_list];
  const res = { list: { fp: 0, fn: 0, n: 0 }, rule: { fp: 0, fn: 0, n: 0 }, half: { fp: 0, fn: 0, n: 0 } };
  const kh = table.bins / 2;
  for (let g = 0; g < 2; g++) {
    const G = groups[g];
    for (let b = 0; b < table.bins; b++) {
      const n = G.n[b], y = G.late[b];
      if (!n) continue;
      A.n += n; A.late += y;
      if (g === 1) { res.list.fp += n - y; res.list.n += n; } else res.list.fn += y;
      if (b >= k) { res.rule.fp += n - y; res.rule.n += n; } else res.rule.fn += y;
      if (b >= kh) { res.half.fp += n - y; res.half.n += n; } else res.half.fn += y;
    }
  }
  const cost = (x) => x.fp * s.fp + x.fn * s.fn;
  return {
    cutoff: k / table.bins,
    flights: A.n,
    late: A.late,
    list: { ...res.list, cost: cost(res.list) },
    rule: { ...res.rule, cost: cost(res.rule) },
    half: { ...res.half, cost: cost(res.half) },
    none: { fp: 0, fn: A.late, n: 0, cost: A.late * s.fn },
    all: { fp: A.n - A.late, fn: 0, n: A.n, cost: (A.n - A.late) * s.fp },
  };
}

/** The flight's yes/no call under the rule chosen in Settings. */
export function flightCall(f, s) {
  const mode = s.ref === 'cost' && !validCosts(s) ? 'list' : s.ref;
  if (mode === 'half') {
    const yes = f.p >= 0.5;
    return { mode, yes, label: yes ? 'Likely late' : 'Likely on time', rule: '50% line' };
  }
  if (mode === 'cost') {
    const t = breakEven(s), yes = f.p >= t;
    return { mode, yes, t, label: yes ? 'Review' : 'Skip', rule: `your break-even, ${(t * 100).toFixed(1)}%` };
  }
  const yes = f.tier !== 'routine';
  return { mode, yes, label: yes ? 'On review list' : 'Not on list', rule: 'review list, top 20%' };
}
