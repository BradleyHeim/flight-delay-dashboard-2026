"""Aggregate 2026 holdout table for the About-the-model business-case comparison.

Writes public/data/holdout_cost_table.json: flight counts and late counts in 1,000 score bins
(width 0.1 point), split by whether the flight was on the frozen review list (monitor_alert_top20).
Aggregates only — no flight IDs, no per-flight outcomes. Lets the browser total the cost of any
cost-based cut-off (rounded to 0.1 point) and of the review list for a viewer's own costs.

Usage (after build_data.py and build_outcomes.py):
  python3 -I scripts/build_cost_table.py --flights all.pkl --outcomes public/data/outcomes --out public/data/holdout_cost_table.json
  (--flights: a pickle or the flight_detail CSV parts, with flight_id, delay_probability, monitor_alert_top20)
"""
import argparse, base64, glob, gzip, json, os, struct
import numpy as np
import pandas as pd

BINS = 1000


def read_outcomes(folder):
    frames = []
    for path in sorted(glob.glob(os.path.join(folder, '*.txt'))):
        raw = gzip.decompress(base64.b64decode(open(path, 'rb').read()))
        assert raw[:4] == b'FDO1', path
        hl = struct.unpack('<I', raw[4:8])[0]
        h = json.loads(raw[8:8 + hl]); n = h['n']; o = 8 + hl
        ids = np.frombuffer(raw, '<u4', n, o)
        mins = np.frombuffer(raw, '<i2', n, o + 4 * n)
        frames.append(pd.DataFrame({'flight_id': [h['id_prefix'] + '%07d' % i for i in ids], 'mins': mins}))
    return pd.concat(frames, ignore_index=True)


def read_flights(src):
    cols = ['flight_id', 'delay_probability', 'monitor_alert_top20']
    if src.endswith('.pkl'):
        d = pd.read_pickle(src)[cols]
    else:
        d = pd.concat([pd.read_csv(p, usecols=cols, dtype={'flight_id': str}) for p in sorted(glob.glob(src))], ignore_index=True)
    d['flight_id'] = d['flight_id'].astype(str)
    return d


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--flights', required=True)
    ap.add_argument('--outcomes', required=True)
    ap.add_argument('--out', required=True)
    a = ap.parse_args()
    f = read_flights(a.flights)
    o = read_outcomes(a.outcomes)
    d = f.merge(o, on='flight_id', how='inner', validate='one_to_one')
    if len(d) != len(f) or len(d) != len(o):
        raise SystemExit(f'join mismatch: flights {len(f)}, outcomes {len(o)}, joined {len(d)}')
    p = d['delay_probability'].astype(float).to_numpy()
    b = np.minimum((p * BINS).astype(int), BINS - 1)
    late = (d['mins'].to_numpy() >= 15).astype(int)
    flag = d['monitor_alert_top20'].astype(int).to_numpy()
    out = {'source': 'January–June 2026 holdout, all eligible flights (aggregate counts only)',
           'bins': BINS, 'bin_width': 1 / BINS, 'flights': int(len(d)), 'late': int(late.sum())}
    for k, name in [(0, 'routine'), (1, 'review_list')]:
        m = flag == k
        out[name] = {'n': np.bincount(b[m], minlength=BINS).tolist(),
                     'late': np.bincount(b[m], weights=late[m], minlength=BINS).astype(int).tolist()}
    # self-checks
    assert sum(out['routine']['n']) + sum(out['review_list']['n']) == len(d)
    assert sum(out['routine']['late']) + sum(out['review_list']['late']) == int(late.sum())
    with open(a.out, 'w') as fh:
        json.dump(out, fh, separators=(',', ':'))
    rl = out['review_list']
    print(f"{len(d):,} flights, {late.mean():.4%} late; review list {sum(rl['n']):,} flights, "
          f"{sum(rl['late']) / sum(rl['n']):.2%} late; wrote {a.out} ({os.path.getsize(a.out):,} bytes)")


if __name__ == '__main__':
    main()
