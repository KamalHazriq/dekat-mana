#!/bin/bash
# The five shapes of screen, and the smallest one with text at twice its size. Run it through run.sh.
bad=0; pids=
line() { timeout 100 node shapes.cjs "$@" || return 1; }
line small 320 568 light red & pids="$pids $!"
line phone 390 844 dark blue & pids="$pids $!"
line side 844 390 light green & pids="$pids $!"
for p in $pids; do wait $p || bad=1; done; pids=
line tablet 1024 768 dark pink & pids="$pids $!"
line laptop 1440 860 light black & pids="$pids $!"
line large 320 568 light red true 2 & pids="$pids $!"
for p in $pids; do wait $p || bad=1; done
exit $bad
