"""Load a record from open-cardio-samples using only the Python standard library.

    python examples/load_record.py                 # list records
    python examples/load_record.py fantasia-f1y01  # load one and print a summary

With NumPy installed, the same binary loads in one line:
    x = np.frombuffer(raw, dtype="<i2").reshape(-1, meta["n_channels"]) * [c["scale"] for c in meta["channels"]]
"""
import array
import hashlib
import json
import os
import sys
import urllib.request

BASE = os.environ.get("OPEN_CARDIO_BASE", "https://magland.github.io/open-cardio-samples/")


def fetch(path):
    with urllib.request.urlopen(BASE + path) as r:
        return r.read()


def load_index():
    return json.loads(fetch("index.json"))


def load_record(record_id, verify=True):
    """Return (meta, channels, beats).

    channels: dict name -> list of floats in physical units (meta["channels"][i]["units"])
    beats:    list of (sample, time_s, symbol), or [] if the record has none
    """
    index = load_index()
    entry = next(r for r in index["records"] if r["id"] == record_id)
    meta = json.loads(fetch(entry["files"]["meta"]))

    raw = fetch(entry["files"]["i16"])
    if verify and hashlib.sha256(raw).hexdigest() != entry["sha256"]["i16"]:
        raise ValueError("checksum mismatch for " + entry["files"]["i16"])
    a = array.array("h")
    a.frombytes(raw)
    if sys.byteorder == "big":
        a.byteswap()  # file is little-endian

    n_ch = meta["n_channels"]
    channels = {}
    for i, ch in enumerate(meta["channels"]):
        s = ch["scale"]
        channels[ch["name"]] = [v * s for v in a[i::n_ch]]

    beats = []
    if "beats" in entry["files"]:
        lines = fetch(entry["files"]["beats"]).decode().strip().splitlines()[1:]
        for line in lines:
            sample, t, sym = line.split(",")
            beats.append((int(sample), float(t), sym))
    return meta, channels, beats


if __name__ == "__main__":
    if len(sys.argv) < 2:
        for r in load_index()["records"]:
            print(f'{r["id"]:18s} {r["fs"]:5d} Hz {r["duration_s"]:7.1f} s  {", ".join(r["channels"])}')
        sys.exit(0)
    meta, ch, beats = load_record(sys.argv[1])
    print(meta["id"], "-", meta["source"]["database"], meta["source"]["record"])
    print(f'{meta["fs"]} Hz, {meta["n_samples"]} samples, {meta["duration_s"]} s')
    for c in meta["channels"]:
        v = ch[c["name"]]
        print(f'  {c["name"]:8s} [{c["units"]}]  min {min(v):9.3f}  max {max(v):9.3f}')
    if beats:
        rr = [b[1] - a[1] for a, b in zip(beats, beats[1:])]
        print(f"  {len(beats)} beats, mean heart rate {60 * len(rr) / sum(rr):.1f} bpm")
