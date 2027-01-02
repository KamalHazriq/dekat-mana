#!/bin/bash
# Every check that needs no arguments, side by side. Run it through run.sh. "bad" has to be 0 for all of them.
for f in found send choose day people two wide; do timeout 120 node $f.cjs > out/$f.log 2>&1 & done; wait
# These draw more, so they have the machine to themselves.
for f in look steps links drops away audit letters2 stress insights spots; do timeout 300 node $f.cjs > out/$f.log 2>&1; done
bad=0
for f in found send choose day people two wide look steps links drops away audit letters2 stress insights spots; do ok=$(grep -cE '^ +ok' out/$f.log); no=$(grep -cE 'FAIL|^ +NO |Error' out/$f.log); echo "$f ok=$ok bad=$no"; [ "$no" = 0 ] && [ "$ok" -gt 0 ] || bad=1; done
exit $bad
