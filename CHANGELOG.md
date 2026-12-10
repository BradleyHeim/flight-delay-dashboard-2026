# Changelog

All notable changes to the Flight Delay Risk Monitor. Versions follow semantic versioning.

## [1.2.0] — 2026-12-04 — Six-fold development evidence and the value of weather

Methodology and explanatory content only. Flight records, frozen 2026 scores, outcomes, rankings, Priority/Monitor/Routine tiers and all interactive features are unchanged; nothing was retrained or rescored.

### Changed
- Development results now come from the **six-fold** July–December 2025 study (monthly chronological folds, up to 650,000 training flights per fold, 3-day embargo, same validation flights for every configuration). The old 3-fold "Development CV AP 0.445698" is removed; the model card now carries mean PR-AUC 0.443614 (fold SD 0.061411).
- The development figure no longer sits in the "2026 holdout" metric grid, so the two studies can't be confused. The holdout figures (PR-AUC 0.424875, ROC-AUC 0.70193, baseline 0.237587, 1,216,752 flights) are unchanged.
- Risk scores are described as **uncalibrated model scores** for ranking, not validated individual probabilities, in About the model, the (i) definition, the "Average delay risk" KPI, the flight-view notes and the tour. The column name "Estimated delay risk" is kept.

### Added
- **About the model → How the model was chosen:** mean PR-AUC and fold SD for CatBoost with weather 0.444 (0.061), XGBoost 0.440 (0.060), Logistic Regression 0.418 (0.063), CatBoost without weather 0.399 (0.053). CatBoost − Logistic +0.026 (fold SD 0.011, ahead in all six months); CatBoost − XGBoost +0.004 (fold SD 0.004), below the +0.010 margin, so described as about the same, with CatBoost kept for categorical handling and pipeline consistency. Notes that fold SD is not a confidence interval and that 0.444 is not the 2026 holdout result.
- **About the model → What weather forecasts add:** +0.045 PR-AUC (fold SD 0.017) from the 16 forecast features on the same CatBoost pipeline and flights (0.399 → 0.444), positive in all six months (monthly bar chart: Jul +0.049, Aug +0.025, Sep +0.026, Oct +0.060, Nov +0.044, Dec +0.065); about 48 more late flights identified per day (8,879 over 184 days) at a top-20% monthly global ranking — labelled as identified, not prevented, and not the dashboard's per-airline/day list.
- One-line "why it matters" note under Forecast weather in the flight view, and a matching line in the tour's weather step.

### Data
- New `public/data/model_evidence.json`: the aggregate six-fold results above (no flight-level data).

## [1.1.0] — 2026-12-04 — Easier first read

### Changed
- **One name for one idea:** Priority + Monitor is now always "the review list". Replaced "monitored", "monitoring list", "flagged" and "at-risk" in the KPIs, map legend, time-to-departure chart, insights, Outcome check, follow-ups, tour and About the model. The review-list call chip reads "On review list" / "Not on list".
- **Plain KPI labels:** Flights left today (with how many already departed) · Review first (Priority) · On the review list (Priority + Monitor) · Average delay risk · Busiest airport for risk.
- Flight table renamed **Upcoming flights**; its header notes that times are local to each departure airport.
- Flight view's back button names the airline ("← Back to American Airlines flights").

### Added
- **Headline sentence** above the filters, e.g. "It's 06:00 ET on Sun, Mar 15, 2026. American Airlines has 1,225 flights left today; 257 are on the review list (65 Priority), and the largest group departs DFW (86)." It follows the airline, clock and filters.
- **(i) definitions** for Simulated ops time, Departs within, Review first (Priority), On the review list, Average delay risk, Busiest airport for risk, and the table's Departs (local), Estimated delay risk, Category and Airline/day rank columns. They show on hover, keyboard focus or tap and are positioned so they are never cut off.
- **Category key** above the flight table: Priority = review first, riskiest 5% · Monitor = next 15% · Routine = the rest · Priority + Monitor = the review list.

## [1.0.1] — 2026-12-04 — US spelling

### Changed
- "Colour" → "Color" in the map legend (and in code comments and these docs).

## [1.0.0] — 2026-12-04 — Guided tour

