#!/bin/sh
# Download the Higgsfield results listed in jobs.tsv (name <tab> url) into assets/audio/raw/.
cd "$(dirname "$0")/../.." || exit 1
while IFS="$(printf '\t')" read -r name url; do
  [ -z "$name" ] && continue
  out="assets/audio/raw/$name.mp3"
  [ -s "$out" ] && continue
  curl -sS --fail --retry 3 -o "$out" "$url" && echo "got $name" || echo "FAILED $name"
done < tools/audio/jobs.tsv
