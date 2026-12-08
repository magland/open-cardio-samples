#!/bin/sh
# Download the original PhysioNet records used to build this repo into raw/ (git-ignored).
# Usage: sh scripts/fetch_raw.sh
set -eu
cd "$(dirname "$0")/.."
BASE=https://physionet.org/files

get() { # db/version, path-in-db, out-dir
  mkdir -p "raw/$3"
  out="raw/$3/$(basename "$2")"
  if [ ! -s "$out" ]; then
    echo "fetch $1/$2"
    curl -sSfL -o "$out" "$BASE/$1/$2"
  fi
}

for r in b001 b002; do
  for e in hea dat atr; do get cebsdb/1.0.0 "$r.$e" cebsdb; done
done
for r in f1y01 f1o01; do
  for e in hea dat ecg; do get fantasia/1.0.0 "$r.$e" fantasia; done
done
for e in hea dat; do get ptbdb/1.0.0 "patient104/s0306lre.$e" ptbdb; done

ls -l raw/*
