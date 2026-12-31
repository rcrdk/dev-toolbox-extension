# dev-toolbox-extension

Chromium extension (Manifest V3) with everyday development tasks. Plain JavaScript, with no build step.

Project context is in `.claude/rules/project.md`. Shared rules are in `.claude/rules/rcrdk/`.

## Commands

There is nothing to install:

```bash
for file in *.js; do node --check "$file"; done  # Syntax
node --test tests/*.spec.mjs                      # Tests of the shared functions and texts
```

To try a change, open `chrome://extensions`, load this folder with **Load unpacked**, and click **Reload** after each edit.

## Structure

- `manifest.json`: permissions and entry points
- `popup.html`, `popup.css`, `popup.js`: interface and commands
- `_locales/`: interface texts, in English and Brazilian Portuguese
- `background.js`: badge of active overrides
- `shared-constants.js`: constants used by the popup and the service worker
- `url-utils.js`: URL parsing and branch names, used by both and covered by `tests/`

## Docs

- [README.md](README.md): features, permissions, and installation
