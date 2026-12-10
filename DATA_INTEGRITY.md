# Data integrity

The dashboard is a **read-only window** onto the locked 2026 predictions, as packaged in the read-only CSV exports.

## What is preserved, and how it is checked

| Field(s) | Treatment | Check |
|---|---|---|
| `delay_probability`, `airline_day_risk_percentile`, history rates | Stored as float32, which is the exact precision of the source values | Every value round-trips to the identical source string (build check + browser-decoder check on all 1,216,752 flights) |
| `operational_tier`, `priority_alert_top5`, `monitor_alert_top20`, `predicted_delay_15m` | Copied as bit flags; tier is derived only from the exported flags | Flags reproduce the exported tier for 100% of rows; the frozen policy (rank by probability then `flight_id`, ⌈5%⌉ / ⌈20%⌉ per airline × local date) reproduces the exported ranks and flags for 100% of rows. This is a **verification only**, nothing is overwritten |
| `airline_day_risk_rank`, `airline_day_eligible_flights` | Copied | As above |
| Times (`*_local_iso`, `*_utc`, `prediction_cutoff_utc`, `simulation_date_local`) | Stored as UTC minutes + time-zone code; cutoff = departure − 24 h (verified for all rows) | Re-rendered strings equal the source for every row |
| Weather forecasts | Scaled integers (source has 1-decimal precision); missing → sentinel → shown as "—"/"Forecast unavailable" | Round-trip equality for every row |
| Daily summaries (`daily_by_airline`, `daily_network`) | Copied into `meta.json` | Counts equal to aggregates of the flight rows |
| Record set | All `flight_detail` parts combined; exact duplicates removed; conflicting duplicates abort the build | 1,216,752 rows in, 1,216,752 unique `flight_id`s out, 0 duplicates |

`public/data/build_report.json` lists every check result and the SHA-256 of each data file.

## Aggregate evaluation results (About the model only)
The About-the-model panel shows published, whole-period evaluation results: the locked holdout metrics and, from `calibration.json`, reliability bins (mean estimated risk, observed share late, flight count per bin). These are aggregates of the same kind as PR-AUC. They are never shown on the operational board, never tied to an individual flight, and never used to change scores, tiers or the policy. Any 2026 reliability curve is reporting only.

## Development evidence (About the model only)
- `model_evidence.json`: six-fold July–December 2025 development results (mean PR-AUC and fold SD per configuration, paired differences, monthly weather gains, the top-20% weather comparison). Aggregates only.
- Kept separate from the 2026 holdout figures and never used to change scores, tiers or the policy. The ≈48 additional delays/day figure uses a global monthly top-20% ranking, not the dashboard's per-airline/day list, and counts delays identified, not prevented.

## Business-case table (About the model only)
- `holdout_cost_table.json`: flight and late counts in 1,000 score bins, split by review-list membership. Aggregate counts only, of the same kind as the tier table; no flight IDs.
- Used only to total a viewer's own false-positive / false-negative costs over the whole holdout. The break-even cut-off comes from the viewer's costs, never from the outcomes.
- Settings (risk reference, costs) are display-only: they never change categories, ranks, KPIs, the board, the map, the table or exports. The board's business-case insight uses only the risk estimates, never outcomes.

## Actual outcomes — hidden, per-flight, after the fact
- Stored separately in `data/outcomes/YYYY-MM-DD.txt` (flight_id + signed arrival-delay minutes only), joined one-to-one on `flight_id` (build stops on any gap or duplicate).
- Loaded **only** when a viewer clicks "Show actual outcome" on a flight; hidden by default each time a flight view opens.
- Never used on the operational board, KPIs, map, insights, tiers, ranks or CSV export, and never fed back into the model. Scores, tiers, ranks and flags are unchanged.
- Labelled as after-the-fact information that was not known at the simulated time.
- Show/hide is a presentation choice, not access control: the files are publicly downloadable from the deployed site. In a real live product, outcomes would be kept server-side and released only after arrival.

## What the dashboard never does
- Retrain, rescore, recalibrate or re-threshold the model, or choose any policy using 2026 outcomes.
- Use a probability threshold (0.50 or 0.20) as the alert policy. The yes/no call (review list, 50% line or a viewer's break-even, chosen in Settings) and the airline-day average are context in the flight view; none decides a category.
- Add Priority and `monitor_alert_top20` together. "On the review list" = flights with `monitor_alert_top20 = 1`, which already includes Priority.
- Change the published model metrics. They are constants in `meta.json` and don't respond to filters.

## Forbidden from operational displays
- **Actual 2026 outcomes on the board**: arrival delays and late/on-time results appear only in the hidden, per-flight outcome check described above; delay causes are not included at all.
- **Professor evidence-pack rows** (`p2p_scored_rows*`, `p2p_results.json`): these are 2025 development evidence and are not used.
- **Fabricated operations data**: gates, crew assignments or duty status, passenger counts, connections, downstream legs, aircraft type, costs or savings.
- **Causal claims**: weather and history are shown as context, and insights say "co-occurrence, not a confirmed cause".
- **Overstated certainty**: values are labelled "Estimated delay risk"; the app states that no calibration adjustment was applied, shows the evidence for how closely estimates match observed rates, and never presents them as confidence intervals or guarantees.
- **Live-forecast framing**: the app is labelled "Historical 24-Hour-Ahead Flight Delay Risk Replay" and runs on an explicit simulated clock.
- **Look-ahead at the simulated time**: the board shows only flights of the simulated departure day that have not yet departed. Every such flight's score — and the full airline/day ranking behind its category — was issued by 02:59 ET that day (verified for all 181 days), so the earliest clock is 03:00 ET. No cross-day statistics (e.g. comparing today with later days) are shown.

## Display-only derivations (not model outputs)
- Great-circle distance and the route arc (from airport coordinates) are labelled illustrative.
- Unit conversions from the assumed Open-Meteo defaults (°C, m, mm, km/h).
- WMO weather-code labels.
- "Notable weather" flags in follow-ups (code ≥ 45, gusts ≥ 50 km/h, visibility < 5 km) are display rules, not model logic.
- Rule-based insights and follow-up suggestions describe the ranking and the available evidence; they don't predict outcomes.
