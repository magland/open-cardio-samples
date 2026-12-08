// Load a record from open-cardio-samples with fetch(). Works in browsers (GitHub Pages sends
// Access-Control-Allow-Origin: *) and in Node 18+.
//
//   node examples/load_record.mjs                 # list records
//   node examples/load_record.mjs cebs-b001       # load one and print a summary

const BASE = (typeof process !== 'undefined' && process.env.OPEN_CARDIO_BASE) || 'https://magland.github.io/open-cardio-samples/';

export async function loadIndex() {
  const r = await fetch(BASE + 'index.json');
  if (!r.ok) throw new Error(`index.json: HTTP ${r.status}`);
  return r.json();
}

/** Returns { meta, channels: {name: Float32Array}, beats: [{sample, time_s, symbol}] } */
export async function loadRecord(id) {
  const index = await loadIndex();
  const entry = index.records.find(r => r.id === id);
  if (!entry) throw new Error(`unknown record ${id}`);
  const [meta, buf] = await Promise.all([
    fetch(BASE + entry.files.meta).then(r => r.json()),
    fetch(BASE + entry.files.i16).then(r => r.arrayBuffer()),
  ]);
  const dv = new DataView(buf), nch = meta.n_channels, n = meta.n_samples;
  const channels = {};
  meta.channels.forEach((c, i) => {
    const out = new Float32Array(n);
    for (let k = 0; k < n; k++) out[k] = dv.getInt16((k * nch + i) * 2, true) * c.scale;
    channels[c.name] = out;
  });
  let beats = [];
  if (entry.files.beats) {
    const text = await fetch(BASE + entry.files.beats).then(r => r.text());
    beats = text.trim().split('\n').slice(1).map(l => { const [s, t, sym] = l.split(','); return { sample: +s, time_s: +t, symbol: sym }; });
  }
  return { meta, channels, beats };
}

// CLI
if (typeof process !== 'undefined' && import.meta.url === `file://${process.argv[1]}`) {
  const id = process.argv[2];
  if (!id) {
    for (const r of (await loadIndex()).records) console.log(r.id.padEnd(18), `${r.fs} Hz`.padStart(8), `${r.duration_s} s`.padStart(9), r.channels.join(', '));
  } else {
    const { meta, channels, beats } = await loadRecord(id);
    console.log(meta.id, '-', meta.source.database, meta.source.record);
    for (const c of meta.channels) {
      const v = channels[c.name]; let lo = Infinity, hi = -Infinity; for (const x of v) { if (x < lo) lo = x; if (x > hi) hi = x; }
      console.log(' ', c.name.padEnd(8), `[${c.units}]`, 'min', lo.toFixed(3), 'max', hi.toFixed(3));
    }
    if (beats.length) console.log(` ${beats.length} beats, mean heart rate ${(60 * (beats.length - 1) / (beats.at(-1).time_s - beats[0].time_s)).toFixed(1)} bpm`);
  }
}
