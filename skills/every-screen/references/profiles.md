# Profiles

A profile saves how to open one site, so that the next check is one command. It is a small JavaScript file with a default export. Start from [examples/profile.mjs](../examples/profile.mjs).

**Where they live.** In `~/.every-screen/profiles/<name>.mjs`, or in `$EVERY_SCREEN_HOME/profiles`. They stay outside the skill folder, because an update of the skill replaces that folder and because they can name private hosts. You can also pass a path that ends in `.mjs`.

**Never save a real password, token or customer record in a profile.** Use a mock mode or a throwaway test account.

Only `url` and `pages` are required.

| Field | Meaning |
|---|---|
| `url` | Start address, with any mock or preview switches. |
| `pages[]` | `path`, and optionally `name`, `at` (sections to scroll to), `before`, `after`, `ready`, `settle` in milliseconds. |
| `ready` | Function that returns true when the page can be checked. Default: the document is complete. |
| `soft` | `true` when the app changes pages through the history API, without a reload. |
| `setup` | Runs once, in the first tab, for example to sign in with a mock account. Cookies and local storage are shared with the other tabs. |
| `start` | Runs once in each tab, for example to fill the state that later pages need. |
| `firstScreen` | Per path, selectors that must be visible without scrolling. |
| `languages` | Functions that switch the language, used by `--lang`. |
| `loader` | `selector` of the loading screen, and `block`: the scripts to hold back so that it stays on screen. |
| `storage` | Local storage entries to set before the page loads. |

The functions run inside the page. They cannot use imports or outer variables.
