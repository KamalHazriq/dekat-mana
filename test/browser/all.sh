#!/bin/bash
# Every check that needs no arguments, side by side. Run it through run.sh. "bad" has to be 0 for all of them.
for f in found send choose day people wide insights; do timeout 120 node $f.cjs > out/$f.log 2>&1 & done; wait
bad=0
for f in found send choose day people wide insights; do ok=$(grep -cE '^ +ok' out/$f.log); no=$(grep -cE 'FAIL|^ +NO |Error' out/$f.log); echo "$f ok=$ok bad=$no"; [ "$no" = 0 ] && [ "$ok" -gt 0 ] || bad=1; done
exit $bad
