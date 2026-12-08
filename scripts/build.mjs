// Convert the PhysioNet records in raw/ into the published layout under records/ and write index.json.
// Usage: node scripts/build.mjs        (run scripts/fetch_raw.sh first)
// Pure Node (>=18), no dependencies.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(ROOT, 'raw');
const OUT = path.join(ROOT, 'records');
const BASE_URL = 'https://magland.github.io/open-cardio-samples/';
const VERSION = '1.0.0';

const PHYSIONET_CITATION = 'Goldberger, A., Amaral, L., Glass, L., Hausdorff, J., Ivanov, P. C., Mark, R., Mietus, J. E., Moody, G. B., Peng, C. K., & Stanley, H. E. (2000). PhysioBank, PhysioToolkit, and PhysioNet: Components of a new research resource for complex physiologic signals. Circulation, 101(23), e215–e220. https://doi.org/10.1161/01.CIR.101.23.e215';
const ODC_BY = { name: 'Open Data Commons Attribution License v1.0', id: 'ODC-By-1.0', url: 'https://opendatacommons.org/licenses/by/1-0/' };

const DATASETS = {
  cebsdb: {
    id: 'cebsdb',
    title: 'Combined measurement of ECG, Breathing and Seismocardiograms (CEBSDB)',
    version: '1.0.0',
    url: 'https://physionet.org/content/cebsdb/1.0.0/',
    doi: '10.13026/C2KW23',
    license: ODC_BY,
    citations: [
      'García-González, M. A., Argelagós-Palau, A., Fernández-Chimeno, M., & Ramos-Castro, J. (2013). A comparison of heartbeat detectors for the seismocardiogram. Computing in Cardiology 2013, 40, 461–464.',
      'García-González, M. A., Argelagós, A., Fernández-Chimeno, M., & Ramos-Castro, J. (2014). Combined measurement of ECG, Breathing and Seismocardiograms (version 1.0.0). PhysioNet. https://doi.org/10.13026/C2KW23',
      PHYSIONET_CITATION,
    ],
    description: 'Healthy volunteers lying awake and still on a bed. Simultaneous ECG (leads I and II), respiration from a thoracic piezoresistive band, and a seismocardiogram, all at 5 kHz. "b" records are the basal (resting) state.',
  },
  fantasia: {
    id: 'fantasia',
    title: 'Fantasia Database',
    version: '1.0.0',
    url: 'https://physionet.org/content/fantasia/1.0.0/',
    doi: '10.13026/C2RG61',
    license: ODC_BY,
    citations: [
      'Iyengar, N., Peng, C.-K., Morin, R., Goldberger, A. L., & Lipsitz, L. A. (1996). Age-related alterations in the fractal scaling of cardiac interbeat interval dynamics. American Journal of Physiology, 271(4), R1078–R1084.',
      PHYSIONET_CITATION,
    ],
    description: 'Rigorously screened healthy young (21–34 y) and elderly (68–85 y) adults resting supine for 120 minutes while watching the movie Fantasia. ECG and respiration at 250 Hz, with beat annotations.',
  },
  ptbdb: {
    id: 'ptbdb',
    title: 'PTB Diagnostic ECG Database',
    version: '1.0.0',
    url: 'https://physionet.org/content/ptbdb/1.0.0/',
    doi: '10.13026/C28C71',
    license: ODC_BY,
    citations: [
      'Bousseljot, R., Kreiseler, D., & Schnabel, A. (1995). Nutzung der EKG-Signaldatenbank CARDIODAT der PTB über das Internet. Biomedizinische Technik, 40(S1), 317.',
      PHYSIONET_CITATION,
    ],
    description: 'Conventional 12-lead ECGs (plus 3 Frank leads, not included here) at 1 kHz from the Physikalisch-Technische Bundesanstalt, Berlin. Includes 52 healthy controls.',
  },
};

