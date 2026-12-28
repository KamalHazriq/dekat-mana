#!/bin/bash
# test/browser/run.sh <command>
# Builds the app, serves it on port 4173 with a stand-in for the Google Sheet on 4174, runs the command here, and stops both.
# Needs Python 3, curl, and Playwright with Chromium installed globally. SKIP_BUILD=1 uses the last build.
set -e
cd "$(dirname "$0")"; H=$PWD; R=$(cd ../.. && pwd); mkdir -p out
export NODE_PATH="${NODE_PATH:-$(npm root -g)}"
[ -n "$SKIP_BUILD" ] || (cd "$R" && npm run build > "$H/out/build.log" 2>&1) || { tail -20 out/build.log; echo "NOT BUILT"; exit 1; }
(cd "$R" && npx esbuild "$H/sheet.ts" --bundle --platform=node --format=cjs --outfile="$H/sheet.cjs" --log-level=error --define:import.meta.url="\"file://$R/test/fakeGoogle.ts\"")
(cd "$R/dist" && exec python3 -m http.server 4173 --bind 127.0.0.1 > /dev/null 2>&1) & A=$!
node sheet.cjs > out/sheet.log 2>&1 & F=$!
trap 'kill $A $F 2>/dev/null' EXIT
for i in $(seq 1 60); do curl -s -o /dev/null localhost:4173/ && curl -s -o /dev/null localhost:4174/reset && break; sleep 0.25; done
"$@"