### Added
- **Guided tour** (11 steps, about a minute). Each step dims the page, spotlights one area and explains it in a small card with Back / Next / Skip, a step counter and progress dots; arrow keys, Enter and Esc work.
  1. Welcome · 2. Operator view · 3. Simulated ops clock · 4. KPIs · 5. Airport risk map · 6. Upcoming at-risk flights (header + top rows) · 7. Flight header (the tour opens the default airline's #1 flight, AA 1290) · 8. Forecast weather · 9. Historical performance · 10. Record details and the Outcome check · 11. Settings and About the model.
- The tour runs on the default view (AA, Sun Mar 15, 06:00 ET) and, when it ends, restores the viewer's own airline, date, clock, filters, table state and view.
- **"?" button** in the header starts the tour any time.
- **One-time prompt** for first-time visitors ("New here? Take a 1-minute tour"), bottom-right; remembered per browser once started or dismissed.
- Phones: the card sits at the bottom of the screen; the spotlight follows the target while scrolling or resizing.

## [0.9.4] — 2026-12-04 — Tidier flight-table cues

### Changed
- **View button moved to the end of each row** and pinned to the table's right edge, so it stays visible even when the table scrolls sideways on smaller screens. The checkbox column is first again.
- Replaced the "Click any flight to open its full view" header pill with a small **(i)** next to the table title; hovering, focusing or tapping it shows the hint.
- Kept: blue underlined flight numbers, the hover highlight (light-blue row, blue left edge, View button fills blue) and keyboard access.

## [0.9.3] — 2026-12-04 — Make the flight view easier to find

User testing showed people didn't realise a flight row opens a full flight view.

### Changed
- **View button at the start of every row** (icon + "View"; icon only on phones), so it's visible without scrolling sideways. Replaces the faint › at the end of the row.
- **Flight number is a blue, underlined link** (AA 1290), which also opens the flight view.
- **Hint in the table header:** "Click any flight to open its full view".
- **Stronger hover:** the row turns light blue with a blue left edge, the View button fills blue and the link underline thickens. Every row has a tooltip ("Open AA 1290's full flight view").
- Keyboard: Tab reaches each row's View button; Enter opens the flight. Clicking a checkbox still only selects the row for export.

## [0.9.2] — 2026-12-01 — Yes/no call follows Settings

### Changed
- Settings now chooses the **yes/no rule** used for each flight's call: **Review list** (default; flagged = Priority or Monitor), **50% line** ("Likely late" / "Likely on time"), or **Business case** ("Review" / "Skip" at your break-even). The chip in the flight header is labelled with the rule in use ("Call · your break-even, 20.0%"); Record details and the Outcome check (✓ right / ✗ wrong) follow it.
- The comparison with the airline's average today is now always shown in Record details (no longer a separate option). Stored settings from v0.9.0–0.9.1 are migrated.
- Labels say what each rule means: only the 50% rule says "likely late"; "Review" means worth acting on at your costs, not that the flight will be late.
- About the model's business-case table adds the **50% line** as a plan (with the defaults: 69,435 flights reviewed, $103.0M, +$12.3M vs the review list).

## [0.9.1] — 2026-12-01 — Model's yes/no call; clearer cost wording

### Added
- **Model's call** chip, "Likely late" (estimate ≥ 50%) or "Likely on time", in the flight header and in Record details. In business-case mode a second chip shows **Your rule: review / skip**. Both are context only; categories are unchanged.
- Outcome check gains a **Model's call (50% line)** cell marked ✓ right / ✗ wrong.
- About the model states how the call performed on the 2026 holdout (from the aggregate table): 5.7% of flights called "Likely late", 56.3% of those were late, 13.5% of late flights caught, right for 77.0% of flights vs 76.2% for always saying "on time".

### Changed
- Business-case sentence in the Outcome check reads naturally ("the review list missed the delay (a false negative) → $400. Your break-even rule (20.0%) would have caught the delay → $0"); whole-dollar amounts show as "$0" rather than "$0.00".

## [0.9.0] — 2026-12-01 — Settings: risk reference and business case

### Features added
- **Settings** (sliders icon, top right; saved in the browser) — choose what each flight's risk is read against:
  - **Airline's average today** (new default), e.g. "2.6× AA's average today (17.6%)". Uses only that airline's own estimates for the day, all issued by 02:59 ET, so nothing after the simulated time.
  - **50% mark** — "more likely late than on time" or not (the v0.8.0 reading).
  - **Business case** — enter the cost of a false positive (reviewed, arrived on time) and a false negative (not reviewed, arrived 15+ min late). The app shows the break-even cut-off FP ÷ (FP + FN), with correct calls counted as $0. Defaults ($100 / $400 → 20.0%) are labelled as placeholders.
- **Record details** follows the setting: the risk line, a second line with expected cost if reviewed (1 − p) × FP vs if not p × FN in business-case mode, and the explainer (agree / on the list but not worth it at your costs / outside the list but worth reviewing).
- **Outcome check** follows the setting; in business-case mode it shows what the review list's call and your break-even rule's call would each have cost on that flight.
- **Board insight** (business-case mode only): how many upcoming flights in view clear your break-even vs how many are on the review list, and the estimated cost of each plan, calculated from the risk estimates alone.
- **About the model → Business case**: cost inputs plus a table over all 1,216,752 holdout flights: the review list, your break-even rule, review nothing, review everything — flights reviewed, false positives, false negatives, cost of mistakes, and the difference from the review list. With the defaults: review list $90.8M, break-even rule $72.5M (but it reviews 48% of flights vs 20%).

### Data
- New `public/data/holdout_cost_table.json` (13 KB) from new `scripts/build_cost_table.py` (`npm run costtable`): flight and late counts in 1,000 score bins (0.1-point width), split by review-list membership. Aggregate counts only; no flight IDs. Self-checks: totals equal 1,216,752 flights / 289,084 late; review list 244,227 flights, 40.37% late (matches the tier table).
- The break-even rule's cut-off is rounded to 0.1 point for the holdout totals.

### Integrity
- Settings are display-only. Categories, ranks, KPIs, the map, the table and CSV exports never change. The cost cut-off comes from the viewer's costs, not from 2026 outcomes.

## [0.8.0] — 2026-12-01 — Clearer Record details; no internal version labels

### Changed
- **Record details** rewritten to explain risk vs category. Shows the estimated delay risk with a one-line read against the 50% mark ("More likely late than on time" / "Less likely late than on time"), the category with its rank in the airline's day and band (top 5% / next 15% / outside the top 20%), and a short explainer when they diverge: a Priority or Monitor flight under 50% is still among the riskiest of that airline's day; a Routine flight at 50%+ fell outside the review list on a high-risk day. Technical rows (percentile, 0/1 flags, 0.50 class label) were removed; Flight ID, departure date and prediction-issued date remain.
- Outcome check's 50% line now reads "At the 50% cut-off the estimate said more likely late than on time / more likely on time → consistent / not consistent with the outcome", with a reminder that one flight can't confirm or refute a risk estimate.
- About the model and the board's bottom note now describe the hidden Outcome check (actual arrival results are shown only there, after the fact, and never feed the model, board, categories or exports).
- Removed internal notebook/version labels from everything the dashboard shows or ships (model name, data source line, reliability chart note, calibration.json source fields) and from these docs.

### Removed
- The "Airline/day rank" sort in Upcoming at-risk flights (on a filtered board it only re-orders by the airline-wide rank). The rank column stays; sorts are Highest risk and Departing soonest.

### Fixed
- Category badge in Record details no longer stretches to the cell width.

### Verified
- 1,216,752 flights: 30,552 of 61,897 Priority flights score under 50% (late 48.4% of the time on the 2026 holdout); 8,592 Routine flights score 50%+.

## [0.7.0] — 2026-12-01 — Hidden after-the-fact outcome check

### Features added
- **Outcome check** in the flight view's Record details, **hidden by default** behind "Show actual outcome". When revealed it shows:
  - actual arrival vs schedule with sign (e.g. "+128 min late (2 h 08 min)", "18 min early", "On time (0 min)");
  - whether the flight arrived 15+ min late;
  - how the monitoring list fared: Priority/Monitor and late = caught; Priority/Monitor and not late = false alarm (with the 2026 rate at which that tier was late); Routine and late = missed; Routine and not late = consistent;
  - whether the original 0.50 label matched (marked as not the alert policy).
- Hidden again each time the flight view is opened; the main operational view is unchanged.

### Data-loading changes
- New `scripts/build_outcomes.py` (`npm run outcomes`): turns `actual_outcomes_YYYY-MM.csv` into 181 small per-day files (`public/data/outcomes/`, ~23 KB each, 4.6 MB total) holding only flight_id and signed arrival-delay minutes. The build checks one-to-one coverage with the day files (1,216,752 / 1,216,752), that `actual_delayed_15` = minutes ≥ 15 and status = sign(minutes) for every row, and a lossless round trip.
- Outcome files are **fetched only when a viewer reveals the check** on a flight (verified: zero outcome requests on board load or on opening a flight). The board, KPIs, map, insights and CSV export never load or include outcomes.
- Verified against the reliability audit: joined outcomes reproduce Priority 48.4% / Monitor 37.6% / Routine 19.6% late.

## [0.6.1] — 2026-12-01 — Exact reliability-audit values

### Changes
- 2026 reliability curve now uses the **exact** reliability-audit score-band table (10 bands, with flight counts) instead of values read from the figure.
- About the model adds **How the 2026 holdout turned out**: a tier table (Priority 48.4% late, 2.04× network; Monitor 37.6%, 1.58×; Routine 19.6%, 0.82×; Priority + Monitor = 20% of flights holding 34.1% of late arrivals; every tier's average estimate within 2.3 points of its actual rate).
- Calibration text uses exact figures: within 1.7 points up to a 45% score; 64% → 60%, 74% → 67%, 84% → 74% above that; only 260 flights scored 90%+ (51 at 95%+), and the 95–98% band was late 83% of the time (46 flights, 95% CI 69–91%); monthly mean gap −0.8 to +3.4 points (March highest).
- Flight-view notes updated to match; tier table scrolls sideways on phones.

### Data
- `calibration.json` gains a `holdout_2026_summary` block (tier and distribution aggregates from the reliability-audit tables). Aggregates only; no per-flight outcomes. These appear only in About the model, never on the simulated board, because a coordinator at the simulated time could not have known them.

## [0.6.0] — 2026-12-01 — 2026 holdout reliability

### Changes
- About the model's reliability chart now shows the **January–June 2026 holdout** curve (from the reliability audit) alongside the December 2025 development check, with the holdout emphasised.
- Rewrote the "How closely the estimates match reality" text: within ~2 points up to ~45%; above ~50% fewer flights were late than estimated (≈74% est. → ≈67% late; ≈84% → ≈74%); the sparse 90%+ band ≈93% → ≈91%; December 2025 leaned the opposite way; high values should be read as top-ranked risk rather than exact chances.
- Flight-view Notes and README limitations updated to the 2026 findings.

### Data
- The 2026 curve is **approximate**, read from the reliability-audit figure (the uploaded notebook has no saved outputs). Replace with score-band reliability table values (aggregate only) via `scripts/export_calibration.py` or by editing `calibration.json`.

## [0.5.0] — 2026-12-01 — "Estimated delay risk" wording and calibration chart

### Changes
- Renamed "Chance of 15+ min arrival delay" / "predicted delay probability" to **Estimated delay risk** everywhere it is shown (table header, sort button, KPI, flight header, map legend and tooltip, same-route list). Values and the % display are unchanged; the CSV export keeps the original `delay_probability` column.
- Replaced "uncalibrated risk score" wording with what it means: no calibration adjustment was applied, and in a December 2025 development check observed late rates closely tracked the estimates (slightly higher between ~40% and 80%).
- **About the model** gains a "How closely the estimates match reality" section with a reliability chart driven by `public/data/calibration.json`.
- New `scripts/export_calibration.py`: writes exact reliability bins (same binning as the development calibration plot) for the December 2025 check and, for reporting only, the 2026 holdout. The chart picks up new series without code changes.

### Data
- `calibration.json` currently holds the December 2025 curve **read approximately from the development calibration plot** (the notebook saved the image, not the bin values); it is labelled as approximate in the app until replaced by exported values.
- Note for the write-up: the development notebook markdown says the calibration method was chosen by December Brier score, but the code sorts by AP first (uncalibrated and sigmoid tied on AP; by Brier alone, isotonic would have been chosen). The shipped model is uncalibrated.

## [0.4.0] — 2026-11-30 — Light theme and flight-view layout

### UI/UX changes
- **Light theme** throughout: off-white ground, white panels, slate text; blue for interaction, a single slate→orange-red ramp for risk; tier badges re-tuned for light backgrounds. Map, tooltips, popovers and modal restyled to match.
- Removed the paper-plane icon from the header.
- Dropdowns use a custom chevron inset 12 px from the right edge (with matching padding) instead of the browser default.
- **Flight detail** rebuilt on an aligned two-column grid: Route ↔ Suggested follow-up, Forecast weather ↔ same-route flights; panels in a row share top and bottom edges.
- Flight header is one compact panel: title, six short facts, and a probability block (value, tier, rank). Removed the "uncalibrated model risk score…" line from the header (still explained in the bottom notes and About the model).
- Route map zooms to the route and places airport labels on the outer side of the path.
- The "not available in this dashboard" box moved from Suggested follow-up to a **Notes** section at the bottom of the flight view, together with the forecast-source and probability caveats.

### Decisions
- No airline logos or brand color themes: logos are trademarks and, on a public page labelled "Operator view", would suggest an official airline tool. The operator badge stays a neutral code monogram.

## [0.3.0] — 2026-11-30 — Operator-console header

### UI/UX changes
- **Operator view badge** (top right): a neutral monogram + airline name showing which operator you are acting as; opens a switcher listing every carrier (with flight counts) plus the all-airlines network view. No airline logos or brand colors are used.
- **Simulated ops time control**: one button showing date and ET clock, opening a calendar (only dates with data are selectable) and a clock grid (03:00–23:00 ET); ‹ › step the clock by an hour, rolling across days.
- **Condensed filter line**: origin, destination, departs-within, risk tier, search and reset on a single row (wraps on narrower screens).
- The simulation/acknowledgement text moved from the top banner to an **"About this view"** note at the bottom; a small "Low data coverage" chip links to it on affected dates.
- Muted styling: removed the orange "Simulation" pill, orange clock text, orange time-bucket labels and the bright Done button; weather units and About the model are now compact icon buttons.
- Changing operator or clock from a flight's detail page returns to the board.

### Bugs fixed
- Operational-insight rows collapsed to one word per line: the insight class `chk` collided with the table checkbox class (16 px wide). Renamed both (`ins-chk`, `rowchk`).

## [0.2.0] — 2026-11-30 — Simulated operations clock

### Features added
- **Simulated operations clock**: choose a date and an Eastern-time hour (03:00–23:00); the board shows only flights departing later that day. −1h/+1h and ‹ › step the clock; the clock is part of the bookmarkable URL.
- Clock banner: simulated time, upcoming vs departed counts, and the time the last of today's predictions was issued (always ≤ 02:59 ET, verified across all 181 days).
- "Departs within" filter (next 1/2/4/8/12 h or rest of today) replaces the hour-of-day departure window.
- "Departs in" countdown in the flight table and detail header; prediction issue time shown in ET.
- "Monitored flights by time to departure" chart (within 1 h … 12 h+) replaces the hour-of-day chart.
- Near-term workload insight ("N monitored flights depart within the next 4 hours").
- Same-route list on the detail page greys out flights that already departed at the simulated time.

### Removed
- Six-month **daily mean risk** strip and the insight ranking the day against other days — both used information from other days that a coordinator would not have at the simulated time.
- Team, course and university identifiers from the app footer, page metadata and README.

### Design decision
- A rolling "next 24 hours" board was considered and rejected: the frozen Priority/Monitor categories are ranked within each airline's departure day, and tomorrow's ranking is only complete once its last flight is scored (~03:00 ET tomorrow). Showing tomorrow's categories earlier would use scores not yet issued. The board therefore covers the rest of the current operating day.

### Data
- No change to data files or scores. Re-verified: default view (AA, Mar 15, 06:00 ET) 1,225 upcoming / 57 departed / 65 Priority / 257 monitored, and other spot checks, match independent pandas calculations.

## [0.1.0] — 2026-11-30 — First working prototype

### Features added
- **Overview view** (Airline Operations Overview):
  - Default opening: one airline (**AA**) on **2026-03-15** (deterministic demonstration default).
  - Filters: airline (13 carriers, or the full network), departure date (picker, previous/next, clickable six-month daily-risk strip), origin, destination, departure window (6 presets or custom hours), risk tier, search (flight number, airport, route, tail) and reset.
  - KPIs: flights in view, Priority count, total monitored including Priority (shown as "P + M", never double-counted), average probability with maximum, and the highest-concentration origin.
  - At-risk flights table: probability bars, tier badges, airline/day rank, origin/destination forecast chips, 3 sort orders, 50 rows per page, row selection, CSV export (original source columns), Copy CSV.
  - Interactive U.S. airport risk map: bubble = monitored departures, color = mean probability, hover details, click to filter.
  - Monitored flights by departure window (stacked Priority/Monitor).
  - Rule-based operational insights (day ranking within the six-month record, Priority concentration by airport, departure window concentration, highest-risk route, forecast co-occurrence, suggested checks).
  - Per-view timing notice showing the actual span of individual 24-hour cutoffs.
  - Coverage note on dates with unusually few eligible flights (e.g. 2026-06-24 has only 18 in the export).
- **Flight detail view**: schedule, block time, great-circle distance, tail number, cutoff, probability, tier, rank; illustrative great-circle route map; origin/destination forecast cards; three cutoff-aware history cards with counts and a small-sample warning; rule-based follow-up list; the airline's other flights on the same route that day; record details (flags, percentile, original 0.50 label clearly marked as not the policy).
- **About the model** modal with the locked metrics and plain-language explanations (target, uncalibrated probability, rank-based tiers vs thresholds, timing, population, limitations).
- **Units toggle** (US: °F, mi, kt, in / Metric: °C, km, km/h, mm), remembered per browser.
- Bookmarkable hash routes; filters, sort, page and selection are kept when returning from a flight.
- Responsive layout: 1920×1080 primary design; stacks at ≤1200 px; phone layout at ≤760 px.

### Data-loading changes
- New `scripts/build_data.py`: converts the 20 `flight_detail_part*.csv` shards (1,216,752 rows, 45 columns) into 181 gzip'd columnar day files stored as base64 text (68 MB total, ~375 KB per day) plus `meta.json`.
- Ingestion: concatenates all parts, removes exact duplicates (0 found) and stops on conflicting duplicate IDs (none).
- Verification in the build: tier ↔ flags, Priority ⊂ top-20, ranks reproduce the frozen policy, cutoff = departure − 24 h, daily summaries match the flight rows, and a **lossless round-trip of all 45 columns for every row**.
- `scripts/verify_all_scores.mjs` + `compare_scores.py`: the browser decoder reproduces every probability string, tier, rank and flag (1,216,752 / 1,216,752 exact).
- The browser loads `meta.json` + one day file per selected date (LRU cache of 12, neighbour prefetch).

### UI/UX
- Dark navy ops-centre theme with orange risk accent; distinct Priority (red-orange), Monitor (amber) and Routine (slate) badges. Space Grotesk + Inter with tabular figures.
- Mockup elements without supporting data were replaced (see Deviations).

### Deviations from the original mockups / requirements
- Removed from the mockups because the data doesn't exist or would be fictional: "next 4 h" live window, "Late" 50% badge as the alert, aircraft type, passengers booked, tight connections, gate, downstream flight and crew duty, "Send to dispatch", and daily past-performance bars (only aggregate rates exist).
- The map shows origin-airport bubbles, not a continuous heat-map surface, because counts are per airport.
- No user persona (the mockup's placeholder operator name was dropped).
- The Claude artifact is the hand-built React page rather than a typed Claude dashboard, so the same build deploys unchanged to GitHub Pages.

### Bugs fixed during development
- Matched the source string format for float values (`1.0` vs `1`) and NumPy's half-to-even ties in the JS float32 formatter, so exports reproduce the source strings exactly.
- Detail-view tier badge inherited the large-number style; renamed its modifier class.
- Phone-width overflow from the tier selector and daily-risk strip.
- Day files switched from `.bin` to base64 `.txt`, because the artifact host refuses `.bin`. Re-verified lossless afterwards.

### Known limitations
- Uncalibrated probabilities; tiers are relative to each airline/day.
- Completed, non-diverted flights only.
- Weather units assumed to be Open-Meteo defaults.
- Low-coverage dates in the source export (2026-06-24: 18 flights; 2026-01-24/25 reduced) — flagged in the UI; the cause should be confirmed against the data pipeline.
- Forecast valid hour not specified in the export.
- Inside the Claude artifact, CSV export uses the platform `downloads` capability (viewer confirms each save); Copy CSV works everywhere.
- No risk-capacity explorer yet.
- Not yet deployed to a public URL. Claude-hosted preview: https://claude.ai/artifact/GbeCgWXihHUEuJXc2oXRSL (requires a Claude sign-in; not the public deployment).

### Next recommended improvements
1. Deploy to GitHub Pages and run the incognito checklist; record the URL in the README.
2. Optional risk-capacity explorer (e.g. top 10% / 30%), recomputed from the existing ranks without changing scores or published metrics.
3. Destination-airport map mode and an arrivals-based view.
4. Keyboard row navigation and previous/next flight on the detail page.
5. Mark the forecast valid time once the weather data contract confirms it.
6. Update the poster to the final CatBoost results and link it from the About panel.
