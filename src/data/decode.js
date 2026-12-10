// Decoder for FDRM-day-v1 files produced by scripts/build_data.py.
// Pure functions: works in browsers and in Node (used by scripts/verify_js_decoder.mjs).

const SIZE = { u8: 1, i16: 2, u16: 2, u32: 4, f32: 4 };
const SENT = { u8: 255, i16: -32768, u16: 65535 };

/** Base64 text (as served from days/*.txt) -> ArrayBuffer. */
export function base64ToBuffer(text) {
  const bin = atob(text.trim());
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8.buffer;
}

export async function gunzipIfNeeded(buf) {
  const u8 = new Uint8Array(buf);
  // Some hosts transparently decompress (Content-Encoding); detect the raw magic first.
  if (u8[0] === 0x46 && u8[1] === 0x44 && u8[2] === 0x52 && u8[3] === 0x31) return buf; // "FDR1"
  if (u8[0] !== 0x1f || u8[1] !== 0x8b) throw new Error('Unrecognised data file (not FDR1 / gzip)');
  const ds = new DecompressionStream('gzip');
  const stream = new Blob([u8]).stream().pipeThrough(ds);
  return await new Response(stream).arrayBuffer();
}

function readColumns(buf) {
  const dv = new DataView(buf);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'FDR1') throw new Error('Bad magic');
  const hl = dv.getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl)));
  let off = 8 + hl;
  const n = header.n;
  const cols = {};
  for (const c of header.columns) {
    let arr;
    // copy into aligned typed arrays (offsets are 4-byte aligned by the builder)
    const bytes = buf.slice(off, off + n * SIZE[c.type]);
    if (c.type === 'u8') arr = new Uint8Array(bytes);
    else if (c.type === 'i16') arr = new Int16Array(bytes);
    else if (c.type === 'u16') arr = new Uint16Array(bytes);
    else if (c.type === 'u32') arr = new Uint32Array(bytes);
    else if (c.type === 'f32') arr = new Float32Array(bytes);
    cols[c.name] = { arr, type: c.type, scale: c.scale };
    off += n * SIZE[c.type];
    off += (4 - (off % 4)) % 4;
  }
  return { header, cols, n };
}

/** Shortest decimal string that round-trips to the same float32 (matches numpy unique repr, trim='0'). */
export function f32repr(v) {
  if (v === null || v === undefined || Number.isNaN(v)) return '';
  for (let p = 1; p <= 9; p++) {
    let s = v.toPrecision(p);
    // JS rounds exact ties half-up; numpy's repr rounds half-to-even. Detect an exact tie and match numpy.
    const exact = v.toPrecision(p + 40); // exact decimal expansion of the float
    const mant = exact.replace(/e.*$/, '').replace('-', '').replace('.', '').replace(/^0+/, '');
    const tail = mant.slice(p);
    if (/^50*$/.test(tail)) {
      const lastKept = Number(mant[p - 1]);
      if (lastKept % 2 === 0) {
        // toPrecision rounded up to an odd digit -> use truncated (even) value instead
        const truncated = parseFloat(mant.slice(0, p));
        const e = Math.floor(Math.log10(Math.abs(v)));
        s = (Math.sign(v) * truncated * Math.pow(10, e - p + 1)).toPrecision(p);
      }
    }
    if (Math.fround(parseFloat(s)) === v) {
      let t = String(parseFloat(s));
      if (t.includes('e')) t = parseFloat(s).toFixed(12).replace(/0+$/, '');
      if (!t.includes('.')) t += '.0';
      return t;
    }
  }
  return String(v);
}

const pad = (x) => String(x).padStart(2, '0');

