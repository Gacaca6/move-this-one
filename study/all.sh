#!/bin/sh
# Downloads Purdue's exam data from UniTime (not ours to share, so not in this repository) and runs the whole study.
set -e
cd "$(dirname "$0")"
if [ ! -f data/pu-exam-fal12.xml ]; then mkdir -p data; curl -sSL https://www.unitime.org/data/pu-exam-mista13.zip -o data/all.zip; (cd data && unzip -qo all.zip && rm all.zip); fi
rm -rf results
printf '%s\n' fal08 spr09 fal09 spr10 fal10 spr11 fal11 spr12 fal12 | xargs -P 3 -I{} node study.ts {} > log.txt
cut -c1-20 log.txt; rm log.txt
node summary.ts
printf '%s\n' fal08 spr09 fal09 spr10 fal10 spr11 fal11 spr12 fal12 | xargs -P 3 -I{} node survey.ts {}
node survey-summary.ts
