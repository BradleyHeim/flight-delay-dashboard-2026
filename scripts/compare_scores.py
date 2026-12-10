#!/usr/bin/env python3
"""Compare scores decoded by the browser decoder (scripts/verify_all_scores.mjs) with the original V16 CSVs.
Usage: python3 scripts/compare_scores.py <source_data folder> <decoded csv>"""
import glob, os, sys
import pandas as pd
src, dec = sys.argv[1], sys.argv[2]
cols = ['flight_id', 'delay_probability', 'operational_tier', 'airline_day_risk_rank', 'priority_alert_top5', 'monitor_alert_top20']
O = pd.concat([pd.read_csv(f, usecols=cols, dtype={'flight_id': str, 'delay_probability': str})
               for f in sorted(glob.glob(os.path.join(src, 'flight_detail_part*.csv')))], ignore_index=True).drop_duplicates()
J = pd.read_csv(dec, dtype={'flight_id': str, 'delay_probability': str})
m = O.merge(J, on='flight_id', suffixes=('_src', '_app'), how='outer', indicator=True)
ok = len(J) == len(O) and not J.flight_id.duplicated().any() and (m._merge == 'both').all()
print(f'source rows {len(O):,} · app rows {len(J):,} · duplicate ids in app {J.flight_id.duplicated().sum()}')
for c in cols[1:]:
    eq = (m[c + '_src'].astype(str) == m[c + '_app'].astype(str)).mean()
    ok &= eq == 1.0
    print(f'{c}: {eq:.6%} exact match')
print('PASS' if ok else 'FAIL'); sys.exit(0 if ok else 1)
