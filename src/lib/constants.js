// within: show flights departing within N hours of the simulated clock (null = rest of the operating day)
export const DEFAULT_FILTERS = { origin: 'ALL', dest: 'ALL', within: null, tier: 'all', q: '' };
export const DEFAULT_HOUR = 6;            // simulated clock default, 06:00 ET
export const CLOCK_HOURS = Array.from({ length: 21 }, (_, i) => i + 3); // 03:00–23:00 ET
// Every departure day's final 24-h-ahead prediction is issued by 02:59 ET that day (verified in the data),
// so from 03:00 ET the frozen airline/day ranking for today's departures is complete and causal.
