# GitHub Project Issue Pane Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Copiar PR / Copiar prefixo work when a real issue is open in a GitHub project side panel (`pane=issue`), and finish renaming user-facing “MR” to “PR”.

**Architecture:** Keep resolution in `popup.js`. Classic issue URLs still parse from `tab.url`. Project panes gate on `pane=issue`, then scrape the open panel DOM for `/owner/repo/issues/N` (+ title for PR). No API, no new permissions. Pure URL helpers stay unit-testable via a tiny ES module shared with the popup.

**Tech Stack:** Chrome MV3 extension, vanilla JS, `chrome.scripting` / `chrome.tabs`, Node.js built-in `node:test` for pure URL helpers.

## Global Constraints

- Host: `github.com` only (no Enterprise).
- Gate project path on query `pane=issue` exactly.
- Draft items without `/issues/N` link → clear error, never invent ids.
- Clipboard formats unchanged: `{INITIALS}-{id} | title` + markdown link; `stage-{initials}{id}`.
- User-facing “MR” → “PR”; keep repo-initials examples like `meu-repo` → `MR`.
- No GraphQL, tokens, or manifest permission changes.
- Portuguese status/error strings matching existing popup tone.

**Note:** Working tree may already contain partial MR→PR renames and `stage-{initials}{id}` (no underscore). Task 1 reconciles that; do not revert those.

---

## File structure

| File | Role |
|------|------|
| `github-url.mjs` | Pure helpers: `parseGitHubIssue`, `isProjectIssuePane` (importable by popup + tests) |
| `popup.js` | Commands, `resolveGitHubIssue`, panel scrape injection (ES module) |
| `popup.html` | Load `popup.js` as `type="module"`; PR button |
| `test/github-url.test.mjs` | Unit tests for URL helpers |
| `README.md` | PR wording + project pane compatibility |
| `manifest.json` | Description MR→PR |

---

### Task 1: Finish MR→PR rename and branch-prefix format

**Files:**
- Modify: `popup.html` (button id/label)
- Modify: `popup.js` (`generatePrText`, listeners, status)
- Modify: `README.md` (PR wording; keep `stage-{initials}{issueId}` / `stage-mb42`)
- Modify: `manifest.json` (description)

**Interfaces:**
- Consumes: none
- Produces: button `#gen-pr`, `generatePrText()`, status `"PR copiado ✅"`, branch prefix without `_`

- [ ] **Step 1: Verify / apply UI + code rename**

Ensure these exact states (skip edits already present):

`popup.html`:
```html
<button id="gen-pr" class="list-item" type="button">
  <span class="list-item__icon" aria-hidden="true">🔀</span>
  <span class="list-item__label">Copiar PR da issue</span>
</button>
```

`popup.js` listener + function + status:
```js
document.getElementById("gen-pr").addEventListener("click", generatePrText);

async function generatePrText() {
  // ... existing body ...
  showStatus("PR copiado ✅");
}

function getBranchPrefix(repoName, issueId) {
  const initials = getRepoInitials(repoName).toLowerCase();
  return `stage-${initials}${issueId}`;
}
```

`manifest.json` description:
```json
"description": "Limpa IndexedDB do domínio atual e gera título/descrição de PR a partir de issues do GitHub.",
```

`README.md`: user-facing “PR” / “pull request”; example branch `stage-mb42`; keep initials line `meu-repo` → `MR`.

- [ ] **Step 2: Manual smoke (popup loads)**

Run: reload extension in `chrome://extensions`, open popup.  
Expected: button label “Copiar PR da issue”; no console error about missing `#gen-mr`.

- [ ] **Step 3: Commit**

```bash
git add popup.html popup.js README.md manifest.json
git commit -m "$(cat <<'EOF'
refactor: rename MR to PR in UI and docs

EOF
)"
```

---

### Task 2: Pure URL helpers + unit tests

**Files:**
- Create: `github-url.mjs`
- Create: `test/github-url.test.mjs`
- Modify: `popup.html` (module script)
- Modify: `popup.js` (import helpers; remove local `GITHUB_ISSUE_REGEX` / `parseGitHubIssue` duplicates)

