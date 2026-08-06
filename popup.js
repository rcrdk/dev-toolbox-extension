const GITHUB_ISSUE_REGEX = /github\.com\/([^/]+)\/([^/]+)\/issues\/(\d+)/;
const GITHUB_PANE_ISSUE_REGEX = /^([^|]+)\|([^|]+)\|(\d+)$/;

const SITE_DATA_TO_REMOVE = {
  cache: true,
  cacheStorage: true,
  fileSystems: true,
  indexedDB: true,
  localStorage: true,
  serviceWorkers: true,
};

const CLOSE_DELAY_MS = 600;

// Sufixo fixo: trocado à mão depois de colar.
const BRANCH_NAME_PLACEHOLDER = "replace_name";

const statusEl = document.getElementById("status");
const cookieKeyEl = document.getElementById("test-cookie-key");
const cookieValueEl = document.getElementById("test-cookie-value");
const cookieValueLabelEl = document.getElementById("test-cookie-value-label");
const setCookieButtonEl = document.getElementById("set-user-id");
const controlEls = document.querySelectorAll("button, select, input");

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

function showStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.className = isError ? "status status--error" : "status status--success";
  statusEl.hidden = !message;
}

function setControlsDisabled(disabled) {
  for (const control of controlEls) control.disabled = disabled;
}

let actionInFlight = false;

// Every action clears storage and then reloads the tab, so two overlapping runs
// race each other and can double-prompt for permission. One at a time: controls
// stay disabled until the action fails, or until the popup closes on success.
function runAction(handler) {
  return async () => {
    if (actionInFlight) return;
    actionInFlight = true;
    setControlsDisabled(true);

    try {
      const tab = await getActiveTab();
      if (!tab?.url) throw new Error("Aba sem URL válida.");

      showStatus(await handler(tab));
      setTimeout(() => window.close(), CLOSE_DELAY_MS);
    } catch (err) {
      showStatus(`Erro: ${err.message}`, true);
      actionInFlight = false;
      setControlsDisabled(false);
    }
  };
}

function getHttpOrigin(tabUrl) {
  try {
    const url = new URL(tabUrl);
    if (!url.protocol.startsWith("http")) return null;
    return url.origin;
  } catch {
    return null;
  }
}

function requireHttpOrigin(tabUrl) {
  const origin = getHttpOrigin(tabUrl);
  if (!origin) throw new Error("Só funciona em páginas http(s).");
  return origin;
}

function hasOriginPermission(origin) {
  return chrome.permissions.contains({ origins: [`${origin}/*`] });
}

async function requestOriginPermission(origin) {
  if (await hasOriginPermission(origin)) return true;
  return chrome.permissions.request({ origins: [`${origin}/*`] });
}

async function readTestCookie(origin, cookieName) {
  const cookie = await chrome.cookies.get({ url: origin, name: cookieName });
  return cookie?.value ?? null;
}

async function clearIndexedDBAndRedirect(origin, tab) {
  await chrome.browsingData.remove({ origins: [origin] }, { indexedDB: true });
  await chrome.tabs.update(tab.id, { url: tab.url });
}

async function clearIndexedDB(tab) {
  const origin = requireHttpOrigin(tab.url);
  await clearIndexedDBAndRedirect(origin, tab);
  return `IndexedDB limpo · ${origin}`;
}

async function clearAllSiteData(tab) {
  const origin = requireHttpOrigin(tab.url);

  await chrome.browsingData.remove({ origins: [origin] }, SITE_DATA_TO_REMOVE);

  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => sessionStorage.clear(),
  });

  const overrideRemoved = await removeTestCookie(origin, getSelectedTestCookieKey());
  if (overrideRemoved) setTestCookieValueInput("");
  await updateOverrideBadge(tab.id, origin);

  await chrome.tabs.reload(tab.id);

  const overrideNote = overrideRemoved ? " · override removido" : "";
  return `Dados do site limpos · cookies de sessão mantidos${overrideNote} · ${origin}`;
}

function getSelectedTestCookieKey() {
  return cookieKeyEl.value;
}

function setTestCookieValueInput(value) {
  cookieValueEl.value = value;
  setTestCookieValueError(false);
}

