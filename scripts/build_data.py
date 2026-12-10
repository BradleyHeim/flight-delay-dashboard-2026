#!/usr/bin/env python3
"""
Build static browser data assets for the Flight Delay Risk Monitor from the
frozen V16 CSV exports. READ-ONLY with respect to model outputs: no score,
rank, tier or flag is recomputed or altered — they are copied and verified.

Usage:
    python3 scripts/build_data.py --src <folder with V16 CSVs> --out public/data

Inputs (in --src):
    flight_detail_part*.csv          all flight rows (45 columns), any number of parts
    daily_by_airline_part*.csv       airline x day summary
    daily_network_part*.csv          network x day summary
Outputs (in --out):
    meta.json                        airlines, airports, dates, summaries, model card
    days/YYYY-MM-DD.txt              one gzip-compressed columnar file per departure date, base64 text
    build_report.json                verification results and checksums
"""
import argparse, base64, glob, gzip, hashlib, io, json, math, os, struct, sys
from datetime import datetime, timedelta, timezone
import numpy as np
import pandas as pd

TZ_OFFSETS = {"EST": -5, "EDT": -4, "CST": -6, "CDT": -5, "MST": -7, "MDT": -6, "PST": -8, "PDT": -7}
TZ_LIST = list(TZ_OFFSETS)
EPOCH = datetime(2026, 1, 1, tzinfo=timezone.utc)

STR_COLS = {"flight_id": str, "flight_number": str, "tail_number": str}
F32_COLS = ["delay_probability", "airline_day_risk_percentile", "hist_route_30d_rate",
            "operator_route_rate_30d", "operator_flight_rate_14d"]


def load_airports():
    import airportsdata
    a = airportsdata.load("IATA")
    return a


def read_parts(src, pattern, **kw):
    files = sorted(glob.glob(os.path.join(src, pattern)))
    if not files:
        sys.exit(f"no files matching {pattern} in {src}")
    dfs = []
    for f in files:
        d = pd.read_csv(f, **kw)
        d["_source_part"] = os.path.basename(f)
        dfs.append(d)
    return pd.concat(dfs, ignore_index=True), files


def f32_repr(v):
    if v is None or (isinstance(v, float) and math.isnan(v)):
        return ""
    return np.format_float_positional(np.float32(v), unique=True, trim="0")