**Interfaces:**
- Consumes: none
- Produces:
  - `parseGitHubIssue(url: string) => { owner, repo, issueId } | null`
  - `isProjectIssuePane(url: string) => boolean` — `hostname === "github.com"` and `searchParams.get("pane") === "issue"`

- [ ] **Step 1: Write the failing tests**

Create `test/github-url.test.mjs`:

```js
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseGitHubIssue, isProjectIssuePane } from "../github-url.mjs";

describe("parseGitHubIssue", () => {
  it("parses classic issue URLs", () => {
    assert.deepEqual(
      parseGitHubIssue("https://github.com/acme/meu-backend/issues/42"),
      { owner: "acme", repo: "meu-backend", issueId: "42" }
    );
  });

  it("returns null for project URLs", () => {
    assert.equal(
      parseGitHubIssue(
        "https://github.com/orgs/acme/projects/1/views/1?pane=issue&itemId=99"
      ),
      null
    );
  });
});

describe("isProjectIssuePane", () => {
  it("true when pane=issue on github.com", () => {
    assert.equal(
      isProjectIssuePane(
        "https://github.com/orgs/acme/projects/1/views/1?pane=issue&itemId=99"
      ),
      true
    );
  });

  it("false when pane missing", () => {
    assert.equal(
      isProjectIssuePane("https://github.com/orgs/acme/projects/1/views/1"),
      false
    );
  });

  it("false for classic issue URL", () => {
    assert.equal(
      isProjectIssuePane("https://github.com/acme/repo/issues/1"),
      false
    );
  });

  it("false for non-github host", () => {
    assert.equal(
      isProjectIssuePane("https://gitlab.com/orgs/acme/projects/1?pane=issue"),
      false
    );
  });
});
```

- [ ] **Step 2: Run tests — expect FAIL**

Run: `node --test test/github-url.test.mjs`  
Expected: FAIL (cannot find module `../github-url.mjs` or exports missing).

- [ ] **Step 3: Implement `github-url.mjs`**

```js
const GITHUB_ISSUE_REGEX = /github\.com\/([^/]+)\/([^/]+)\/issues\/(\d+)/;

export function parseGitHubIssue(url) {
  const match = url.match(GITHUB_ISSUE_REGEX);
  if (!match) return null;
  const [, owner, repo, issueId] = match;
  return { owner, repo, issueId };
}

export function isProjectIssuePane(url) {
  try {
    const u = new URL(url);
    return u.hostname === "github.com" && u.searchParams.get("pane") === "issue";
  } catch {
    return false;
  }
}
```

- [ ] **Step 4: Wire popup as ES module**

`popup.html` (bottom of body — replace existing script tag):
```html
<script type="module" src="popup.js"></script>
```

Top of `popup.js`:
```js
import { parseGitHubIssue, isProjectIssuePane } from "./github-url.mjs";
```

Remove local `GITHUB_ISSUE_REGEX` and local `parseGitHubIssue` from `popup.js`. Keep using `parseGitHubIssue` in the generators for now (Task 3 replaces with `resolveGitHubIssue`). Export is unused in popup for `isProjectIssuePane` until Task 3 — import it anyway so the module is ready:
```js
import { parseGitHubIssue, isProjectIssuePane } from "./github-url.mjs";
void isProjectIssuePane; // remove this void once Task 3 uses it
```
Prefer: only import `parseGitHubIssue` in this task; add `isProjectIssuePane` import in Task 3.

- [ ] **Step 5: Run tests — expect PASS**

Run: `node --test test/github-url.test.mjs`  
Expected: all tests PASS.

- [ ] **Step 6: Manual smoke**

Reload extension, open popup.  
Expected: popup still opens; storage buttons still work (module load OK).

- [ ] **Step 7: Commit**

```bash
git add github-url.mjs test/github-url.test.mjs popup.js popup.html
git commit -m "$(cat <<'EOF'
feat: extract GitHub URL helpers with tests

EOF
)"
```

---

### Task 3: `resolveGitHubIssue` + project pane scrape

**Files:**
- Modify: `popup.js`