// Which records to publish and how.
const RECORDS = [
  { id: 'cebs-b001', dataset: 'cebsdb', dir: 'cebsdb', rec: 'b001', ann: 'atr', fsOut: 500,
    channels: { I: ['ecg_i', 'ecg', 'ECG lead I'], II: ['ecg_ii', 'ecg', 'ECG lead II'], RESP: ['resp', 'resp', 'Respiration, thoracic piezoresistive band (uncalibrated)'] } },
  { id: 'cebs-b002', dataset: 'cebsdb', dir: 'cebsdb', rec: 'b002', detectBeats: 'i', fsOut: 500,
    beatNote: 'The b002.atr file distributed with CEBSDB does not line up with this record\'s ECG (its RR sequence does not match at any time lag), so it is not used.',
    channels: { I: ['ecg_i', 'ecg', 'ECG lead I'], II: ['ecg_ii', 'ecg', 'ECG lead II'], RESP: ['resp', 'resp', 'Respiration, thoracic piezoresistive band (uncalibrated)'] } },
  { id: 'fantasia-f1y01', dataset: 'fantasia', dir: 'fantasia', rec: 'f1y01', ann: 'ecg', start: 300, dur: 600,
    channels: { ECG: ['ecg', 'ecg', 'ECG (single lead)'], RESP: ['resp', 'resp', 'Respiration (uncalibrated)'] } },
  { id: 'fantasia-f1o01', dataset: 'fantasia', dir: 'fantasia', rec: 'f1o01', ann: 'ecg', start: 300, dur: 600,
    channels: { ECG: ['ecg', 'ecg', 'ECG (single lead)'], RESP: ['resp', 'resp', 'Respiration (uncalibrated)'] } },
  { id: 'ptb-s0306lre', dataset: 'ptbdb', dir: 'ptbdb', rec: 's0306lre', detectBeats: 'ii', origPath: 'patient104/s0306lre',
    channels: Object.fromEntries(['i','ii','iii','avr','avl','avf','v1','v2','v3','v4','v5','v6'].map(n => [n, ['ecg_' + n, 'ecg', 'ECG lead ' + ({ avr: 'aVR', avl: 'aVL', avf: 'aVF' }[n] || n.toUpperCase())]])) },
];

