# Flight Delay Risk Monitor

**Historical 24-Hour-Ahead Flight Delay Risk Replay**

An interactive decision-support dashboard for an airline operations-centre flight coordinator. It **simulates an
operations clock** over the locked January–June 2026 predictions: pick a date and an Eastern-time hour, and the board
shows only that day's flights that have not yet departed — exactly what a coordinator could have seen at that moment.
Within a minute a coordinator can answer:

1. How many of the selected airline's upcoming flights need **Priority** review or enhanced **Monitoring**?
2. Which **airports and departure windows** concentrate the risk?
3. Which **specific flights** should be reviewed first, and what evidence (forecast weather, cutoff-aware history) is available for each?

It is a decision-support tool, not a dispatch system. It does not know crew, gate, passenger or aircraft-connection data, and it never says it does.

**Live dashboard:** _not yet deployed — add the GitHub Pages URL here after deployment (see below)._
**Claude-hosted preview:** https://claude.ai/artifact/GbeCgWXihHUEuJXc2oXRSL (shared from claude.ai; check in a signed-out window whether viewers need a Claude login). The permanent, account-free URL comes from GitHub Pages below.

---

## Model and data

| Item | Value |
|---|---|
| Model | CatBoost classifier, 48 predictors (locked after December 2025 development, scored once on the 2026 holdout) |
| Target | Arrival delay ≥ 15 minutes (completed, non-diverted flights) |
| Prediction time | Each flight scored exactly 24 h before its own scheduled departure |
| Data | BTS domestic flight records; ECMWF IFS HRES forecasts via Open-Meteo Single Runs API; cutoff-aware historical delay features |
| Network | Fixed top-30 U.S. airports (both origin and destination) |
| Holdout | Jan–Jun 2026 · 1,216,752 flights · 23.76% delayed |
| Holdout PR-AUC / ROC-AUC | 0.424875 / 0.70193 |
| Top-20% precision / lift | 44.8% / 1.886× |
| Development validation (Jul–Dec 2025, six monthly folds) | mean PR-AUC 0.444 (fold SD 0.061) |
| Model comparison (same six folds) | CatBoost 0.444 · XGBoost 0.440 · Logistic 0.418 · CatBoost without weather 0.399 |
| Value of weather (same CatBoost pipeline) | +0.045 PR-AUC (fold SD 0.017), positive in all six months; ≈48 more late flights identified per day at a top-20% monthly ranking (identified, not prevented) |

Development figures are a separate study used to choose the model and are never shown as 2026 results. Risk scores are uncalibrated model scores used for ranking, not validated individual probabilities.

The dashboard reads the **read-only CSV exports** of the locked 2026 product data. It never retrains, rescores, recalibrates or re-thresholds anything. See [`DATA_INTEGRITY.md`](DATA_INTEGRITY.md).

### Operational alert policy (frozen)
Within each **airline × local departure date**, flights are ranked by `delay_probability` (descending; `flight_id` breaks ties):
- **Priority**: top ⌈5%⌉
- **Monitor**: the next flights up to the top ⌈20%⌉ (`monitor_alert_top20` *includes* Priority, so the dashboard never adds the two together)
- **Routine**: everything else

The probability and the category are always shown as separate fields. No fixed probability threshold (0.50 or 0.20) is used for alerts.

---

## What's in the app

**Header: who you are and when it is**
- **Operator view** badge (top right): pick the airline you're acting as, or the all-airlines network view.
- **Simulated ops time**: a date + clock control with a calendar (only dates with data) and an hourly clock (03:00–23:00 ET); ‹ › step one hour.
- Compact buttons for weather units (°F/°C), **Settings**, the **guided tour (?)** and *About the model*.
- **Guided tour**: 11 spotlighted steps through the board and one flight (about a minute). First-time visitors get a one-time "Take a 1-minute tour" prompt; the tour restores the viewer's own view when it ends.
- **Settings** (saved per browser, display-only): choose the **yes/no rule** for each flight's call — the review list (default), the 50% line ("likely late"), or your **business case**, where the cost of a false positive and a false negative sets a break-even cut-off of FP ÷ (FP + FN).

**Simulated operations clock**
- The board shows that airline's flights whose **local departure date is the simulated date** and whose scheduled departure is **after the clock**. Departed flights drop off as the clock advances.
- Why this is realistic: each flight was scored 24 h before its own departure, and the frozen Priority/Monitor ranking is computed within each airline's departure day. The data shows every departure day's **last** prediction is issued by **02:59 ET that same day**, so from 03:00 ET the complete ranking for today's flights already exists. Nothing after the simulated time is used.
- Why not a rolling "next 24 hours": tomorrow's categories depend on tomorrow's full ranking, which isn't complete until ~03:00 ET tomorrow. Showing them earlier would use scores that hadn't been issued yet.

