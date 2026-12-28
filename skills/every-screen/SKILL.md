---
name: every-screen
description: "Check that web pages look right and run smoothly on every device, with one command and in about a minute. A bundled zero-dependency tool opens the pages in a hidden Chrome on 10 screens, from a small phone to an ultrawide monitor, upright and sideways. It measures what breaks (sideways scroll, cut or escaping text, cut field values, items stuck together, small touch targets, a main button below the first screen, browser errors) and builds one contact sheet per page. It can also hold a loading screen still, film how a page opens, measure scroll smoothness and take real Safari shots in the iPhone simulator. Each miss becomes a new check. Use when the user says 'check all screen sizes', 'test on mobile and tablet', 'is it responsive', 'does it fit on iPhone', 'check the loading screen', 'verifică pe toate device-urile', 'vezi cum arată pe mobil', 'compatibilitate'. Not for visual taste, Figma or native apps."
license: MIT
compatibility: "Any coding agent that can run commands and view images. Node.js 22+ and an installed Chrome, Brave or Edge. macOS with Xcode only for the optional Safari shots. No packages, network service or MCP required."
---

# Every screen

The tool measures. You look at the sheets, fix the causes, and keep what was learned.

## Rules

- **Never use the user's own browser.** The tool starts its own hidden Chrome with an empty profile and closes it. A test tab in the user's window looks like a broken page to them.
- **Test data only.** Use a mock mode or a throwaway account. Never submit a payment, an order or a registration on a real system. Without a mock mode, check only pages that do not write.
- **Do not start, restart or stop the project's server** without the user's consent. If the address does not answer, say so and stop.
- **Never claim what was not run.** The tool is Chrome. Say "Safari checked" only after `safari.mjs`, and "real phone" only when a person held one.
- **Write images to a temporary folder** through `--out`, not into the project.
- This skill gives no permission to commit, push or publish. The project's own rules decide.

## Run

`S` is the `scripts` folder next to this file.

| Goal | Command |
|---|---|
| Any address | `node $S/check.mjs https://host/page --out <dir>` |
| Every page of a saved profile | `node $S/check.mjs <profile> --out <dir>` |
| Only some pages or screens | `… --pages /,/checkout --devices phone,1024` |
| Exact visible areas, such as a phone with its browser bars shown and hidden | `… --sizes 360x657,360x763,740x304` |
| Another language | `… --lang es` |
| The loading screen, held still | `… --loader` |
| How a page opens, as a storyboard | `… --film /sign-in` |
| Scroll smoothness on a slow phone | `… --fps` |
| With animations on | `… --motion` |
| Dark or light colour scheme | `… --scheme dark` |
| Real Safari, macOS only | `node $S/safari.mjs "<url>,<url>" --device "iPhone 17" --cert <dev-cert.pem> --out <dir>` |
| The tool itself | `node $S/check.mjs --selftest` |

For more than one page, or a page behind a sign-in, save a profile first: [references/profiles.md](references/profiles.md).

Run independent parts at the same time, for example the pages, the loading screen and a second language. One run opens 4 screens at a time. On a loaded computer add `--parallel 2`.

## Read the result

1. **ERRORS** are defects until you prove otherwise. Open the sheet of that page, find the cause in the code and fix the cause.
2. **HINTS** need a look. A tab label on two lines at 320 px is fine. A main button is not.
3. **Then view every sheet.** The tool cannot see these:
   - a tablet that shows a phone column with an empty half;
   - a phone held sideways where the form starts below the screen;
   - text that is hard to read over a photo or a light;
   - a badge or a price on top of text;
   - elements that arrive in the wrong order when the page opens (use `--film`);
   - the longest word of a rotating title, the longest product name, a three-digit price.
4. A result that changes between two runs points at something that moves. Find it. Do not rerun until it goes away.

## Fix

- Fix the cause once, in the shared place, not per device. Prefer `clamp()`, `min()` and the breakpoints the project already has.
- Keep field text at 16 px or more on phones. Below that, iPhones zoom in on focus.
- After a fix, rerun the touched pages. Run the full set once at the end, in every language.

## Report

Keep it short: how many screens and pages, errors before and after, what was fixed in plain words, and what still needs a real phone. Name one or two sheets that show the difference. Do not paste the raw log.

## Learn, after every run

Read [references/lessons.md](references/lessons.md) before the first run in a session. After a run, keep what is new:

1. **A problem the eye or the user found and the tool missed:** add a check to `scripts/audit.js`. Add the broken case to `scripts/selftest.html` with its text in `expected`, and a healthy twin whose text starts with "Fine".
2. **A false alarm:** narrow the check and add the innocent case as a "Fine" element. Never delete or loosen a check only to get a clean result.
3. **A new site, route or sign-in:** save it as a profile, outside this folder.
4. **A general lesson:** one line in `references/lessons.md`, with no client, person or host name. Merge it with a line on the same subject. A lesson about one project goes to `~/.every-screen/lessons.md`.
5. Run `--selftest`. If it fails, repair it or undo the change.

When nothing was learned, change nothing. These edits are local, and an update of the skill replaces them. Tell the user in one line what changed and offer to send it to the repository this skill came from. Send it only after a yes.
