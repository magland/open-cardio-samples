# open-cardio-samples

Small, ready-to-load samples of **open ECG and breathing recordings from healthy adults**, converted from PhysioNet databases and served as static files from GitHub Pages so that scripts, notebooks, demos and services can pull them down directly.

- Browse: **https://magland.github.io/open-cardio-samples/**
- Machine-readable index: **https://magland.github.io/open-cardio-samples/index.json**

Every file is served with `Access-Control-Allow-Origin: *`, so browser apps can `fetch()` them too.

## Records

| id | source | channels | rate | length | beats |
|---|---|---|---|---|---|
| `cebs-b001` | CEBSDB b001, subject 1, resting | ECG I, ECG II, respiration | 500 Hz | 272 s | 298 (reference) |
| `cebs-b002` | CEBSDB b002, subject 2, resting | ECG I, ECG II, respiration | 500 Hz | 300 s | 308 (auto-detected¹) |
| `fantasia-f1y01` | Fantasia f1y01, F 23 y, supine rest | ECG, respiration | 250 Hz | 600 s | 776 (reference) |
| `fantasia-f1o01` | Fantasia f1o01, F 77 y, supine rest | ECG, respiration | 250 Hz | 600 s | 608 (reference) |
| `ptb-s0306lre` | PTB patient104/s0306lre, M 58 y, healthy control | 12-lead ECG | 1000 Hz | 115 s | 119 (auto-detected) |

¹ The `b002.atr` annotations shipped with CEBSDB do not match that record's ECG, so beats come from this repo's detector. Every record's `meta.json` has an `alignment_check` that confirms the beat marks sit on the R peaks.

## Files

```
index.json                      # list of records + datasets, sizes, sha256 checksums
records/<id>/meta.json          # sampling rate, channels, units, scale factors, provenance, license, citations
records/<id>/signals.csv        # time_s,<channel>,<channel>,...   physical units
records/<id>/signals.i16        # int16 little-endian, interleaved [n_samples][n_channels]
records/<id>/beats.csv          # sample,time_s,symbol            (sample is 0-based at the record's rate)
```

**Binary format.** `signals.i16` is a flat array of little-endian signed 16-bit integers, one frame per time sample with one value per channel in the order of `meta.channels`. Convert to physical units with `value = int16 * meta.channels[i].scale`. Sample `k` is at `k / meta.fs` seconds.

**Units.** ECG channels are in mV. Respiration channels are uncalibrated (`a.u.`): use them for timing, rate and relative depth, not absolute volume.

**Processing.** Fantasia and PTB samples are the original ADC values minus the baseline. They are lossless and unfiltered, so expect DC offsets and baseline wander. CEBS was low-pass filtered at 180 Hz and decimated from 5 kHz to 500 Hz. Each record's `meta.json` says what was done and which segment of the original recording it covers.

## Loading

### Python (NumPy)

```python
import json, urllib.request
import numpy as np

BASE = "https://magland.github.io/open-cardio-samples/"
rid = "fantasia-f1y01"
get = lambda p: urllib.request.urlopen(BASE + p).read()

meta = json.loads(get(f"records/{rid}/meta.json"))
x = np.frombuffer(get(f"records/{rid}/signals.i16"), dtype="<i2").reshape(-1, meta["n_channels"])
x = x * np.array([c["scale"] for c in meta["channels"]])        # (n_samples, n_channels), physical units
t = np.arange(len(x)) / meta["fs"]
ecg, resp = x[:, 0], x[:, 1]                                     # channel order = meta["channels"]
```

Or with pandas: `pd.read_csv(BASE + "records/fantasia-f1y01/signals.csv")`.

A standard-library-only loader with checksum verification is in [`examples/load_record.py`](examples/load_record.py).

### JavaScript (browser or Node 18+)

```js
const BASE = 'https://magland.github.io/open-cardio-samples/';
const id = 'cebs-b001';
const meta = await (await fetch(`${BASE}records/${id}/meta.json`)).json();
const dv = new DataView(await (await fetch(`${BASE}records/${id}/signals.i16`)).arrayBuffer());
const ch = (name) => {
  const i = meta.channels.findIndex(c => c.name === name), n = meta.n_samples, nch = meta.n_channels;
  return Float32Array.from({ length: n }, (_, k) => dv.getInt16((k * nch + i) * 2, true) * meta.channels[i].scale);
};
const ecg = ch('ecg_ii'), resp = ch('resp');
```

See [`examples/load_record.mjs`](examples/load_record.mjs) for a complete loader.

### R

```r
base <- "https://magland.github.io/open-cardio-samples/"
x <- read.csv(paste0(base, "records/fantasia-f1o01/signals.csv"))
beats <- read.csv(paste0(base, "records/fantasia-f1o01/beats.csv"))
```

### Shell

```sh
curl -sO https://magland.github.io/open-cardio-samples/index.json
curl -sO https://magland.github.io/open-cardio-samples/records/cebs-b001/signals.csv
```

Pin a version by using raw files from a tagged commit instead of Pages, for example `https://raw.githubusercontent.com/magland/open-cardio-samples/v1.0.0/index.json`.

## Rebuilding

```sh
sh scripts/fetch_raw.sh     # downloads the original records from physionet.org into raw/ (git-ignored)
node scripts/build.mjs      # regenerates records/ and index.json (Node 18+, no dependencies)
```

To add a record, add an entry to `RECORDS` in `scripts/build.mjs` (and its files to `fetch_raw.sh`).

## License and citation

The **data** are redistributed under the [Open Data Commons Attribution License v1.0](https://opendatacommons.org/licenses/by/1-0/), the license of all three source databases. If you use them, cite the original publication and the PhysioNet dataset for each record you use. The citations are listed in [DATA-LICENSE.md](DATA-LICENSE.md) and in every `meta.json`:

- **CEBSDB:** García-González M.A. et al., *A comparison of heartbeat detectors for the seismocardiogram*, Computing in Cardiology 2013. Dataset DOI: [10.13026/C2KW23](https://doi.org/10.13026/C2KW23)
- **Fantasia:** Iyengar N. et al., *Age-related alterations in the fractal scaling of cardiac interbeat interval dynamics*, Am J Physiol 1996. Dataset DOI: [10.13026/C2RG61](https://doi.org/10.13026/C2RG61)
- **PTB:** Bousseljot R. et al., *Nutzung der EKG-Signaldatenbank CARDIODAT der PTB über das Internet*, Biomed Tech 1995. Dataset DOI: [10.13026/C28C71](https://doi.org/10.13026/C28C71)
- **PhysioNet:** Goldberger A. et al., *PhysioBank, PhysioToolkit, and PhysioNet*, Circulation 2000. [10.1161/01.CIR.101.23.e215](https://doi.org/10.1161/01.CIR.101.23.e215)

The **code** in `scripts/` and `examples/` is MIT licensed ([LICENSE](LICENSE)).

These recordings are for research, teaching and software testing, not for clinical use.