**View 1 — Airline Operations Overview**
- Opens on **American Airlines (AA), Sun 15 Mar 2026, 06:00 ET** — a deterministic demonstration default (AA has the most eligible flights; Mar 15 is one of its busiest-risk days).
- One condensed filter line: origin, destination, **departs within** (next 1/2/4/8/12 hours or the rest of today), risk tier, and a search box (flight number, airport, route such as `DFW-ORD`, or tail number), plus reset.
- A **headline sentence** summarising the moment (time, flights left, review-list size, busiest airport).
- KPIs: flights left today (and already departed), review first (Priority), on the review list (Priority + Monitor), average delay risk, and the busiest airport for risk. Key terms have (i) definitions.
- Upcoming flights table (with a category key; times local to each departure airport): each row has a blue, underlined flight number and a **View** button pinned at the row's right edge, both opening the flight view (hover highlights the row; an (i) by the title explains it). Sortable, paginated, with risk bars, a "departs in" countdown, tier badges, airline/day rank column and origin/destination forecast; sorts by highest risk or departing soonest. Rows can be selected and exported as CSV in the original source column format (download, or Copy CSV).
- Interactive U.S. map: bubble size = review-list departures, color = average estimated delay risk. Hover shows the details; click an airport to filter by it.
- Review-list flights by time to departure (within 1 h, 1–2 h, 2–4 h, 4–8 h, 8–12 h, 12 h+).
- Rule-based operational insights grounded in the filtered rows.
- An **About this view** note at the bottom stating the simulated time, upcoming vs departed counts, when the last of today's predictions was issued, and any data-coverage caveat.

**View 2 — Individual Flight Detail**
- Schedule, time until departure at the simulated clock, block time, great-circle distance, tail number (as reported by BTS), and when the prediction was issued (ET).
- **Record details** explains how to read the flight: the estimated delay risk with its comparison to the airline's average today (e.g. "2.6× AA's average today"), a **yes/no call** chip under the rule chosen in Settings (Flagged / Not flagged; Likely late / Likely on time; or Review / Skip with expected costs), the category with its rank in the airline's day (e.g. #1 of 1,365 AA flights · top 5%), and a plain-language note on how they relate. The call is context only; categories come from the within-day ranking.
- Route map zoomed to the flight, with an illustrative great-circle arc (explicitly *not* the flown path).
- Origin and destination 24-hour-ahead forecasts: temperature, visibility, wind, gusts, precipitation, cloud cover and WMO weather code, labelled as forecasts.
- Cutoff-aware history: route 30-day, airline-route 30-day and flight-number 14-day delay rates, with their counts.
- Rule-based follow-up suggestions; a Notes section at the bottom lists what must come from airline systems.
- The same airline's other flights on the route that day (already-departed ones greyed out).
- **Outcome check** (Record details, hidden by default): reveals the flight's actual arrival vs schedule (e.g. +128 min late, 18 min early) and whether the review list caught it, raised a false alarm, or missed it. Loaded only on reveal; never shown on the board.

**Also:** an *About the model* panel (fixed published metrics, how the model was chosen across six development folds, what weather forecasts add, a reliability chart, a **business-case table** that totals your false-positive and false-negative costs over the 2026 holdout for the review list vs your break-even rule, and plain-language explanations), a US/metric units toggle (remembered per browser), and bookmarkable URLs that include the clock (`#board-AA-2026-03-15-0600`, `#flight-2026-03-15-0600-<flight_id>`).

---

## Folder structure

```
fdrm/
├── index.html                  Vite entry page
├── src/
│   ├── App.jsx                 state, routing, view switching
│   ├── components/             Overview, FlightTable, RiskMap, Detail, ModelInfo
│   ├── data/decode.js          binary day-file decoder (browser + Node)
│   ├── data/store.js           meta + per-day loading with an LRU cache
│   ├── lib/                    analytics (filters, KPIs, insights), formatting/units
│   └── styles.css
├── public/data/                PREBUILT static data (committed; copied into dist/)
│   ├── meta.json               airlines, airports, dates, daily summaries, model card, default view
│   ├── calibration.json        aggregate reliability bins for the About-the-model chart
│   ├── holdout_cost_table.json aggregate flight/late counts by score bin and list membership (business case)
│   ├── model_evidence.json     six-fold development results: model comparison and weather contribution (aggregates)
│   ├── days/YYYY-MM-DD.txt     181 gzip'd columnar files as base64 text, one per departure date (~375 KB each)
│   ├── outcomes/YYYY-MM-DD.txt 181 small actual-outcome files (flight_id + arrival-delay minutes), loaded only on reveal
│   └── build_report.json       verification results + per-file SHA-256
├── scripts/
│   ├── build_data.py           CSV → static data (with full lossless round-trip check)
│   ├── build_outcomes.py       actual outcomes → per-day hidden outcome files (one-to-one join check)
│   ├── build_cost_table.py     aggregate business-case table from scores + outcomes
│   ├── verify_all_scores.mjs   decodes every file with the browser decoder
│   ├── compare_scores.py       compares decoded scores with the source CSVs
│   └── export_calibration.py   writes reliability bins into calibration.json (run where labels are available)
├── docs/COLUMN_DICTIONARY.csv  source column definitions
├── .github/workflows/deploy-pages.yml
├── README.md · CHANGELOG.md · DATA_INTEGRITY.md
```

