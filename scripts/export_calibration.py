#!/usr/bin/env python3
"""
Write reliability (calibration) bins into public/data/calibration.json for the dashboard's
"About the model" chart. Run this from your own notebook/environment that has the labels;
the dashboard itself never loads per-flight outcomes — only these aggregate bins.

Binning matches the V12 notebook plot: 10 equal-width bins of the model score
(pd.cut(np.linspace(0, 1, 11), include_lowest=True)); predicted = mean score in the bin,
observed = share of flights in the bin with ARR_DELAY >= 15, n = flights in the bin.

Usage inside a notebook (example):
    from export_calibration import reliability_bins, write_series
    # December 2025 development check (V12 variables p_dec, y_dec), exact values:
    write_series('public/data/calibration.json', 'dev_2025_12', 'December 2025 development check',
                 reliability_bins(p_dec, y_dec))
    # 2026 holdout — REPORTING ONLY (frozen V13 scores joined to sealed labels by flight_id):
    write_series('public/data/calibration.json', 'holdout_2026', 'January–June 2026 holdout',
                 reliability_bins(scores_2026, labels_2026))
Nothing here changes scores, tiers or the alert policy.
"""
import json
import numpy as np
import pandas as pd


def reliability_bins(p, y, n_bins=10):
    p = np.asarray(p, dtype=float)
    y = np.asarray(y, dtype=float)
    bins = pd.cut(p, np.linspace(0, 1, n_bins + 1), include_lowest=True)
    tab = (pd.DataFrame({"p": p, "y": y, "bin": bins})
           .groupby("bin", observed=True)
           .agg(predicted=("p", "mean"), observed=("y", "mean"), n=("y", "size"))
           .reset_index(drop=True))
    return [{"predicted": round(float(r.predicted), 4), "observed": round(float(r.observed), 4), "n": int(r.n)}
            for r in tab.itertuples()]


def write_series(path, series_id, label, bins, source=""):
    with open(path) as fh:
        doc = json.load(fh)
    doc["series"] = [s for s in doc.get("series", []) if s["id"] != series_id]
    doc["series"].append({"id": series_id, "label": label, "flights": int(sum(b["n"] for b in bins)),
                          "approximate": False, "source": source or "Exported with scripts/export_calibration.py",
                          "bins": bins})
    order = {"dev_2025_12": 0, "holdout_2026": 1}
    doc["series"].sort(key=lambda s: order.get(s["id"], 9))
    with open(path, "w") as fh:
        json.dump(doc, fh, indent=2)
    return doc