function setTestCookieValueError(hasError) {
  cookieValueEl.classList.toggle("field__input--error", hasError);
  cookieValueLabelEl.classList.toggle("field__label--error", hasError);
}

function onTestCookieValueInput(event) {
  event.target.value = event.target.value.replace(/\D/g, "").slice(0, 4);
  setTestCookieValueError(false);
}

function parseCookieIntegerValue(raw) {
  const trimmed = String(raw).trim();
  if (!TEST_COOKIE_VALUE_REGEX.test(trimmed)) {
    setTestCookieValueError(true);
    throw new Error("Informe um número inteiro.");
  }
  return trimmed;
}

// Runs on popup open, so it stays on the minimum call path: tab lookup, one
// permission check, one cookie read. The badge is owned by background.js.
async function syncTestCookieForm() {
  try {
    const tab = await getActiveTab();
    const origin = tab?.url ? getHttpOrigin(tab.url) : null;
    if (!origin || !(await hasOriginPermission(origin))) {
      setTestCookieValueInput("");
      return;
    }

    const value = await readTestCookie(origin, getSelectedTestCookieKey());
    setTestCookieValueInput(isTestCookieValue(value) ? value : "");
  } catch {
  }
}

async function updateOverrideBadge(tabId, origin) {
  try {
    if (!(await hasOriginPermission(origin))) {
      await chrome.action.setBadgeText({ tabId, text: "" });
      return;
    }

    const values = await Promise.all(
      TEST_COOKIE_KEYS.map((key) => readTestCookie(origin, key))
    );
    const count = values.filter(isTestCookieValue).length;

    await chrome.action.setBadgeText({ tabId, text: count > 0 ? String(count) : "" });
    if (count > 0) {
      await chrome.action.setBadgeBackgroundColor({ tabId, color: BADGE_COLOR });
    }
  } catch {
  }
}

async function removeTestCookie(origin, cookieName, { requirePermission = false } = {}) {
  const granted = await requestOriginPermission(origin);
  if (!granted) {
    if (requirePermission) throw new Error("Permissão negada.");
    return false;
  }

  const removed = await chrome.cookies.remove({ url: origin, name: cookieName });
  return Boolean(removed);
}

async function setTestCookie(tab) {
  const origin = requireHttpOrigin(tab.url);
  const cookieName = getSelectedTestCookieKey();
  const cookieValue = parseCookieIntegerValue(cookieValueEl.value);

  if (!(await requestOriginPermission(origin))) {
    throw new Error("Permissão negada.");
  }

  const cookie = await chrome.cookies.set({
    url: origin,
    name: cookieName,
    value: cookieValue,
    path: "/",
    sameSite: "lax",
    secure: origin.startsWith("https:"),
  });
  if (!cookie) throw new Error("Não foi possível definir o cookie.");

  await updateOverrideBadge(tab.id, origin);
  await clearIndexedDBAndRedirect(origin, tab);

  return `${cookieName}=${cookieValue} · IndexedDB limpo · ${origin}`;
}

async function clearTestCookie(tab) {
  const origin = requireHttpOrigin(tab.url);
  const cookieName = getSelectedTestCookieKey();

  const removed = await removeTestCookie(origin, cookieName, {
    requirePermission: true,
  });

  setTestCookieValueInput("");
  await updateOverrideBadge(tab.id, origin);
  await clearIndexedDBAndRedirect(origin, tab);

  const state = removed ? "removido" : "não encontrado";
  return `${cookieName} ${state} · IndexedDB limpo · ${origin}`;
}

// Iniciais das duas primeiras palavras do nome do repo: "hero-desktop" → "hd".
function getRepoInitials(repoName) {
  const parts = repoName.split(/[-_]/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toLowerCase();
  }
  return repoName.slice(0, 2).toLowerCase();
}

function getBranchName(repoName, issueId) {
  return `${getRepoInitials(repoName)}/issue-${issueId}/${BRANCH_NAME_PLACEHOLDER}`;
}

