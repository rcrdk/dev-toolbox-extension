# dev-toolbox-extension

Chromium extension (Manifest V3) with everyday development tasks. Plain JavaScript, with no build step.

Project context is in `.claude/rules/project.md`. Shared rules are in `.claude/rules/rcrdk/`.

## Commands

There are no scripts or automated tests. To check the syntax:

```bash
for file in *.js; do node --check "$file"; done
```

To try a change, open `chrome://extensions`, load this folder with **Load unpacked**, and click **Reload** after each edit.

## Structure

- `manifest.json`: permissions and entry points
- `popup.html`, `popup.css`, `popup.js`: interface and commands
- `background.js`: badge of active overrides
- `shared-constants.js`: constants used by the popup and the service worker

## Docs

- [README.md](README.md): features, permissions, and installation, in Portuguese
