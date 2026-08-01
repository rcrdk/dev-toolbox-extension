# GitHub project issue pane support

## Goal

Allow **Copiar PR da issue** and **Copiar prefixo de branch** to work when a GitHub issue is open in the project side panel (`pane=issue`), not only on classic issue pages.

Also rename user-facing and code identifiers from “MR” (merge request) to “PR” (pull request). Repo initials derived from names like `meu-repo` → `MR` are unrelated and stay as-is.

## Non-goals

- Draft project items without a real `/issues/N` URL (fail clearly).
- GitHub Enterprise / non-`github.com` hosts.
- GraphQL or any API/token.
- Changing PR or branch prefix clipboard formats (aside from MR→PR labeling).

## Current behavior

Both commands call `parseGitHubIssue(tab.url)`, which only matches:

`github.com/{owner}/{repo}/issues/{id}`

Project URLs look like `...?pane=issue&itemId=...`. `itemId` is a project item id, not `owner/repo/#`, so URL-only parsing cannot resolve the issue.

## Approach

**URL gate + DOM scrape**

1. If classic issue URL → existing path.
2. Else if `github.com` and query contains `pane=issue` → inject a content script and scrape the open panel.
3. Else → error: open a GitHub issue.

## Resolution API

Shared helper used by both commands:

```
resolveGitHubIssue(tab) -> { owner, repo, issueId, title? } | null / throw
```

### Classic page

- Parse `owner`, `repo`, `issueId` from tab URL (unchanged).
- PR title: existing DOM selectors on the full page (`bdi.js-issue-title`, `[data-testid="issue-title"]`, `h1`, then `document.title`).

### Project side panel (`pane=issue`)

Injected script (runs in page):

1. Prefer the open panel/dialog root (`[role="dialog"]`, GitHub issue pane container if present).
2. Find an anchor whose `href` matches `/([^/]+)/([^/]+)/issues/(\d+)/`.
3. Return `{ owner, repo, issueId }`.
4. For PR: read title from title-like nodes inside that panel; fallback to visible heading text in the panel.

If `pane=issue` is present but no `/issues/N` link is found (e.g. draft item), surface a clear error such as: issue link not found in panel (drafts unsupported).

## Command behavior after resolve

| Command | Uses |
|---------|------|
| Copiar PR | `owner`, `repo`, `issueId`, `title` → same clipboard format as today |
| Copiar prefixo | `repo`, `issueId` → `stage-{initials}{issueId}` |

Outputs stay identical to classic-issue behavior for the same issue.

## MR → PR rename

| Location | Change |
|----------|--------|
| `popup.html` | Button id `gen-mr` → `gen-pr`, label “Copiar PR da issue” |
| `popup.js` | `generateMrText` → `generatePrText`, status “PR copiado”, comments |
| `README.md` | User-facing MR/merge request wording → PR/pull request |

Do **not** change initials examples (`meu-repo` → `MR`).

## Files

- `popup.js` — `resolveGitHubIssue`, panel scrape injection, wire both generators, MR→PR rename.
- `popup.html` — PR button id/label.
- `README.md` — project side-panel support + PR wording.

No manifest / permission changes (`scripting` + `https://github.com/*` already cover this).

## Errors

| Case | Message intent |
|------|----------------|
| Not an issue URL and no `pane=issue` | Abra uma issue do GitHub. |
| `pane=issue` but no scrapeable issue link | Panel open but issue link not found (drafts unsupported). |
| Title unreadable on PR path | Não foi possível ler o título da issue. |

## Success criteria

- Classic `.../issues/N` pages still work for both commands.
- With a real issue open in a project side panel (`pane=issue` in URL), both commands copy the same results as on the classic page.
- Draft / non-issue panel items fail with the panel-specific error, not a wrong prefix.
- UI and docs say PR, not MR (except repo-initials examples).
- No new permissions or network calls.