/** Decode a day file into an array of flight records. meta = meta.json contents. */
export function decodeDay(buf, meta) {
  const { header, cols, n } = readColumns(buf);
  const EPOCH = Date.parse(meta.epoch_utc);
  const tzs = meta.tz;
  const offs = meta.tz_offsets;
  const carriers = Object.fromEntries(meta.airlines.map((a) => [a.code, a.name]));
  const scaled = (name, i) => {
    const c = cols[name];
    const v = c.arr[i];
    if (c.type in SENT && v === SENT[c.type]) return null;
    return v / c.scale;
  };
  const f = (name, i) => {
    const v = cols[name].arr[i];
    return Number.isNaN(v) ? null : v;
  };
  const localParts = (utcMin, tz) => {
    const d = new Date(EPOCH + (utcMin + offs[tz] * 60) * 60000);
    return {
      date: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
      hm: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`,
      hour: d.getUTCHours() + d.getUTCMinutes() / 60,
    };
  };
  const out = new Array(n);
  const C = (k) => cols[k].arr;
  const dateObj = new Date(header.date + 'T00:00:00Z');
  for (let i = 0; i < n; i++) {
    const al = meta.airlines[C('al')[i]].code;
    const fn = C('fn')[i];
    const o = meta.airports[C('o')[i]];
    const d = meta.airports[C('d')[i]];
    const dep = C('dep')[i];
    const dur = C('dur')[i];
    const dtz = tzs[C('dtz')[i]];
    const atz = tzs[C('atz')[i]];
    const fl = C('flags')[i];
    const ti = C('tail')[i];
    const dl = localParts(dep, dtz);
    const caLocal = localParts(dep + dur, atz);
    const sim = new Date(dateObj.getTime() - C('simoff')[i] * 86400000);
    out[i] = {
      id: header.id_prefix + String(C('id')[i]).padStart(7, '0'),
      code: `${al} ${fn}`,
      al,
      carrier: carriers[al],
      fn,
      tail: ti === 65535 ? null : header.tails[ti],
      o,
      d,
      date: header.date,
      simDate: sim.toISOString().slice(0, 10),
      depUtcMin: dep,
      dur,
      dtz,
      atz,
      depLocal: dl.hm,
      depHour: dl.hour,
      arrLocal: caLocal.hm,
      arrDate: caLocal.date,
      p: C('p')[i],
      prio: fl & 1,
      mon20: (fl >> 1) & 1,
      pred50: (fl >> 2) & 1,
      tier: fl & 1 ? 'priority' : (fl >> 1) & 1 ? 'monitor' : 'routine',
      rk: C('rk')[i],
      n: C('n')[i],
      pct: C('pct')[i],
      wx: {
        o: { t: scaled('ot', i), vis: scaled('ov', i), pr: scaled('opr', i), cc: scaled('oc', i), wc: scaled('owc', i), ws: scaled('ows', i), wg: scaled('owg', i) },
        d: { t: scaled('dt', i), vis: scaled('dv', i), pr: scaled('dpr', i), cc: scaled('dc', i), wc: scaled('dwc', i), ws: scaled('dws', i), wg: scaled('dwg', i) },
      },
      hr: f('hr', i), hn: scaled('hn', i),
      orr: f('orr', i), orn: scaled('orn', i),
      ofr: f('ofr', i), ofn: scaled('ofn', i),
    };
  }
  return out;
}

const isoUtc = (EPOCH, m) => new Date(EPOCH + m * 60000).toISOString().replace('T', ' ').slice(0, 19) + '+00:00';
const fmtNum = (v) => (v === null || v === undefined ? '' : Number.isInteger(v) ? v.toFixed(1) : String(Math.round(v * 10) / 10));

/** Rebuild original source CSV columns for a record (used by export + verification). */
export function toSourceRow(r, meta) {
  const EPOCH = Date.parse(meta.epoch_utc);
  const W = (k) => [
    ['temperature_2m', r.wx[k].t], ['visibility', r.wx[k].vis], ['precipitation', r.wx[k].pr],
    ['cloud_cover', r.wx[k].cc], ['weather_code', r.wx[k].wc], ['wind_speed_10m', r.wx[k].ws], ['wind_gusts_10m', r.wx[k].wg],
  ];
  const ow = Object.fromEntries(W('o')), dw = Object.fromEntries(W('d'));
  return {
    flight_id: r.id, flight_code: r.code, flight_number: String(r.fn), tail_number: r.tail ?? '',
    airline: r.al, carrier_name: r.carrier, origin: r.o, dest: r.d, route_display: `${r.o} → ${r.d}`,
    departure_date_local: r.date, simulation_date_local: r.simDate,
    departure_local_iso: `${r.date} ${r.depLocal} ${r.dtz}`,
    arrival_local_iso: `${r.arrDate} ${r.arrLocal} ${r.atz}`,
    prediction_cutoff_utc: isoUtc(EPOCH, r.depUtcMin - 1440),
    scheduled_departure_utc: isoUtc(EPOCH, r.depUtcMin),
    scheduled_arrival_utc: isoUtc(EPOCH, r.depUtcMin + r.dur),
    delay_probability: f32repr(r.p),
    predicted_delay_15m: r.pred50, priority_alert_top5: r.prio, monitor_alert_top20: r.mon20,
    operational_tier: r.tier, airline_day_risk_rank: r.rk, airline_day_eligible_flights: r.n,
    airline_day_risk_percentile: f32repr(r.pct),
    origin_temperature_2m: fmtNum(ow.temperature_2m), dest_temperature_2m: fmtNum(dw.temperature_2m),
    origin_visibility: fmtNum(ow.visibility), dest_visibility: fmtNum(dw.visibility),
    origin_precipitation: fmtNum(ow.precipitation), dest_precipitation: fmtNum(dw.precipitation),
    origin_cloud_cover: fmtNum(ow.cloud_cover), dest_cloud_cover: fmtNum(dw.cloud_cover),
    origin_weather_code: fmtNum(ow.weather_code), dest_weather_code: fmtNum(dw.weather_code),
    origin_wind_speed_10m: fmtNum(ow.wind_speed_10m), dest_wind_speed_10m: fmtNum(dw.wind_speed_10m),
    origin_wind_gusts_10m: fmtNum(ow.wind_gusts_10m), dest_wind_gusts_10m: fmtNum(dw.wind_gusts_10m),
    hist_route_30d_rate: f32repr(r.hr), hist_route_30d_count: fmtNum(r.hn),
    operator_route_rate_30d: f32repr(r.orr), operator_route_n_30d: fmtNum(r.orn),
    operator_flight_rate_14d: f32repr(r.ofr), operator_flight_n_14d: fmtNum(r.ofn),
  };
}

/** Decode an FDRM-outcomes-v1 file (after gunzip) into Map(flight_id -> signed arrival-delay minutes). */
export function decodeOutcomes(buf) {
  const dv = new DataView(buf);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'FDO1') throw new Error('Bad outcomes file');
  const hl = dv.getUint32(4, true);
  const h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl)));
  const off = 8 + hl;
  const ids = new Uint32Array(buf.slice(off, off + 4 * h.n));
  const mins = new Int16Array(buf.slice(off + 4 * h.n, off + 6 * h.n));
  const m = new Map();
  for (let i = 0; i < h.n; i++) m.set(h.id_prefix + String(ids[i]).padStart(7, '0'), mins[i]);
  return m;
}
