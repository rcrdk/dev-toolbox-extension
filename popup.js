const SITE_DATA_TO_REMOVE = {
  cache: true,
  cacheStorage: true,
  fileSystems: true,
  indexedDB: true,
  localStorage: true,
  serviceWorkers: true,
};

const CLOSE_DELAY_MS = 600;

const statusEl = document.getElementById("status");
const cookieKeyEl = document.getElementById("test-cookie-key");
const cookieValueEl = document.getElementById("test-cookie-value");
const cookieValueLabelEl = document.getElementById("test-cookie-value-label");
const setCookieButtonEl = document.getElementById("set-user-id");
const controlEls = document.querySelectorAll("button, select, input");

const t = (name, ...values) => chrome.i18n.getMessage(name, values);

function translatePopup() {
  document.documentElement.lang = t("htmlLang");
  for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = t(el.dataset.i18n);
  cookieValueEl.placeholder = t(cookieValueEl.dataset.i18nPlaceholder);
}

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
      if (!tab?.url) {
        throw new Error(t("addressError"));
      }

      showStatus(await handler(tab));
      setTimeout(() => window.close(), CLOSE_DELAY_MS);
    } catch (err) {
      showStatus(t("error", err.message), true);
      actionInFlight = false;
      setControlsDisabled(false);
    }
  };
}

function requireHttpOrigin(tabUrl) {
  const origin = getHttpOrigin(tabUrl);
  if (!origin) throw new Error(t("httpOnlyError"));
  return origin;
}

function hasOriginPermission(origin) {
  return chrome.permissions.contains({ origins: [getOriginPermissionPattern(origin)] });
}

async function requestOriginPermission(origin) {
  if (await hasOriginPermission(origin)) return true;
  return chrome.permissions.request({ origins: [getOriginPermissionPattern(origin)] });
}

async function readTestCookie(origin, cookieName) {
  const cookie = await chrome.cookies.get({ url: origin, name: cookieName });
  return cookie?.value ?? null;
}

// Abrir a mesma URL evita o aviso de reenvio de formulário, mas com "#" o
// navegador só rola até a âncora, sem recarregar.
async function refreshTab(tab) {
  if (tab.url.includes("#")) await chrome.tabs.reload(tab.id);
  else await chrome.tabs.update(tab.id, { url: tab.url });
}

async function clearIndexedDBAndRefresh(origin, tab) {
  await chrome.browsingData.remove({ origins: [origin] }, { indexedDB: true });
  await refreshTab(tab);
}

async function clearIndexedDB(tab) {
  const origin = requireHttpOrigin(tab.url);
  await clearIndexedDBAndRefresh(origin, tab);
  return t("indexedDbCleared", origin);
}

// Falha em páginas onde o Chrome não roda scripts, como a de erro de conexão.
async function clearSessionStorage(tabId) {
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: () => sessionStorage.clear(),
    });
    return true;
  } catch (err) {
    console.warn("sessionStorage não foi limpo:", err);
    return false;
  }
}

async function clearAllSiteData(tab) {
  const origin = requireHttpOrigin(tab.url);

  await chrome.browsingData.remove({ origins: [origin] }, SITE_DATA_TO_REMOVE);
  const sessionStorageCleared = await clearSessionStorage(tab.id);

  // Não pede permissão depois de apagar os dados. Sem ela, só "Limpar" remove o override.
  const canAccessCookies = await hasOriginPermission(origin);
  const overrideRemoved =
    canAccessCookies && (await removeTestCookie(origin, getSelectedTestCookieKey()));
  if (overrideRemoved) setTestCookieValueInput("");

  await chrome.tabs.reload(tab.id);

  if (!sessionStorageCleared) {
    throw new Error(t("sessionStorageError"));
  }

  return overrideRemoved ? t("siteDataAndOverrideCleared", origin) : t("siteDataCleared", origin);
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
  cookieValueEl.setAttribute("aria-invalid", String(hasError));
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
    throw new Error(t("invalidNumberError"));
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
  } catch (err) {
    console.warn("Não foi possível ler o cookie de override:", err);
  }
}

// "remove" gives the same answer when there is no cookie, so look for it first.
async function removeTestCookie(origin, cookieName) {
  if ((await readTestCookie(origin, cookieName)) === null) return false;

  const removed = await chrome.cookies.remove({ url: origin, name: cookieName });
  return Boolean(removed);
}

async function setTestCookie(tab) {
  const origin = requireHttpOrigin(tab.url);
  const cookieName = getSelectedTestCookieKey();
  const cookieValue = parseCookieIntegerValue(cookieValueEl.value);

  if (!(await requestOriginPermission(origin))) {
    throw new Error(t("permissionDeniedError"));
  }

  const cookie = await chrome.cookies.set({
    url: origin,
    name: cookieName,
    value: cookieValue,
    path: "/",
    sameSite: "lax",
    secure: origin.startsWith("https:"),
  });
  if (!cookie) throw new Error(t("setCookieError"));

  await clearIndexedDBAndRefresh(origin, tab);

  return t("cookieSet", cookieName, cookieValue, origin);
}

async function clearTestCookie(tab) {
  const origin = requireHttpOrigin(tab.url);
  const cookieName = getSelectedTestCookieKey();

  if (!(await requestOriginPermission(origin))) {
    throw new Error(t("permissionDeniedError"));
  }

  const removed = await removeTestCookie(origin, cookieName);

  setTestCookieValueInput("");
  await clearIndexedDBAndRefresh(origin, tab);

  return removed ? t("cookieRemoved", cookieName, origin) : t("cookieNotFound", cookieName, origin);
}

function requireGitHubIssue(tabUrl) {
  const issue = parseGitHubIssue(tabUrl);
  if (!issue) throw new Error(t("openIssueError"));
  return issue;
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
    throw new Error(inPane ? t("panelTitleError") : t("issueTitleError"));
  }
  return issueTitle;
}

async function generatePrText(tab) {
  const { issueId, inPane } = requireGitHubIssue(tab.url);
  const issueTitle = await readIssueTitle(tab.id, { inPane });

  // "Closes #id" faz o GitHub fechar a issue quando o PR é mergeado.
  await navigator.clipboard.writeText(`${issueTitle}\n\nCloses #${issueId}`);
  return t("prCopied");
}

// Só depende da URL: não precisa ler o DOM da issue.
function buildBranchName(tabUrl) {
  const { repo, issueId } = requireGitHubIssue(tabUrl);
  return getBranchName(repo, issueId);
}

async function copyBranchName(tab) {
  const branchName = buildBranchName(tab.url);

  await navigator.clipboard.writeText(branchName);
  return t("branchCopied", branchName);
}

async function copyBranchSwitchCommand(tab) {
  const branchName = buildBranchName(tab.url);

  await navigator.clipboard.writeText(`git switch -c ${branchName}`);
  return t("branchCommandCopied", branchName);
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

translatePopup();
syncTestCookieForm();
