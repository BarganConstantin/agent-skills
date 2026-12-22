# Lessons

Each line is a real miss and what changed because of it. Keep it under 40 lines and free of client names.

- Small iframes side by side miss real phone behaviour, for example a wide child that stretches the page and moves fixed elements. The tool opens one emulated screen per device instead.
- A full-height element that rotates makes the page wider than a tall phone. An old spinner hidden under a loading screen moved the logo and pushed the name off the screen. `--loader` finds it. Rotate only the icon.
- A space-between header at 320 px put the logo against the language switch, with no overflow to measure. Added the "too close" check.
- A rotating title was fine with the visible word and cut with a longer one. Hidden alternatives are measured too.
- A tablet got the phone column with an empty half. No measurement flags it, so it is on the list for the eye.
- The longer language pushed the main button below the first screen on a phone held sideways, while English passed. Run the second language on phones too.
- A picture appeared first and its text a second later. Still images hid it. Added `--film`.
- Smoothness numbers move with the load of the computer. Report the second scroll with the load average, and call them indicative.
- A cold iPhone simulator was still loading after 20 seconds, and Safari covers its first page with a tip. `safari.mjs` opens the first address once as a warm-up.
