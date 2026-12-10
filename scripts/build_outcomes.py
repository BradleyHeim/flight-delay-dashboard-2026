#!/usr/bin/env python3
"""
Build the OPTIONAL, hidden-by-default outcome files for the after-the-fact check in the flight view.

Usage:
    python3 scripts/build_outcomes.py --src ./source_outcomes --days public/data/days --out public/data/outcomes

Input (in --src): actual_outcomes_YYYY-MM.csv[.gz] from V21 (flight_id, actual_arrival_delay_minutes,
actual_delayed_15, actual_outcome_label, actual_arrival_status).

Output: one small file per departure date, outcomes/YYYY-MM-DD.txt (gzip, base64 text), holding only
flight_id and the signed arrival-delay minutes. The 15-minute flag and early/on-time/late status are
derived from the minutes in the browser; the build verifies that rule holds for every row.

Rules enforced (build stops otherwise):
  * flight_id unique; every outcome joins one-to-one to a flight in the day files, and vice versa
  * actual_delayed_15 == (minutes >= 15) and status == sign(minutes) for every row
  * lossless round trip of every file
Outcomes are never written into the day files the board loads.
"""
import argparse, base64, glob, gzip, io, json, os, struct, sys
import numpy as np
import pandas as pd


def day_ids(path):
    raw = gzip.decompress(base64.b64decode(open(path, 'rb').read()))
    hl = struct.unpack('<I', raw[4:8])[0]
    h = json.loads(raw[8:8 + hl])
    ids = np.frombuffer(raw, dtype='<u4', count=h['n'], offset=8 + hl)  # 'id' is the first column
    assert h['columns'][0]['name'] == 'id'
    return {h['id_prefix'] + f'{x:07d}' for x in ids}, h['date']


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--src', required=True)
    ap.add_argument('--days', required=True)
    ap.add_argument('--out', required=True)
    a = ap.parse_args()
    files = sorted(glob.glob(os.path.join(a.src, 'actual_outcomes_*.csv*')))
    if not files:
        sys.exit('no actual_outcomes_*.csv files found')
    o = pd.concat([pd.read_csv(f, dtype={'flight_id': str}) for f in files], ignore_index=True)
    if not o.flight_id.is_unique:
        sys.exit('duplicate flight_id in outcomes')
    m = o.actual_arrival_delay_minutes
    if m.isna().any() or (m % 1 != 0).any() or m.min() < -32768 or m.max() > 32767:
        sys.exit('minutes missing, non-integer or out of int16 range')
    if not ((m >= 15).astype(int) == o.actual_delayed_15).all():
        sys.exit('actual_delayed_15 does not equal minutes >= 15')
    st = np.where(m > 0, 'Late', np.where(m < 0, 'Early', 'On time'))
    if not (st == o.actual_arrival_status).all():
        sys.exit('actual_arrival_status does not follow the sign of minutes')
    o = o.set_index('flight_id')

    os.makedirs(a.out, exist_ok=True)
    seen, report = set(), {'files': 0, 'flights': 0, 'delayed_15': 0}
    for dp in sorted(glob.glob(os.path.join(a.days, '*.txt'))):
        ids, date = day_ids(dp)
        missing = ids - set(o.index)
        if missing:
            sys.exit(f'{date}: {len(missing)} flights have no outcome')
        sub = o.loc[sorted(ids)]
        idn = np.array([int(i[6:]) for i in sub.index], dtype='<u4')
        mins = sub.actual_arrival_delay_minutes.to_numpy().astype('<i2')
        header = json.dumps({'format': 'FDRM-outcomes-v1', 'date': date, 'n': len(sub), 'id_prefix': sorted(ids)[0][:6],
                             'columns': [{'name': 'id', 'type': 'u32'}, {'name': 'arr_delay_min', 'type': 'i16'}]},
                            separators=(',', ':')).encode()
        header += b' ' * ((-len(header)) % 4)
        buf = io.BytesIO()
        buf.write(b'FDO1'); buf.write(struct.pack('<I', len(header))); buf.write(header)
        buf.write(idn.tobytes()); buf.write(mins.tobytes())
        gz = gzip.compress(buf.getvalue(), compresslevel=9, mtime=0)
        with open(os.path.join(a.out, f'{date}.txt'), 'wb') as fh:
            fh.write(base64.b64encode(gz))
        # round-trip check
        raw = gzip.decompress(gz)
        n = len(sub); off = 8 + len(header)
        if not (np.frombuffer(raw, '<u4', n, off) == idn).all() or not (np.frombuffer(raw, '<i2', n, off + 4 * n) == mins).all():
            sys.exit(f'{date}: round trip failed')
        seen |= ids
        report['files'] += 1; report['flights'] += n; report['delayed_15'] += int((mins >= 15).sum())
    extra = set(o.index) - seen
    if extra:
        sys.exit(f'{len(extra)} outcomes have no flight in the day files')
    print(json.dumps(report))


if __name__ == '__main__':
    main()