// Board de project abre a issue num painel lateral: a URL não tem o path
// /issues/:id, e sim ?pane=issue&issue=owner|repo|number (com | encodado).
function parseProjectPaneIssue(tabUrl) {
  let url;
  try {
    url = new URL(tabUrl);
  } catch {
    return null;
  }

  if (url.hostname !== "github.com") return null;
  if (url.searchParams.get("pane") !== "issue") return null;

  const match = (url.searchParams.get("issue") ?? "").match(GITHUB_PANE_ISSUE_REGEX);
  if (!match) return null;

  const [, owner, repo, issueId] = match;
  return { owner, repo, issueId, inPane: true };
}

function requireGitHubIssue(tabUrl) {
  const match = tabUrl.match(GITHUB_ISSUE_REGEX);
  if (match) {
    const [, owner, repo, issueId] = match;
    return { owner, repo, issueId, inPane: false };
  }

  const paneIssue = parseProjectPaneIssue(tabUrl);
  if (paneIssue) return paneIssue;

  throw new Error("Abra uma issue do GitHub (página ou painel do project).");
}

async function readIssueTitle(tabId, { inPane = false } = {}) {
  const [{ result: issueTitle }] = await chrome.scripting.executeScript({
    target: { tabId },
    args: [inPane],
    func: (fromPane) => {
      const TITLE_SELECTORS = [
        '[data-testid="issue-title"]',
        "bdi.js-issue-title",
        "bdi.markdown-title",
        "h1",
        "h2",
      ];
      const PANE_SELECTORS = [
        '[data-testid="side-panel"]',
        '[data-testid="issue-viewer-container"]',
        '[role="complementary"]',
        '[role="dialog"]',
      ];

      // No painel, document.title é o nome do project — só serve o DOM do painel.
      const roots = fromPane
        ? PANE_SELECTORS.map((selector) => document.querySelector(selector)).filter(Boolean)
        : [document];

      for (const root of roots) {
        for (const selector of TITLE_SELECTORS) {
          const text = root.querySelector(selector)?.textContent.trim();
          // Alguns títulos vêm com o número da issue colado no fim.
          if (text) return text.replace(/\s*#\d+\s*$/, "");
        }
      }

      return fromPane ? null : document.title.split("·")[0].trim() || null;
    },
  });

  if (!issueTitle) {
    throw new Error(
      inPane
        ? "Não foi possível ler o título no painel do project."
        : "Não foi possível ler o título da issue."
    );
  }
  return issueTitle;
}

async function generatePrText(tab) {
  const { owner, repo, issueId, inPane } = requireGitHubIssue(tab.url);
  const issueTitle = await readIssueTitle(tab.id, { inPane });

  const code = `ISSUE-${issueId}`;
  const issueUrl = `https://github.com/${owner}/${repo}/issues/${issueId}`;

  await navigator.clipboard.writeText(`${issueTitle}\n\n[${code}](${issueUrl})`);
  return "PR copiado ✅";
}

// Só depende da URL: não precisa ler o DOM da issue.
function buildBranchName(tabUrl) {
  const { repo, issueId } = requireGitHubIssue(tabUrl);
  return getBranchName(repo, issueId);
}

async function copyBranchName(tab) {
  const branchName = buildBranchName(tab.url);

  await navigator.clipboard.writeText(branchName);
  return `Branch copiada · ${branchName}`;
}

async function copyBranchSwitchCommand(tab) {
  const branchName = buildBranchName(tab.url);

  await navigator.clipboard.writeText(`git switch -c ${branchName}`);
  return `Comando copiado · ${branchName}`;
}

document.getElementById("clear-idb").addEventListener("click", runAction(clearIndexedDB));
document.getElementById("clear-site-data").addEventListener("click", runAction(clearAllSiteData));
setCookieButtonEl.addEventListener("click", runAction(setTestCookie));
document.getElementById("clear-user-id").addEventListener("click", runAction(clearTestCookie));
document.getElementById("gen-pr").addEventListener("click", runAction(generatePrText));
document.getElementById("gen-branch").addEventListener("click", runAction(copyBranchName));
document
  .getElementById("gen-branch-command")
  .addEventListener("click", runAction(copyBranchSwitchCommand));

cookieKeyEl.addEventListener("change", syncTestCookieForm);
cookieValueEl.addEventListener("input", onTestCookieValueInput);
cookieValueEl.addEventListener("keydown", (event) => {
  if (event.key === "Enter") setCookieButtonEl.click();
});

syncTestCookieForm();