**Interfaces:**
- Consumes: `parseGitHubIssue`, `isProjectIssuePane` from `./github-url.mjs`
- Produces:
  - `scrapeProjectIssuePane()` — injected into page; returns `{ owner, repo, issueId, title } | null`
  - `readClassicIssueTitle()` — injected; returns `string | null` (existing selectors)
  - `async resolveGitHubIssue(tab, { needTitle })` → `{ owner, repo, issueId, title? }` or throws / returns null for “not an issue context”

- [ ] **Step 1: Add scrape + classic title injectables and resolver**

Add to `popup.js` (after imports / near other GitHub helpers):

```js
function scrapeProjectIssuePane() {
  const ISSUE_HREF = /\/([^/]+)\/([^/]+)\/issues\/(\d+)/;
  const roots = [
    document.querySelector('[data-testid="issue-viewer-header"]'),
    document.querySelector('[data-testid="issue-pane"]'),
    document.querySelector('[role="dialog"]'),
    document.querySelector("dialog[open]"),
    document.body,
  ].filter(Boolean);

  const seen = new Set();
  for (const root of roots) {
    if (seen.has(root)) continue;
    seen.add(root);
    const anchors = root.querySelectorAll('a[href*="/issues/"]');
    for (const a of anchors) {
      const href = a.href || a.getAttribute("href") || "";
      const match = href.match(ISSUE_HREF);
      if (!match) continue;
      const [, owner, repo, issueId] = match;
      if (owner === "orgs" || owner === "users" || owner === "settings") continue;
      const titleEl =
        root.querySelector("bdi.js-issue-title") ||
        root.querySelector('[data-testid="issue-title"]') ||
        root.querySelector("bdi[data-testid='issue-title']") ||
        root.querySelector("h1 bdi") ||
        root.querySelector("h1");
      const title = titleEl?.textContent?.trim() || null;
      return { owner, repo, issueId, title };
    }
  }
  return null;
}

function readClassicIssueTitle() {
  const el =
    document.querySelector("bdi.js-issue-title") ||
    document.querySelector('[data-testid="issue-title"]') ||
    document.querySelector("h1");
  if (el) return el.textContent.trim();
  return document.title.split("·")[0].trim() || null;
}

/**
 * @param {chrome.tabs.Tab} tab
 * @param {{ needTitle?: boolean }} [opts]
 * @returns {Promise<{ owner: string, repo: string, issueId: string, title?: string|null } | null>}
 */
async function resolveGitHubIssue(tab, { needTitle = false } = {}) {
  const fromUrl = parseGitHubIssue(tab.url);
  if (fromUrl) {
    if (!needTitle) return fromUrl;
    const [{ result: title }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: readClassicIssueTitle,
    });
    return { ...fromUrl, title };
  }

  if (!isProjectIssuePane(tab.url)) return null;

  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: scrapeProjectIssuePane,
  });

  if (!result) {
    throw new Error(
      "Issue não encontrada no painel (drafts não suportados)."
    );
  }

  if (needTitle && !result.title) {
    throw new Error("Não foi possível ler o título da issue.");
  }

  return result;
}
```

Import both helpers:
```js
import { parseGitHubIssue, isProjectIssuePane } from "./github-url.mjs";
```

- [ ] **Step 2: Wire both generators to the resolver**

Replace the parse-only blocks in `generatePrText` and `generateBranchPrefix`:

```js
async function generatePrText() {
  try {
    const tab = await getActiveTab();
    if (!tab?.url) throw new Error("Aba sem URL válida.");

    const issue = await resolveGitHubIssue(tab, { needTitle: true });
    if (!issue) {
      showStatus("Abra uma issue do GitHub.", true);
      return;
    }

    const { owner, repo, issueId, title: issueTitle } = issue;
    if (!issueTitle) throw new Error("Não foi possível ler o título da issue.");

    const initials = getRepoInitials(repo);
    const code = `${initials}-${issueId}`;
    const issueUrl = `https://github.com/${owner}/${repo}/issues/${issueId}`;
    const text = `${code} | ${issueTitle}\n\n[${code}](${issueUrl})`;

    await navigator.clipboard.writeText(text);
    showStatus("PR copiado ✅");
  } catch (err) {
    showStatus(`Erro: ${err.message}`, true);
  }
}

