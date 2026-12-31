# Project: dev-toolbox-extension

## Purpose

Public Chromium extension with everyday development tasks: clear the current site's data, test user overrides through a cookie, and copy pull request texts and branch names from GitHub issues.

## Stack

- **Language**: JavaScript, HTML, and CSS, with no build step
- **Platform**: Chrome extension, Manifest V3
- **Tests**: Node.js test runner, in `tests/`. It covers the shared functions, loaded through `node:vm`, the interface texts, and the removal of the test cookie
- **Package manager**: none. There is no `package.json`, lint, or typecheck. Do not add one without asking
- **GitHub account**: `rcrdk`

## Architecture

- `popup.html`, `popup.css`, and `popup.js`: the interface and every command.
- `background.js`: service worker that keeps the badge of active overrides up to date.
- `shared-constants.js` and `url-utils.js`: loaded by the popup and by the service worker. `url-utils.js` has no `chrome` calls, so it can be tested.
- Each command runs through `runAction`, which blocks a second action, shows the result, and closes the popup.

## Conventions

- Files are classic scripts, not modules, so shared code is global. TypeScript and React rules do not apply.
- Two spaces, double quotes, and semicolons.
- Every interface text exists in English and Brazilian Portuguese, in `_locales/`. Change both in the same commit. English is the default, and the README is in English.
- `docs/popup-light.png` and `docs/popup-dark.png` show the popup in the README. Update both when its look changes.
- No inline scripts, because the extension's content security policy blocks them.
- Ask for access to a site only when a command needs it, and without the port, because cookies ignore ports. Adding a permission to `manifest.json` needs approval and a new row in the README table.

## Domain terms

- **Override**: the `@DEV:USER_ID_OVERRIDE` cookie, which makes an app act as another user in development.
- **Origin**: the active tab's address without the path. Commands clear and change data only there.
- **Project panel**: a GitHub issue open beside a project board. Its data comes from the address, not from the page.

## Quality mode

**Strict** (inferred): it can read cookies and delete data on the sites the user allows.

## Security review

Default. Always run it when `manifest.json` changes.

## Local services

None. Load the folder in `chrome://extensions` with developer mode on.

## Verification

- **Staging**: does not apply
- **Logs and metrics**: does not apply
- **Claude must not access**: cookies and data of real sites