// ---------------- WFDB reading ----------------
function readHeader(file) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  const [name, nsig, fs0, nsamp] = lines[0].trim().split(/\s+/);
  const sigs = [];
  for (let i = 1; i <= +nsig; i++) {
    const p = lines[i].trim().split(/\s+/);
    // gain field: "gain[(baseline)][/units]"
    const m = /^([-\d.eE+]+)(?:\(([-\d]+)\))?(?:\/(\S+))?$/.exec(p[2]);
    const adczero = p[4] !== undefined ? +p[4] : 0;
    sigs.push({ file: p[0], format: +p[1], gain: +m[1] || 200, baseline: m[2] !== undefined ? +m[2] : adczero, units: m[3] || 'mV', name: p.slice(8).join(' ') });
  }
  const comments = lines.filter(l => l.startsWith('#')).map(l => l.replace(/^#\s*/, '').trim()).filter(Boolean);
  return { name, fs: +fs0, n: +nsamp, sigs, comments };
}
function readSignals(dir, hdr) {
  const byFile = {};
  hdr.sigs.forEach((s, i) => { (byFile[s.file] ||= []).push(i); });
  const out = new Array(hdr.sigs.length);
  for (const [file, idx] of Object.entries(byFile)) {
    if (!fs.existsSync(path.join(dir, file))) continue; // e.g. PTB .xyz (Frank leads) is not downloaded
    const buf = fs.readFileSync(path.join(dir, file));
    const nch = idx.length;
    for (const i of idx) if (hdr.sigs[i].format !== 16) throw new Error('only format 16 supported: ' + file);
    const n = Math.min(hdr.n, Math.floor(buf.length / (2 * nch)));
    idx.forEach((si, c) => {
      const a = new Int32Array(n);
      for (let k = 0; k < n; k++) a[k] = buf.readInt16LE((k * nch + c) * 2);
      out[si] = a;
    });
  }
  return out;
}
const ANN_SYMBOL = { 1: 'N', 2: 'L', 3: 'R', 4: 'a', 5: 'V', 6: 'F', 7: 'J', 8: 'A', 9: 'S', 10: 'E', 11: 'j', 12: '/', 13: 'Q', 14: '~', 16: '|', 18: 's', 19: 'T', 20: '*', 21: 'D', 22: '"', 23: '=', 24: 'p', 25: 'B', 26: '^', 27: 't', 28: '+', 29: 'u', 30: '?', 31: '!', 32: '[', 33: ']', 34: 'e', 35: 'n', 36: '@', 37: 'x', 38: 'f', 39: '(', 40: ')', 41: 'r' };
function readAnnotations(file) {
  const b = fs.readFileSync(file);
  const anns = [];
  let t = 0, chan = 0, num = 0, i = 0;
  while (i + 1 < b.length) {
    const w = b.readUInt16LE(i); i += 2;
    const A = w >> 10, I = w & 0x3ff;
    if (A === 0 && I === 0) break;
    if (A === 59) { // SKIP: next 4 bytes, PDP-11 long (high word first)
      const hi = b.readInt16LE(i), lo = b.readUInt16LE(i + 2); i += 4; t += hi * 65536 + lo;
    } else if (A === 60) num = I;
    else if (A === 61) { /* SUB */ }
    else if (A === 62) { chan = I; if (anns.length) anns[anns.length - 1].chan = chan; }
    else if (A === 63) { const s = b.subarray(i, i + I).toString('latin1').replace(/\0+$/, ''); if (anns.length) anns[anns.length - 1].aux = s; i += I + (I & 1); }
    else { t += I; anns.push({ sample: t, code: A, symbol: ANN_SYMBOL[A] || String(A), chan, num }); }
  }
  return anns;
}

// ---------------- DSP ----------------
function firLowpass(cutoffHz, fs, taps) {
  const h = new Float64Array(taps), M = taps - 1, fc = cutoffHz / fs;
  let sum = 0;
  for (let n = 0; n < taps; n++) {
    const x = n - M / 2;
    const sinc = x === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * x) / (Math.PI * x);
    const w = 0.42 - 0.5 * Math.cos(2 * Math.PI * n / M) + 0.08 * Math.cos(4 * Math.PI * n / M); // Blackman
    h[n] = sinc * w; sum += h[n];
  }
  for (let n = 0; n < taps; n++) h[n] /= sum;
  return h;
}
function decimate(x, factor, h) { // zero-phase FIR (symmetric kernel, centered), evaluated only at kept samples
  const half = (h.length - 1) / 2, nOut = Math.floor(x.length / factor), y = new Float64Array(nOut);
  for (let k = 0; k < nOut; k++) {
    const c = k * factor; let acc = 0;
    for (let j = 0; j < h.length; j++) { let idx = c + j - half; if (idx < 0) idx = -idx; else if (idx >= x.length) idx = 2 * x.length - 2 - idx; acc += h[j] * x[idx]; }
    y[k] = acc;
  }
  return y;
}
// Simple Pan–Tompkins-style R-peak detector (used only for PTB, which ships without beat annotations)
function detectR(xmv, fs) {
  const N = xmv.length;
  const bq = (x, type, f) => { const w = 2 * Math.PI * f / fs, c = Math.cos(w), al = Math.sin(w) / Math.SQRT2, a0 = 1 + al;
    const b = (type === 'lp' ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : [(1 + c) / 2, -(1 + c), (1 + c) / 2]).map(v => v / a0), a1 = -2 * c / a0, a2 = (1 - al) / a0;
    const run = s => { const y = new Float64Array(s.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < s.length; i++) { const v = b[0] * s[i] + b[1] * x1 + b[2] * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = s[i]; y2 = y1; y1 = v; y[i] = v; } return y; };
    return run(run(x).reverse()).reverse(); };
  const clean = bq(bq(Float64Array.from(xmv), 'hp', 0.5), 'lp', 40);
  const bp = bq(bq(clean, 'hp', 5), 'lp', 15);
  const sq = new Float64Array(N);
  for (let i = 2; i < N - 2; i++) { const d = (2 * bp[i + 1] + bp[i + 2] - bp[i - 2] - 2 * bp[i - 1]) / 8; sq[i] = d * d; }
  const W = Math.round(0.15 * fs), mwi = new Float64Array(N); let acc = 0;
  for (let i = 0; i < N; i++) { acc += sq[i]; if (i >= W) acc -= sq[i - W]; mwi[i] = acc / W; }
  const thr = Float64Array.from(mwi).sort()[Math.floor(0.98 * N)] * 0.3, refr = Math.round(0.25 * fs), peaks = [];
  for (let i = 0; i < N;) {
    if (mwi[i] > thr) { let j = i; while (j < N && mwi[j] > thr) j++;
      let best = Math.max(0, i - W); for (let k = Math.max(0, i - W); k < j; k++) if (Math.abs(clean[k]) > Math.abs(clean[best])) best = k;
      if (!peaks.length || best - peaks[peaks.length - 1] > refr) peaks.push(best); i = j + 1; }
    else i++;
  }
  return peaks;
}

