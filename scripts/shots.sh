#!/bin/sh
# Screenshot every surface (scripts/surfaces.txt) in every theme and mode, 4 at a time.
# Usage: scripts/shots.sh <pass> [--only id,id] [--base http://localhost:4173]
# Needs a running build (npm run build && npx vite preview). Output: .impeccable/shots/pass-<pass>/<id>/<theme>-<mode>/<WxH>.png;
# failed surfaces are listed in pass-<pass>/failures.txt. Then: node scripts/contact-sheet.mjs <pass>
set -eu
cd "$(dirname "$0")/.."
PASS=${1:?usage: shots.sh <pass> [--only id,id] [--base url]}
shift
BASE=http://localhost:4173
ONLY=
while [ $# -gt 0 ]; do
  case $1 in
    --only) ONLY=$2; shift 2 ;;
    --base) BASE=$2; shift 2 ;;
    *) echo "unknown option $1" >&2; exit 2 ;;
  esac
done
OUT=.impeccable/shots/pass-$PASS
mkdir -p "$OUT"
: > "$OUT/failures.txt"

# one job per line: id|theme|mode|viewports
grep -v '^#' scripts/surfaces.txt | while read -r id vp _; do
  [ -n "$id" ] || continue
  if [ -n "$ONLY" ]; then case ",$ONLY," in *",$id,"*) ;; *) continue ;; esac; fi
  case $vp in mobile) size=390x844 ;; *) size=1440x900,390x844 ;; esac
  for t in catalog-number index-grid construction-grid terminal-yellow; do
    for m in light dark; do echo "$id|$t|$m|$size"; done
  done
done > "$OUT/jobs.txt"

export BASE OUT
xargs -P 4 -I{} sh -c '
  IFS="|" read -r id t m size <<EOF
{}
EOF
  dir="$OUT/$id/$t-$m"
  if ! msg=$(node scripts/shots.mjs "$BASE/?demo=1&theme=$t&mode=$m&surface=$id" --viewport "$size" --out "$dir" 2>&1); then
    echo "$id $t-$m: $msg" >> "$OUT/failures.txt"
  fi
' < "$OUT/jobs.txt"
echo "$(wc -l < "$OUT/jobs.txt") jobs, $(wc -l < "$OUT/failures.txt") failed. Failures: $OUT/failures.txt"
