# Touch tests

A finger, not a mouse: every swipe and tap goes through Chrome's own touch input. The places in `list.json` are made up.

    npm run build && export NODE_PATH=$(npm root -g)
    node test/touch/scroll.mjs 390x844 place        # every screen of a group: list search place sheets decide discover first sheet
    node test/touch/scroll.mjs 390x844@150 decide   # with larger text
    NOTCH=1 node test/touch/scroll.mjs 390x844 place  # with the iPhone's notch and bottom bar
    GRIP=1 node test/touch/scroll.mjs 390x844 list  # with the rules meant for iPhones only turned on
    node test/touch/actions.mjs 390x844             # scrolling after sheets, Back, the keyboard and turning the phone
    node test/touch/taps.mjs 390x844                # every control pressed
    node test/touch/probes.mjs                      # single suspicions, closer
    node test/touch/trace.mjs 390x844               # where the panel goes after a finger lets go

Chrome cannot show faults that only Safari has. The keyboard is imitated.