async function generateBranchPrefix() {
  try {
    const tab = await getActiveTab();
    if (!tab?.url) throw new Error("Aba sem URL válida.");

    const issue = await resolveGitHubIssue(tab, { needTitle: false });
    if (!issue) {
      showStatus("Abra uma issue do GitHub.", true);
      return;
    }

    const branchPrefix = getBranchPrefix(issue.repo, issue.issueId);
    await navigator.clipboard.writeText(branchPrefix);
    showStatus(`Prefixo copiado · ${branchPrefix}`);
  } catch (err) {
    showStatus(`Erro: ${err.message}`, true);
  }
}
```

- [ ] **Step 3: Manual verification — classic issue (regression)**

1. Open `https://github.com/{owner}/{repo}/issues/{n}` (any real issue).
2. Reload extension → Copiar PR da issue → paste.  
   Expected: `{INITIALS}-{n} | {title}` + markdown link; status “PR copiado ✅”.
3. Copiar prefixo de branch.  
   Expected: `stage-{initials}{n}` (no underscore).

- [ ] **Step 4: Manual verification — project pane**

1. Open a GitHub org/user/repo **Project**, click a **real** issue so the side panel opens and the URL contains `pane=issue`.
2. Copiar prefixo de branch.  
   Expected: same prefix as on that issue’s classic page.
3. Copiar PR da issue.  
   Expected: same PR text as on the classic page.
4. If selectors fail, open DevTools on the project page, inspect the panel for the issue link + title node, tighten `scrapeProjectIssuePane` selectors, reload, retry. Do not remove the `pane=issue` gate.

- [ ] **Step 5: Manual verification — errors**

1. Project board **without** panel open (`pane=issue` absent) → either command → “Abra uma issue do GitHub.”
2. Panel open on a **draft** (no `/issues/N` link) → “Issue não encontrada no painel (drafts não suportados).”

- [ ] **Step 6: Re-run unit tests**

Run: `node --test test/github-url.test.mjs`  
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add popup.js
git commit -m "$(cat <<'EOF'
feat: resolve issues from GitHub project side panel

EOF
)"
```

---

### Task 4: README compatibility docs

**Files:**
- Modify: `README.md`

**Interfaces:**
- Consumes: behavior from Task 3
- Produces: docs matching shipped behavior

- [ ] **Step 1: Update GitHub sections**

In “### GitHub” intro, replace the single-URL requirement with:

```markdown
Requer uma aba em uma issue clássica `github.com/{owner}/{repo}/issues/{id}`,
ou um Project do GitHub com o painel da issue aberto (`pane=issue` na URL).
```

In “### Comandos GitHub” table, replace the projects row and ensure:

```markdown
| Contexto | Suportado |
|----------|-----------|
| URL `github.com/{owner}/{repo}/issues/{id}` | ✅ |
| Project com painel aberto (`?pane=issue`) | ✅ |
| Draft no Project (sem `/issues/N`) | ❌ |
| GitHub Enterprise (domínio próprio) | ❌ |
| Pull requests / Project sem painel | ❌ |
```

Keep PR wording from Task 1. Structure tree may mention `github-url.mjs` and `test/` if listed.

- [ ] **Step 2: Commit**

```bash
git add README.md
git commit -m "$(cat <<'EOF'
docs: document project issue pane support

EOF
)"
```

---

## Spec coverage checklist

| Spec requirement | Task |
|------------------|------|
| Classic issue URL still works | Task 3 Step 3 |
| `pane=issue` + DOM scrape | Task 3 |
| Draft → clear error | Task 3 Step 5 |
| Shared resolver for PR + branch | Task 3 |
| Output formats unchanged | Task 3 Steps 3–4 |
| MR→PR rename | Task 1 |
| README compatibility | Task 4 |
| No new permissions / API | All tasks (no manifest permission edits) |
| Unit-testable URL gate | Task 2 |
