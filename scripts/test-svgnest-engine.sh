#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
for file in \
  public/engine/svgnest/runner.js \
  public/engine/svgnest/svgnest.js \
  public/engine/svgnest/svgparser.js \
  public/engine/svgnest/util/clipper.js \
  public/engine/svgnest/util/eval.js \
  public/engine/svgnest/util/geometryutil.js \
  public/engine/svgnest/util/json.js \
  public/engine/svgnest/util/matrix.js \
  public/engine/svgnest/util/parallel.js \
  public/engine/svgnest/util/placementworker.js
do
  node --check "$ROOT/$file"
done
test -s "$ROOT/public/engine/svgnest/runner.html"
test -s "$ROOT/public/engine/svgnest/LICENSE.txt"
grep -q "useHoles" "$ROOT/public/engine/svgnest/svgnest.js"
grep -q "edgeSpacing" "$ROOT/public/engine/svgnest/svgnest.js"
grep -q "maxSheets" "$ROOT/public/engine/svgnest/util/placementworker.js"
grep -q "settings.widthMm" "$ROOT/public/engine/svgnest/runner.js"
grep -q "window.parent.postMessage" "$ROOT/public/engine/svgnest/runner.js"
echo "SVGnest adapter static smoke test passed."