---

## Data-loading design

- The browser **never loads all 1.2 M rows**. On startup it fetches `meta.json` (~130 KB), which carries the daily summaries for every airline and the network.
- Choosing a date fetches one **day file** (typically ~330–425 KB and ~5–7 k flights; all airlines, all 45 fields). The overview and the detail view both use it, so opening a flight needs no extra network request.
- Day files are cached in memory (LRU, 12 days), and the previous and next dates are prefetched.
- **Format.** Each day file is a small JSON header plus little-endian typed columns, gzip-compressed and stored as base64 text (`.txt`). Base64 is used because some static hosts, including Claude artifacts, won't serve arbitrary binary extensions; `.txt` is served unchanged everywhere. Probabilities, percentiles and rates are stored as float32, which is the exact precision of the source values. Weather values are stored as scaled integers (×10, 1-decimal source precision), and a sentinel marks missing values. The browser decompresses with the native `DecompressionStream`.
- All paths are **relative**, so the same `dist/` folder works at a domain root, under a GitHub Pages project path, or in a Hugging Face Space.

### Calibration chart data
`public/data/calibration.json` holds aggregate reliability bins (10 equal-width score bins: mean estimated risk, observed share late, flight count). To add exact December 2025 values or a 2026 holdout curve, run `scripts/export_calibration.py` from the notebook that has the labels (see the docstring), then rebuild. Only these aggregates are published; no per-flight outcome enters the dashboard.

### Rebuilding the static data from the source exports
1. Put the source CSVs in `./source_data/`: `flight_detail_part*.csv` (all parts), `daily_by_airline_part*.csv` and `daily_network_part*.csv`.
2. Install Python deps: `pip install pandas numpy airportsdata`
3. Run `npm run data`. This reads all parts, removes exact duplicates (and stops on conflicting duplicate IDs), verifies the policy fields and summaries, writes `public/data/`, then **decodes every file back and checks all 45 columns of every row against the source**. It stops if anything differs.
4. To rebuild the hidden outcome files, put the `actual_outcomes_YYYY-MM.csv` files in `./source_outcomes/` and run `npm run outcomes` (after `npm run data`), then `npm run costtable` for the business-case table.
5. Optional, but recommended: run `npm run verify`. This decodes every file with the *browser* decoder and checks probability, tier, rank and flags for every flight against the source CSVs.

---

## Install, run and build

Requirements: Node 18+ (20 recommended). Python 3.10+ is needed only to rebuild data.

```bash
npm ci            # or: npm install
npm run dev       # local dev server at http://localhost:5173
npm run build     # production build → dist/ (index.html + data/)
npm run preview   # serve dist/ locally to test the production build
```

`dist/index.html` can't be opened straight from disk with `file://`, because browsers block `fetch` there. Serve the folder instead, e.g. `npx serve dist` or `python3 -m http.server -d dist`.

---

## Deployment

### Option A — GitHub Pages (recommended)
1. Create a **public** repository, e.g. `flight-delay-risk-monitor`. Pages on private repos requires a paid plan.
2. Push this project, including `public/data/` and `package-lock.json`:
   ```bash
   git init && git add . && git commit -m "Flight Delay Risk Monitor v1.2.0"
   git branch -M main
   git remote add origin https://github.com/<user-or-org>/flight-delay-risk-monitor.git
   git push -u origin main
   ```
3. In the repo, go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
4. The included workflow builds and deploys on every push to `main`. Watch it under the **Actions** tab.
5. Your URL will be `https://<user-or-org>.github.io/flight-delay-risk-monitor/`. Paste it into the "Live dashboard" line at the top of this README.

*No-Actions alternative:* run `npm run build`, push the **contents** of `dist/` (plus an empty `.nojekyll` file) to a `gh-pages` branch, then set Pages → Source to "Deploy from a branch → gh-pages / root".