// ---------------- build ----------------
fs.mkdirSync(OUT, { recursive: true });
const index = {
  name: 'open-cardio-samples', version: VERSION, generated: new Date().toISOString().slice(0, 10), base_url: BASE_URL,
  description: 'Small, ready-to-load samples of open ECG and breathing recordings from healthy adults, converted from PhysioNet databases.',
  formats: {
    'meta.json': 'Record metadata: sampling rate, channels with units and int16 scale factors, provenance, license, citations.',
    'signals.csv': 'Header row then one row per sample: time_s followed by one column per channel in physical units.',
    'signals.i16': 'Raw little-endian int16, interleaved by sample (frame = one value per channel, in channel order). physical = int16 * channel.scale.',
    'beats.csv': 'Beat annotations: sample (0-based, at the record sampling rate), time_s, symbol (WFDB/MIT code; N = normal), source.',
  },
  datasets: DATASETS, records: [],
};

for (const cfg of RECORDS) {
  const dir = path.join(RAW, cfg.dir);
  const hdr = readHeader(path.join(dir, cfg.rec + '.hea'));
  const raw = readSignals(dir, hdr);
  const fsIn = hdr.fs, fsOut = cfg.fsOut || fsIn, factor = Math.round(fsIn / fsOut);
  if (fsIn / factor !== fsOut) throw new Error('non-integer decimation');
  const s0 = Math.round((cfg.start || 0) * fsIn);
  const s1 = cfg.dur ? Math.min(hdr.n, s0 + Math.round(cfg.dur * fsIn)) : hdr.n;
  const h = factor > 1 ? firLowpass(0.36 * fsOut, fsIn, 801) : null; // cutoff 180 Hz for 500 Hz output

  const chans = [];
  for (const [srcName, [name, kind, description]] of Object.entries(cfg.channels)) {
    const si = hdr.sigs.findIndex(s => s.name === srcName);
    if (si < 0) throw new Error(`${cfg.rec}: no signal ${srcName}`);
    const s = hdr.sigs[si], seg = raw[si].subarray(s0, s1);
    let ints, scale;
    if (factor === 1) { // lossless: keep ADC counts relative to baseline
      ints = new Int16Array(seg.length); for (let k = 0; k < seg.length; k++) ints[k] = seg[k] - s.baseline;
      scale = 1 / s.gain;
    } else {
      const phys = new Float64Array(seg.length); for (let k = 0; k < seg.length; k++) phys[k] = (seg[k] - s.baseline) / s.gain;
      const y = decimate(phys, factor, h);
      let mx = 1e-12; for (const v of y) mx = Math.max(mx, Math.abs(v));
      scale = Number((mx / 30000).toPrecision(3));
      ints = new Int16Array(y.length); for (let k = 0; k < y.length; k++) ints[k] = Math.round(y[k] / scale);
    }
    // respiration channels are uncalibrated even where the header says mV
    chans.push({ name, kind, description, units: kind === 'resp' ? 'a.u.' : s.units, source_units: s.units, scale, source_signal: srcName, source_gain: s.gain, source_baseline: s.baseline, ints });
  }
  const n = chans[0].ints.length, nch = chans.length;

  // beats
  let beats = [], beatSource = null;
  if (cfg.ann) {
    const anns = readAnnotations(path.join(dir, cfg.rec + '.' + cfg.ann));
    const chanCounts = {}; for (const a of anns) chanCounts[a.chan] = (chanCounts[a.chan] || 0) + 1;
    // CEBS marks each beat twice: channel 0 sits on the lead-I R peak, channel 1 about 14 ms later. Keep channel 0.
    const keepChan = Math.min(...Object.keys(chanCounts).map(Number));
    beats = anns.filter(a => a.chan === keepChan && a.sample >= s0 && a.sample < s1)
      .map(a => ({ sample: Math.round((a.sample - s0) / factor), symbol: a.symbol }));
    beatSource = `reference annotations from ${cfg.rec}.${cfg.ann}` + (Object.keys(chanCounts).length > 1 ? ` (annotation channel ${keepChan}; per-channel counts ${JSON.stringify(chanCounts)})` : '');
  } else if (cfg.detectBeats) {
    const c = chans.find(c => c.name === 'ecg_' + cfg.detectBeats);
    const mv = Float64Array.from(c.ints, v => v * c.scale);
    beats = detectR(mv, fsOut).map(p => ({ sample: p, symbol: 'N' }));
    beatSource = `automatic R-peak detection on lead ${cfg.detectBeats.toUpperCase()} (Pan–Tompkins-style, scripts/build.mjs); not reviewed by a cardiologist` + (cfg.beatNote ? '. ' + cfg.beatNote : '');
  }

  // QC: do the beat marks sit at a consistent place on the ECG? (largest deflection within ±80 ms)
  let alignment = null;
  if (beats.length) {
    const c = chans.find(c => c.kind === 'ecg'), W = Math.round(0.08 * fsOut), offs = [];
    for (const { sample: s } of beats) {
      if (s - W < 0 || s + W >= c.ints.length) continue;
      let base = 0; for (let k = s - W; k <= s + W; k++) base += c.ints[k]; base /= 2 * W + 1;
      let bi = s; for (let k = s - W; k <= s + W; k++) if (Math.abs(c.ints[k] - base) > Math.abs(c.ints[bi] - base)) bi = k;
      offs.push((bi - s) / fsOut * 1000);
    }
    offs.sort((p, q) => p - q);
    const med = offs[offs.length >> 1];
    alignment = { lead: c.name, median_offset_ms: med, pct_within_10ms: Math.round(100 * offs.filter(o => Math.abs(o - med) <= 10).length / offs.length) };
    if (alignment.pct_within_10ms < 90) console.warn(`WARNING ${cfg.id}: beat marks poorly aligned`, alignment);
  }

  // write files
  const rdir = path.join(OUT, cfg.id); fs.mkdirSync(rdir, { recursive: true });
  const inter = new Int16Array(n * nch);
  for (let k = 0; k < n; k++) for (let c = 0; c < nch; c++) inter[k * nch + c] = chans[c].ints[k];
  fs.writeFileSync(path.join(rdir, 'signals.i16'), Buffer.from(inter.buffer));

  const dec = chans.map(c => Math.min(6, Math.max(0, Math.ceil(-Math.log10(c.scale)))));
  const tdec = fsOut >= 1000 ? 3 : 4;
  const rows = ['time_s,' + chans.map(c => c.name).join(',')];
  for (let k = 0; k < n; k++) {
    let line = (k / fsOut).toFixed(tdec);
    for (let c = 0; c < nch; c++) line += ',' + (chans[c].ints[k] * chans[c].scale).toFixed(dec[c]);
    rows.push(line);
  }
  fs.writeFileSync(path.join(rdir, 'signals.csv'), rows.join('\n') + '\n');

  if (beats.length) {
    fs.writeFileSync(path.join(rdir, 'beats.csv'), 'sample,time_s,symbol\n' + beats.map(b => `${b.sample},${(b.sample / fsOut).toFixed(4)},${b.symbol}`).join('\n') + '\n');
  }

  // summary stats from beats
  const normal = beats.filter(b => b.symbol === 'N').map(b => b.sample / fsOut);
  const rr = normal.slice(1).map((t, k) => t - normal[k]).filter(v => v > 0.3 && v < 2);
  const mean = rr.reduce((a, b) => a + b, 0) / (rr.length || 1);
  const stats = rr.length ? { beats: beats.length, mean_hr_bpm: +(60 / mean).toFixed(1), mean_rr_ms: +(mean * 1000).toFixed(0),
    sdnn_ms: +(Math.sqrt(rr.reduce((a, b) => a + (b - mean) ** 2, 0) / rr.length) * 1000).toFixed(0) } : null;

  const subject = {};
  for (const cm of hdr.comments) {
    let m;
    if ((m = /Age:\s*(\d+)\s*Sex:\s*(\w)/i.exec(cm))) { subject.age = +m[1]; subject.sex = m[2]; }
    if ((m = /^age:\s*(\d+)/i.exec(cm))) subject.age = +m[1];
    if ((m = /^sex:\s*(\w+)/i.exec(cm))) subject.sex = m[1][0].toUpperCase();
    if ((m = /Reason for admission:\s*(.+)/i.exec(cm))) subject.diagnosis = m[1];
    if ((m = /^Baseline for subject (\d+)/i.exec(cm))) { subject.subject = +m[1]; subject.condition = 'basal (resting, before music)'; }
  }
  if (cfg.dataset === 'fantasia') subject.condition = 'supine rest, watching Fantasia';
  if (cfg.dataset === 'fantasia') subject.group = cfg.rec.includes('y') ? 'young (21–34 y)' : 'elderly (68–85 y)';

  // small preview for the landing page: 8 s of ECG at 125 Hz, 60 s of respiration at 10 Hz
  const avgDown = (c, t0, dur, fsP) => {
    const step = fsOut / fsP, out = [];
    for (let k = 0; k < dur * fsP; k++) {
      const a = Math.round(t0 * fsOut + k * step), b = Math.round(t0 * fsOut + (k + 1) * step);
      if (b > n) break;
      let s = 0; for (let j = a; j < b; j++) s += c.ints[j]; out.push(+(s / (b - a) * c.scale).toFixed(4));
    }
    return out;
  };
  const ecgC = chans.find(c => c.name === 'ecg_ii') || chans.find(c => c.kind === 'ecg');
  const respC = chans.find(c => c.kind === 'resp');
  const preview = { ecg: { channel: ecgC.name, units: ecgC.units, t0: 2, fs: 125, values: avgDown(ecgC, 2, 8, 125) },
    beats: beats.map(b => b.sample / fsOut).filter(t => t >= 2 && t < 10).map(t => +(t - 2).toFixed(3)) };
  if (respC) preview.resp = { channel: respC.name, units: respC.units, t0: 0, fs: 10, values: avgDown(respC, 0, 60, 10) };
  fs.writeFileSync(path.join(rdir, 'preview.json'), JSON.stringify(preview));

  const files = { meta: 'meta.json', csv: 'signals.csv', i16: 'signals.i16', ...(beats.length ? { beats: 'beats.csv' } : {}), preview: 'preview.json' };
  const ds = DATASETS[cfg.dataset];
  const meta = {
    id: cfg.id, dataset: cfg.dataset, fs: fsOut, n_samples: n, duration_s: +(n / fsOut).toFixed(3), n_channels: nch,
    channels: chans.map(c => ({ name: c.name, kind: c.kind, description: c.description, units: c.units, scale: c.scale, source_signal: c.source_signal, source_units: c.source_units })),
    subject, beats: beats.length ? { count: beats.length, source: beatSource, alignment_check: alignment } : null, stats,
    binary: { file: 'signals.i16', dtype: 'int16', byte_order: 'little', layout: 'interleaved [n_samples][n_channels]', physical: 'int16 * channels[i].scale' },
    files,
    source: {
      database: ds.title, url: ds.url, doi: ds.doi, record: cfg.origPath || cfg.rec,
      record_url: ds.url.replace('/content/', '/files/') + (cfg.origPath || cfg.rec) + '.hea',
      original_fs: fsIn, original_samples: hdr.n,
      segment_start_s: +(s0 / fsIn).toFixed(3), segment_end_s: +(s1 / fsIn).toFixed(3),
      processing: factor > 1
        ? `Segment [${(s0 / fsIn).toFixed(1)}, ${(s1 / fsIn).toFixed(1)}] s; zero-phase 801-tap Blackman-windowed-sinc low-pass at ${(0.36 * fsOut).toFixed(0)} Hz, decimated ${fsIn}→${fsOut} Hz; requantized to int16. No other filtering.`
        : `Segment [${(s0 / fsIn).toFixed(1)}, ${(s1 / fsIn).toFixed(1)}] s; samples are the original ADC values minus baseline (lossless). No filtering.`,
      header_comments: hdr.comments.slice(0, 6),
    },
    license: ds.license, citations: ds.citations,
  };
  fs.writeFileSync(path.join(rdir, 'meta.json'), JSON.stringify(meta, null, 2) + '\n');

  const bytes = Object.fromEntries(Object.entries(files).map(([k, f]) => [k, fs.statSync(path.join(rdir, f)).size]));
  const sha256 = Object.fromEntries(Object.entries(files).map(([k, f]) => [k, crypto.createHash('sha256').update(fs.readFileSync(path.join(rdir, f))).digest('hex')]));
  index.records.push({
    id: cfg.id, dataset: cfg.dataset, title: `${ds.title.split(' (')[0]} · ${cfg.origPath || cfg.rec}`,
    kinds: [...new Set(chans.map(c => c.kind))], fs: fsOut, duration_s: meta.duration_s, n_samples: n,
    channels: chans.map(c => c.name), subject, stats,
    meta_url: BASE_URL + 'records/' + cfg.id + '/meta.json',
    files: Object.fromEntries(Object.entries(files).map(([k, f]) => [k, `records/${cfg.id}/${f}`])), bytes, sha256,
  });
  console.log(cfg.id, `${fsIn}→${fsOut} Hz`, n, 'samples', nch, 'ch', beats.length, 'beats', stats ? `HR ${stats.mean_hr_bpm}` : '', beatSource || '');
}
fs.writeFileSync(path.join(ROOT, 'index.json'), JSON.stringify(index, null, 2) + '\n');
console.log('wrote index.json with', index.records.length, 'records');
