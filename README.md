# 🧰 Dev Toolbox

A browser extension for small tasks I repeat while developing: clear a site's data without deleting its cookies, test an app as another user, and turn a GitHub issue into a branch name or a pull request text.

It works in Chrome and other Chromium browsers. Plain JavaScript, with no dependencies and no build step.

![JavaScript](https://img.shields.io/badge/JavaScript-05122A?style=flat&logo=javascript&logoColor=F7DF1E)
![HTML5](https://img.shields.io/badge/HTML5-05122A?style=flat&logo=html5&logoColor=E34F26)
![CSS](https://img.shields.io/badge/CSS-05122A?style=flat&logo=css&logoColor=white)
![Chrome Extension, Manifest V3](https://img.shields.io/badge/Chrome%20Extension%20MV3-05122A?style=flat&logo=googlechrome&logoColor=white)
![Node.js test runner](https://img.shields.io/badge/Node.js%20test%20runner-05122A?style=flat&logo=nodedotjs&logoColor=5FA04E)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/popup-dark.png">
  <img alt="Dev Toolbox popup with the storage, test cookie and GitHub commands" src="docs/popup-light.png" width="368">
</picture>

> The popup follows the language of your browser: Brazilian Portuguese, or English for all the others.

## ✨ What it does

### 🗄️ Storage

- **Clear IndexedDB** of the current site and refresh the page.
- **Clear site data:** IndexedDB, local and session storage, caches, service workers and file systems. Cookies stay, except the test one below. It does not ask for confirmation.

### 🍪 Test as another user

- Sets a `@DEV:USER_ID_OVERRIDE` cookie on the current site, clears IndexedDB and refreshes the page. Your app has to read this cookie, and should do so only in development.
- A red badge on the icon shows when an override is active, so you do not forget it.

### 🐙 GitHub issues

With an issue open, on its own page or beside a project board, it copies:

| Command           | Result for issue #13 of `hero-desktop`  |
| ----------------- | --------------------------------------- |
| Pull request text | The issue title and `Closes #13`        |
| Branch name       | `hd/issue-13/replace_name`              |
| Branch command    | `git switch -c hd/issue-13/replace_name` |

`hd` comes from the repository name. Replace `replace_name` after pasting.

## 📦 Install

1. Clone or download this repository.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the project folder.

It needs Chrome 102 or later, or another Chromium browser such as Edge, Brave, Opera or Arc. Firefox and Safari are not supported.

## 🔐 Permissions

The extension has no access to any site when you install it. It asks for one site at a time, only when you use the test cookie.

| Permission                             | Why                                                       |
| -------------------------------------- | --------------------------------------------------------- |
| `browsingData`                         | Clear the data of the current site                        |
| `activeTab`                            | Read the address of the tab, only after you open the popup |
| `scripting`                            | Read the issue title and clear session storage            |
| `cookies`                              | Set, remove and watch the test cookie                     |
| `http://*/*`, `https://*/*` (optional) | Use the test cookie and the badge on the sites you allow  |

## 🧠 Technical decisions

- **One action at a time.** Clearing data also reloads the tab, and two runs at once would conflict. All buttons are disabled while a command is running.
- **The address before the page.** Branch names come from the issue's URL, so they do not break when GitHub changes its layout. Only the title is read from the page.
- **Shared code without browser calls.** URL and branch rules live in one file, used by the popup and the service worker, and are tested without a browser.

## ⚠️ Good to know

- Clearing site data can still sign you out, if the app keeps its token in `localStorage`.
- Cookies ignore ports: an override on `localhost:3000` also applies to `localhost:4000`.
- GitHub Enterprise on its own domain is not supported.

## 🛠 Development

The 29 tests run with Node.js, with nothing to install:

```bash
node --test tests/*.spec.mjs
```

After changing a file, click **Reload** on the extension's card in `chrome://extensions`.

## 📄 License

[MIT](LICENSE). The agent-kit files in `.claude/` keep the licenses listed in [their credits](.claude/skills/rcrdk-licenses.md).