def local_iso(dep_min, tz):
    t = EPOCH + timedelta(minutes=int(dep_min)) + timedelta(hours=TZ_OFFSETS[tz])
    return t.strftime("%Y-%m-%d %H:%M ") + tz


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    os.makedirs(os.path.join(args.out, "days"), exist_ok=True)
    report = {"built_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"), "checks": {}}

    dtype = dict(STR_COLS)
    for c in F32_COLS:
        dtype[c] = str
    df, files = read_parts(args.src, "flight_detail_part*.csv", dtype=dtype)
    report["source_parts"] = [os.path.basename(f) for f in files]
    report["rows_read"] = int(len(df))

    # ---- de-duplication across parts (exact rows), then uniqueness of flight_id
    cols = [c for c in df.columns if c != "_source_part"]
    before = len(df)
    df = df.drop_duplicates(subset=cols).reset_index(drop=True)
    report["exact_duplicate_rows_removed"] = before - len(df)
    if df.flight_id.duplicated().any():
        sys.exit("conflicting duplicate flight_id with different content — refusing to build")
    report["rows_unique"] = int(len(df))

    # ---- policy & consistency checks (verify, never modify)
    p = df.delay_probability.astype(np.float64)
    tier_from_flags = np.where(df.priority_alert_top5 == 1, "priority",
                               np.where(df.monitor_alert_top20 == 1, "monitor", "routine"))
    chk = report["checks"]
    chk["tier_matches_flags"] = bool((tier_from_flags == df.operational_tier).all())
    chk["priority_subset_of_monitor_top20"] = bool(((df.priority_alert_top5 == 1) <= (df.monitor_alert_top20 == 1)).all())
    chk["predicted_delay_15m_is_p_ge_0.5"] = bool((((p >= 0.5).astype(int)) == df.predicted_delay_15m).all())
    dep = pd.to_datetime(df.scheduled_departure_utc)
    arr = pd.to_datetime(df.scheduled_arrival_utc)
    cut = pd.to_datetime(df.prediction_cutoff_utc)
    chk["cutoff_exactly_24h_before_departure"] = bool(((dep - cut) == pd.Timedelta(hours=24)).all())
    chk["flight_code_is_airline_plus_number"] = bool((df.flight_code == df.airline + " " + df.flight_number).all())
    chk["route_display_is_origin_dest"] = bool((df.route_display == df.origin + " → " + df.dest).all())
    chk["flight_id_prefix_is_departure_month"] = bool((df.flight_id.str[:6] == df.departure_date_local.str[:4] + df.departure_date_local.str[5:7]).all())
    # recompute ranks purely as a verification of the exported fields
    s = df.assign(_p=p).sort_values(["airline", "departure_date_local", "_p", "flight_id"], ascending=[True, True, False, True])
    rk = s.groupby(["airline", "departure_date_local"]).cumcount() + 1
    chk["exported_rank_matches_policy_definition"] = bool((rk == s.airline_day_risk_rank).all())
    for k, v in chk.items():
        if not v:
            sys.exit(f"verification failed: {k}")

    # ---- dictionaries
    airlines = sorted(df.airline.unique())
    carrier = df.groupby("airline").carrier_name.first().to_dict()
    apcodes = sorted(set(df.origin) | set(df.dest))
    al_ix = {a: i for i, a in enumerate(airlines)}
    ap_ix = {a: i for i, a in enumerate(apcodes)}

    dep_min = ((dep - EPOCH).dt.total_seconds() // 60).astype(np.int64)
    dur = ((arr - dep).dt.total_seconds() // 60).astype(np.int64)
    dtz = df.departure_local_iso.str[-3:]
    atz = df.arrival_local_iso.str[-3:]
    simoff = (pd.to_datetime(df.departure_date_local) - pd.to_datetime(df.simulation_date_local)).dt.days

    enc = pd.DataFrame({
        "date": df.departure_date_local,
        "id": df.flight_id.str[6:].astype(np.uint32),
        "al": df.airline.map(al_ix).astype(np.uint8),
        "fn": df.flight_number.astype(np.uint16),
        "tail": df.tail_number.fillna(""),
        "o": df.origin.map(ap_ix).astype(np.uint8),
        "d": df.dest.map(ap_ix).astype(np.uint8),
        "dep": dep_min.astype(np.uint32),
        "dur": dur.astype(np.uint16),
        "dtz": dtz.map(TZ_LIST.index).astype(np.uint8),
        "atz": atz.map(TZ_LIST.index).astype(np.uint8),
        "p": df.delay_probability.astype(np.float32),
        "flags": (df.priority_alert_top5.astype(np.uint8) + df.monitor_alert_top20.astype(np.uint8) * 2 + df.predicted_delay_15m.astype(np.uint8) * 4).astype(np.uint8),
        "rk": df.airline_day_risk_rank.astype(np.uint16),
        "n": df.airline_day_eligible_flights.astype(np.uint16),
        "pct": df.airline_day_risk_percentile.astype(np.float32),
        "simoff": simoff.astype(np.uint8),
    })
    W = [  # (column, short, dtype, scale) ; missing -> sentinel
        ("origin_temperature_2m", "ot", "i16", 10), ("dest_temperature_2m", "dt", "i16", 10),
        ("origin_visibility", "ov", "u16", 0.1), ("dest_visibility", "dv", "u16", 0.1),
        ("origin_precipitation", "opr", "u16", 10), ("dest_precipitation", "dpr", "u16", 10),
        ("origin_cloud_cover", "oc", "u8", 1), ("dest_cloud_cover", "dc", "u8", 1),
        ("origin_weather_code", "owc", "u8", 1), ("dest_weather_code", "dwc", "u8", 1),
        ("origin_wind_speed_10m", "ows", "u16", 10), ("dest_wind_speed_10m", "dws", "u16", 10),
        ("origin_wind_gusts_10m", "owg", "u16", 10), ("dest_wind_gusts_10m", "dwg", "u16", 10),
        ("hist_route_30d_count", "hn", "u16", 1), ("operator_route_n_30d", "orn", "u16", 1),
        ("operator_flight_n_14d", "ofn", "u16", 1),
    ]
    SENT = {"i16": -32768, "u16": 65535, "u8": 255}
    NP = {"i16": np.int16, "u16": np.uint16, "u8": np.uint8, "u32": np.uint32, "f32": np.float32}
    for src_col, short, t, scale in W:
        v = df[src_col].astype(np.float64)
        q = np.round(v * scale)
        if not np.allclose(q[v.notna()] / scale, v[v.notna()], atol=1e-6):
            sys.exit(f"precision loss in {src_col}")
        enc[short] = np.where(v.isna(), SENT[t], q).astype(NP[t])
    enc["hr"] = df.hist_route_30d_rate.astype(np.float32)
    enc["orr"] = df.operator_route_rate_30d.astype(np.float32)
    enc["ofr"] = df.operator_flight_rate_14d.astype(np.float32)

    LE = {"i16": "<i2", "u16": "<u2", "u8": "u1", "u32": "<u4", "f32": "<f4"}
    COLS = [("id", "u32"), ("al", "u8"), ("fn", "u16"), ("tail", "u16"), ("o", "u8"), ("d", "u8"),
            ("dep", "u32"), ("dur", "u16"), ("dtz", "u8"), ("atz", "u8"), ("p", "f32"), ("flags", "u8"),
            ("rk", "u16"), ("n", "u16"), ("pct", "f32"), ("simoff", "u8")] + \
           [(w[1], w[2]) for w in W] + [("hr", "f32"), ("orr", "f32"), ("ofr", "f32")]
    scales = {w[1]: w[3] for w in W}

    enc = enc.assign(_al=df.airline, _rk=df.airline_day_risk_rank).sort_values(["date", "_al", "_rk"]).reset_index(drop=True)
    dates = sorted(enc.date.unique())
    files_meta = []
    total_bytes = 0
    for date in dates:
        g = enc[enc.date == date]
        tails = sorted(set(g["tail"]) - {""})
        t_ix = {t: i for i, t in enumerate(tails)}
        g = g.assign(tail=g["tail"].map(lambda t: t_ix.get(t, 65535)).astype(np.uint16))
        header = {"format": "FDRM-day-v1", "date": date, "n": int(len(g)), "id_prefix": date[:4] + date[5:7],
                  "tails": tails, "columns": [{"name": c, "type": t, "scale": scales.get(c, 1)} for c, t in COLS]}
        hb = json.dumps(header, separators=(",", ":")).encode()
        hb += b" " * ((-len(hb)) % 4)
        buf = io.BytesIO()
        buf.write(b"FDR1"); buf.write(struct.pack("<I", len(hb))); buf.write(hb)
        for c, t in COLS:
            a = g[c].to_numpy().astype(LE[t])
            b = a.tobytes()
            buf.write(b); buf.write(b"\0" * ((-len(b)) % 4))
        raw = buf.getvalue()
        gz = gzip.compress(raw, compresslevel=9, mtime=0)
        # Served as base64 text so every static host (incl. Claude artifacts, which do not serve
        # arbitrary binary extensions) delivers it unchanged.
        b64 = base64.b64encode(gz)
        path = os.path.join(args.out, "days", f"{date}.txt")
        with open(path, "wb") as fh:
            fh.write(b64)
        total_bytes += len(b64)
        files_meta.append({"date": date, "n": int(len(g)), "bytes": len(b64), "gzip_sha256": hashlib.sha256(gz).hexdigest()})
    report["day_files"] = len(files_meta)
    report["day_files_total_bytes"] = total_bytes

    # ---- summaries (copied from V16 exports, cross-checked against flight rows)
    dba, _ = read_parts(args.src, "daily_by_airline_part*.csv")
    net, _ = read_parts(args.src, "daily_network_part*.csv")
    g = df.assign(_p=p).groupby(["airline", "departure_date_local"]).agg(
        e=("_p", "size"), pr=("priority_alert_top5", "sum"), mo=("monitor_alert_top20", "sum")).reset_index()
    m = dba.merge(g, on=["airline", "departure_date_local"])
    chk["daily_by_airline_counts_match_rows"] = bool(len(m) == len(dba) == len(g) and (m.eligible_flights == m.e).all()
                                                      and (m.priority_flights == m.pr).all() and (m.monitored_total == m.mo).all())
    chk["daily_network_total_matches_rows"] = bool(net.eligible_flights.sum() == len(df))
    if not (chk["daily_by_airline_counts_match_rows"] and chk["daily_network_total_matches_rows"]):
        sys.exit("summary cross-check failed")

    A = load_airports()
    airports = {c: {"name": A[c]["name"], "city": A[c]["city"], "state": A[c]["subd"], "lat": A[c]["lat"],
                    "lon": A[c]["lon"], "tz": A[c]["tz"]} for c in apcodes}
    by_al = {}
    for r in dba.sort_values(["airline", "departure_date_local"]).itertuples():
        by_al.setdefault(r.airline, []).append([r.departure_date_local, int(r.eligible_flights), int(r.priority_flights),
                                                int(r.monitored_total), round(float(r.mean_risk), 6), round(float(r.max_risk), 6)])
    default_airline = "AA"
    aa = dba[dba.airline == default_airline].sort_values(["mean_risk", "departure_date_local"], ascending=[False, True])
    meta = {
        "format": "FDRM-meta-v1",
        "source": "Locked 2026 predictions and operational categories, packaged read-only",
        "rows": int(len(df)),
        "dates": dates,
        "date_range": [dates[0], dates[-1]],
        "airlines": [{"code": a, "name": carrier[a], "flights": int((df.airline == a).sum())} for a in airlines],
        "airports": apcodes,
        "airport_info": airports,
        "tz": TZ_LIST, "tz_offsets": TZ_OFFSETS,
        "epoch_utc": "2026-01-01T00:00:00Z",
        "daily_by_airline_columns": ["date", "eligible", "priority", "monitored_total", "mean_risk", "max_risk"],
        "daily_by_airline": by_al,
        "daily_network": [[r.departure_date_local, int(r.eligible_flights), int(r.priority_flights), int(r.monitored_total),
                           round(float(r.mean_risk), 6), round(float(r.max_risk), 6)] for r in net.sort_values("departure_date_local").itertuples()],
        "default": {"airline": default_airline, "date": aa.iloc[0].departure_date_local,
                    "rule": "Airline with the most eligible flights (AA); date with that airline's highest daily mean predicted risk (ties: earliest)."},
        "day_files": files_meta,
        "model": {
            "name": "CatBoost classifier (frozen; each flight scored once, 24 h before departure)", "predictors": 48,
            "target": "Arrival delay of 15 minutes or more (completed, non-diverted flights)",
            "holdout_period": "January–June 2026", "holdout_flights": 1216752, "holdout_delay_rate": 0.2376,
            "holdout_pr_auc": 0.424875, "holdout_roc_auc": 0.70193, "baseline_pr_auc": 0.237587,
            "top20_precision": 0.448, "top20_lift": 1.886, "dev_cv_pr_auc": 0.443614, "dev_cv_sd": 0.061411,
            "dev_cv_note": "Six-fold chronological July–December 2025 development validation (mean across folds; not the 2026 test)",
        },
    }
    with open(os.path.join(args.out, "meta.json"), "w") as fh:
        json.dump(meta, fh, separators=(",", ":"))

    # ---- full lossless round-trip verification: decode every day file, rebuild all source columns
    dec = []
    for fm in files_meta:
        dec.append(decode_day(os.path.join(args.out, "days", fm["date"] + ".txt"), airlines, apcodes, carrier))
    R = pd.concat(dec, ignore_index=True).set_index("flight_id")
    O = df.set_index("flight_id")
    if set(R.index) != set(O.index):
        sys.exit("round-trip flight set mismatch")
    R = R.loc[O.index]
    mism = {}
    for c in O.columns:
        if c == "_source_part":
            continue
        a, b = O[c], R[c]
        if c == "predicted_on_time_probability":
            ok = (a.astype(float) - b.astype(float)).abs() < 2e-6
        elif c in F32_COLS:
            ok = a.fillna("") == b.fillna("")
        elif a.dtype.kind == "f" or b.dtype.kind == "f":
            ok = (a.astype(float).round(6) == b.astype(float).round(6)) | (a.isna() & b.isna())
        else:
            ok = a.astype(str) == b.astype(str)
        if not ok.all():
            mism[c] = int((~ok).sum())
    chk["lossless_round_trip_all_45_columns"] = not mism
    report["round_trip_mismatches"] = mism
    with open(os.path.join(args.out, "build_report.json"), "w") as fh:
        json.dump(report, fh, indent=2)
    print(json.dumps({k: v for k, v in report.items() if k != "source_parts"}, indent=2))
    if mism:
        sys.exit("round-trip mismatch")


def decode_day(path, airlines, apcodes, carrier):
    """Reference decoder (mirrors src/data/decode.js). Rebuilds every original CSV column."""
    raw = gzip.decompress(base64.b64decode(open(path, "rb").read()))
    assert raw[:4] == b"FDR1"
    hl = struct.unpack("<I", raw[4:8])[0]
    h = json.loads(raw[8:8 + hl])
    off = 8 + hl
    n = h["n"]
    NP = {"i16": "<i2", "u16": "<u2", "u8": "u1", "u32": "<u4", "f32": "<f4"}
    SZ = {"i16": 2, "u16": 2, "u8": 1, "u32": 4, "f32": 4}
    SENT = {"i16": -32768, "u16": 65535, "u8": 255}
    c = {}
    for col in h["columns"]:
        a = np.frombuffer(raw, dtype=NP[col["type"]], count=n, offset=off)
        off += n * SZ[col["type"]]; off += (-off) % 4
        c[col["name"]] = (a, col)
    v = lambda k: c[k][0]
    al = [airlines[i] for i in v("al")]
    o = [apcodes[i] for i in v("o")]
    d = [apcodes[i] for i in v("d")]
    fn = [str(x) for x in v("fn")]
    dep = v("dep").astype(np.int64); dur = v("dur").astype(np.int64)
    dtz = [TZ_LIST[i] for i in v("dtz")]; atz = [TZ_LIST[i] for i in v("atz")]
    fl = v("flags")
    iso = lambda m: (EPOCH + timedelta(minutes=int(m))).strftime("%Y-%m-%d %H:%M:%S+00:00")
    out = pd.DataFrame({
        "flight_id": [h["id_prefix"] + f"{x:07d}" for x in v("id")],
        "flight_code": [a + " " + f for a, f in zip(al, fn)],
        "flight_number": fn,
        "tail_number": [h["tails"][i] if i != 65535 else np.nan for i in v("tail")],
        "airline": al, "carrier_name": [carrier[a] for a in al], "origin": o, "dest": d,
        "route_display": [x + " → " + y for x, y in zip(o, d)],
        "departure_date_local": h["date"],
        "simulation_date_local": [(datetime.fromisoformat(h["date"]) - timedelta(days=int(k))).strftime("%Y-%m-%d") for k in v("simoff")],
        "departure_local_iso": [local_iso(m, t) for m, t in zip(dep, dtz)],
        "arrival_local_iso": [local_iso(m + u, t) for m, u, t in zip(dep, dur, atz)],
        "prediction_cutoff_utc": [iso(m - 1440) for m in dep],
        "scheduled_departure_utc": [iso(m) for m in dep],
        "scheduled_arrival_utc": [iso(m + u) for m, u in zip(dep, dur)],
        "delay_probability": [f32_repr(x) for x in v("p")],
        "predicted_on_time_probability": [1 - float(x) for x in v("p")],
        "predicted_delay_15m": (fl >> 2) & 1,
        "priority_alert_top5": fl & 1,
        "monitor_alert_top20": (fl >> 1) & 1,
        "operational_tier": np.where(fl & 1, "priority", np.where((fl >> 1) & 1, "monitor", "routine")),
        "airline_day_risk_rank": v("rk"), "airline_day_eligible_flights": v("n"),
        "airline_day_risk_percentile": [f32_repr(x) for x in v("pct")],
    })
    for name, short in [("origin_temperature_2m", "ot"), ("dest_temperature_2m", "dt"), ("origin_visibility", "ov"), ("dest_visibility", "dv"),
                        ("origin_precipitation", "opr"), ("dest_precipitation", "dpr"), ("origin_cloud_cover", "oc"), ("dest_cloud_cover", "dc"),
                        ("origin_weather_code", "owc"), ("dest_weather_code", "dwc"), ("origin_wind_speed_10m", "ows"), ("dest_wind_speed_10m", "dws"),
                        ("origin_wind_gusts_10m", "owg"), ("dest_wind_gusts_10m", "dwg"), ("hist_route_30d_count", "hn"),
                        ("operator_route_n_30d", "orn"), ("operator_flight_n_14d", "ofn")]:
        a, col = c[short]
        x = a.astype(np.float64) / col["scale"]
        x[a == SENT[col["type"]]] = np.nan
        out[name] = x
    out["hist_route_30d_rate"] = [f32_repr(x) for x in v("hr")]
    out["operator_route_rate_30d"] = [f32_repr(x) for x in v("orr")]
    out["operator_flight_rate_14d"] = [f32_repr(x) for x in v("ofr")]
    for k in ["hist_route_30d_rate", "operator_route_rate_30d", "operator_flight_rate_14d"]:
        out[k] = out[k].replace("", np.nan).replace("nan", np.nan)
    return out


if __name__ == "__main__":
    main()