### Option B — Hugging Face static Space
1. Create a Space with SDK **Static**.
2. Run `npm run build`, then upload the contents of `dist/` (`index.html` and `data/`) to the Space repo root. Use `git` with `git lfs` if the web uploader rejects the number of files.
3. Keep the Space's `README.md` front-matter `sdk: static`. The app is served at `https://huggingface.co/spaces/<user>/<space>`.

### Public-URL test checklist (run in a signed-out / incognito window)
- [ ] The page loads without any login, Claude account or API key.
- [ ] It opens on **American Airlines · Sun, Mar 15, 2026 · 06:00 ET**, with KPIs **1,225 flights left (57 departed) · 65 Priority · 257 on the review list · 49.7% average**.
- [ ] Setting the clock to **15:00 ET** shows **526 upcoming (756 departed), 63 Priority**; adding **Departs within: next 4 hours** shows **293**.
- [ ] Simulating **Feb 12, 2026 at 06:00 ET** shows **1,435 upcoming of 1,502 (67 departed), 76 Priority**.
- [ ] On Mar 15 at 06:00 ET, searching `1290` returns **AA 1290 DFW → ORD, 98%, Priority, #1 of 1,282, departs in 12h 12m**.
- [ ] Opening a flight shows the route map, both forecasts, three history cards and the follow-up list. **Back** keeps the filters.
- [ ] **All airlines** on Mar 15 at 06:00 ET shows 6,004 upcoming.
- [ ] The °F/°C button switches weather units; the operator badge switches airlines; the ops-time calendar and clock change the board.
- [ ] *About the model* shows PR-AUC 0.424875 and ROC-AUC 0.70193 under any filters.
- [ ] Export downloads a CSV, and Copy CSV works.
- [ ] On AA 1290 (Mar 15), Record details → **Show actual outcome** reveals **+128 min late (2 h 08 min)** and "the review list caught it"; it is hidden again when the flight view is reopened.
- [ ] Settings → Business case with $100 / $400 shows a 20.0% break-even; About the model's business-case table shows review list $90.8M and break-even rule $72.5M.
- [ ] A first visit shows the "New here?" prompt; the tour runs all 11 steps (opening AA 1290 at step 7) and returns to the view you started from.
- [ ] A phone-width window (~390 px) has no horizontal page scroll.
- [ ] DevTools → Network: only `meta.json` and the selected day file(s) load. There are no requests to other hosts except Google Fonts.

---

## Known limitations (v1.2.0)

- Estimated delay risk had no calibration adjustment. On the 2026 holdout (reliability audit) it matches observed late rates within 1.7 points up to a 45% score, but overstates risk above ~50% (80–90% band: 83.7% estimated → 73.9% late); only 260 flights scored 90%+. December 2025 leaned the other way. Treat high values as top-ranked risk, not an exact chance. The tier policy is relative to each airline/day, so a Routine flight on a stormy day can have a higher estimated risk than a Priority flight on a calm day.
- The population is completed, non-diverted flights only. The replay is therefore not a complete schedule, and it can't speak to cancellations.
- In the all-airlines view, tiers stay each airline's own ranking; they are not re-ranked network-wide.
- The board covers today's remaining departures only. Flights departing tomorrow are not shown until tomorrow's ranking is complete (03:00 ET), by design.
- The simulated clock is Eastern time; departure and arrival times are shown in each airport's local time.
- Forecast weather is shown as the model's inputs (24-hour-ahead). The export doesn't specify the exact forecast valid hour, so the app doesn't claim one.
- Weather units are assumed to be Open-Meteo defaults (°C, m, mm, km/h). The values are consistent with that, but the data contract only says "check source units".
- Inside the Claude artifact, Export goes through Claude's `downloads` capability (the viewer confirms a save prompt). On GitHub Pages or Hugging Face it's a normal browser download. **Copy CSV** works everywhere.
- Some dates have unusually low coverage in the source export (e.g. **2026-06-24: 18 flights** network-wide; 2026-01-24/25 also low). The app shows a coverage note on any date below 60% of the daily median.
- The outcome check's show/hide is presentation only: the outcome files are publicly downloadable on the deployed site. Fine for a historical replay; a live product would keep outcomes server-side until arrival.
- The business case treats correct calls as $0 and assumes every flagged flight can be reviewed; it does not model staff capacity. Costs are the viewer's inputs, not data.
- No alternative risk-capacity explorer yet (planned).
- The route-map labels are small on phones.

## Credits
BTS On-Time Performance data; ECMWF IFS HRES forecasts via Open-Meteo; airport coordinates from `airportsdata` (OurAirports-derived); U.S. state boundaries from `us-atlas` (U.S. Census Bureau cartographic boundaries).
