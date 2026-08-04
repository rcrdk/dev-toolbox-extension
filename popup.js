const GITHUB_ISSUE_REGEX = /github\.com\/([^/]+)\/([^/]+)\/issues\/(\d+)/;

document.getElementById("clear-idb").addEventListener("click", clearIndexedDB);
document.getElementById("clear-site-data").addEventListener("click", clearAllSiteData);
document.getElementById("set-user-id").addEventListener("click", setTestCookie);
document.getElementById("clear-user-id").addEventListener("click", clearTestCookie);
document.getElementById("test-cookie-key").addEventListener("change", syncTestCookieForm);
document.getElementById("test-cookie-value").addEventListener("input", onTestCookieValueInput);
document.getElementById("gen-pr").addEventListener("click", generatePrText);
document.getElementById("gen-branch").addEventListener("click", generateBranchPrefix);

const SITE_DATA_TO_REMOVE = {
  cache: true,
  cacheStorage: true,
  fileSystems: true,
  indexedDB: true,
  localStorage: true,
  serviceWorkers: true,
  webSQL: true,
};

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

function showStatus(message, isError = false) {
  const el = document.getElementById("status");
  el.textContent = message;
  el.className = isError ? "status status--error" : "status status--success";
  el.hidden = !message;
}

function closePopupAfterDelay() {
  setTimeout(() => window.close(), 1500);
}

async function reloadHttpTab(tab) {
  if (tab.url.startsWith("http")) {
    await chrome.tabs.reload(tab.id);
  }
}

async function redirectHttpTab(tab) {
  if (tab.url.startsWith("http")) {
    await chrome.tabs.update(tab.id, { url: tab.url });
  }
}

async function clearIndexedDBAndRedirect(tab) {
  const origin = new URL(tab.url).origin;
  await chrome.browsingData.remove({ origins: [origin] }, { indexedDB: true });
  await redirectHttpTab(tab);
  return origin;
}

async function clearIndexedDB() {
  try {
    const tab = await getActiveTab();
    if (!tab?.url) throw new Error("Aba sem URL válida.");

    const origin = new URL(tab.url).origin;

    await clearIndexedDBAndRedirect(tab);

    showStatus(`IndexedDB limpo · ${origin}`);
    closePopupAfterDelay();
  } catch (err) {
    showStatus(`Erro: ${err.message}`, true);
  }
}

async function clearAllSiteData() {
  try {
    const tab = await getActiveTab();
    if (!tab?.url) throw new Error("Aba sem URL válida.");
    if (!tab.url.startsWith("http")) {
      throw new Error("Só funciona em páginas http(s).");
    }

    const origin = new URL(tab.url).origin;

    await chrome.browsingData.remove(
      { origins: [origin] },
      SITE_DATA_TO_REMOVE
    );

    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => sessionStorage.clear(),
    });

    const overrideRemoved = await removeTestCookie(tab, getSelectedTestCookieKey());
    if (overrideRemoved) {
      setTestCookieValueInput("");
    }
    await updateOverrideBadge(tab);

    await reloadHttpTab(tab);

    const overrideNote = overrideRemoved ? " · override removido" : "";
    showStatus(`Storage limpo · cookies de sessão mantidos${overrideNote} · ${origin}`);
    closePopupAfterDelay();
  } catch (err) {
    showStatus(`Erro: ${err.message}`, true);
  }
}

function getSelectedTestCookieKey() {
  return document.getElementById("test-cookie-key").value;
}

function setTestCookieValueInput(value) {
  document.getElementById("test-cookie-value").value = value;
  setTestCookieValueError(false);
}

function setTestCookieValueError(hasError) {
  document.getElementById("test-cookie-value").classList.toggle("field__input--error", hasError);
  document.getElementById("test-cookie-value-label").classList.toggle("field__label--error", hasError);
}

function onTestCookieValueInput(event) {
  event.target.value = event.target.value.replace(/[^0-9]/g, "").slice(0, 4);
  setTestCookieValueError(false);
}

function parseCookieIntegerValue(raw) {
  const trimmed = String(raw).trim();
  if (!/^\d+$/.test(trimmed)) {
    setTestCookieValueError(true);
    throw new Error("Informe um número inteiro.");
  }
  return trimmed;
}
function getOriginPermissionPattern(tabUrl) {
  return `${new URL(tabUrl).origin}/*`;
}

async function ensureOriginPermission(tabUrl) {
  if (!tabUrl.startsWith("http")) {
    throw new Error("Só funciona em páginas http(s).");
  }

  const pattern = getOriginPermissionPattern(tabUrl);
  const granted = await chrome.permissions.contains({ origins: [pattern] });
  if (granted) return true;

  return chrome.permissions.request({ origins: [pattern] });
}

function getTestUserIdCookieTarget(tabUrl) {
  let url;
  try {
    url = new URL(tabUrl);
  } catch {
    return null;
  }

  if (!url.protocol.startsWith("http")) return null;

  return {
    url: url.origin,
    secure: url.protocol === "https:",
  };
}

async function getTestCookie(tab, cookieName) {
  const target = getTestUserIdCookieTarget(tab.url);
  if (!target) return null;

  const pattern = getOriginPermissionPattern(tab.url);
  if (!(await chrome.permissions.contains({ origins: [pattern] }))) return null;

  const cookie = await chrome.cookies.get({
    url: target.url,
    name: cookieName,
  });

  return cookie?.value ?? null;
}

async function syncTestCookieForm() {
  try {
    const tab = await getActiveTab();
    if (!tab?.url) return;

    const cookieName = getSelectedTestCookieKey();
    const currentValue = await getTestCookie(tab, cookieName);
    if (currentValue && /^\d+$/.test(currentValue)) {
      setTestCookieValueInput(currentValue);
    } else {
      setTestCookieValueInput("");
    }

    await updateOverrideBadge(tab);
  } catch {
  }
}

async function updateOverrideBadge(tab) {
  try {
    if (!tab?.id || !tab?.url) return;

    let count = 0;
    for (const key of TEST_COOKIE_KEYS) {
      const value = await getTestCookie(tab, key);
      if (value && /^\d+$/.test(value)) count++;
    }

    await chrome.action.setBadgeText({ tabId: tab.id, text: count > 0 ? String(count) : "" });
    await chrome.action.setBadgeBackgroundColor({ tabId: tab.id, color: "#d93025" });
  } catch {
  }
}

async function removeTestCookie(tab, cookieName, { requirePermission = false } = {}) {
  const target = getTestUserIdCookieTarget(tab.url);
  if (!target) return false;

  const granted = await ensureOriginPermission(tab.url);
  if (!granted) {
    if (requirePermission) throw new Error("Permissão negada.");
    return false;
  }

  return chrome.cookies.remove({
    url: target.url,
    name: cookieName,
  });
}

async function setTestCookie() {
  try {
    const tab = await getActiveTab();
    if (!tab?.url) throw new Error("Aba sem URL válida.");

    const cookieName = getSelectedTestCookieKey();
    const cookieValue = parseCookieIntegerValue(
      document.getElementById("test-cookie-value").value
    );

    const target = getTestUserIdCookieTarget(tab.url);
    if (!target) {
      showStatus("Só funciona em páginas http(s).", true);
      return;
    }

    if (!(await ensureOriginPermission(tab.url))) {
      showStatus("Permissão negada.", true);
      return;
    }

    const details = {
      url: target.url,
      name: cookieName,
      value: cookieValue,
      path: "/",
      sameSite: "lax",
      secure: target.secure,
    };

    const cookie = await chrome.cookies.set(details);
    if (!cookie) throw new Error("Não foi possível definir o cookie.");
    await updateOverrideBadge(tab);

    const origin = await clearIndexedDBAndRedirect(tab);
    showStatus(`${cookieName}=${cookieValue} · IndexedDB limpo · ${origin}`);
    closePopupAfterDelay();
  } catch (err) {
    showStatus(`Erro: ${err.message}`, true);
  }
}

async function clearTestCookie() {
  try {
    const tab = await getActiveTab();
    if (!tab?.url) throw new Error("Aba sem URL válida.");

    const cookieName = getSelectedTestCookieKey();

    const target = getTestUserIdCookieTarget(tab.url);
    if (!target) {
      showStatus("Só funciona em páginas http(s).", true);
      return;
    }

    const removed = await removeTestCookie(tab, cookieName, {
      requirePermission: true,
    });

    setTestCookieValueInput("");
    await updateOverrideBadge(tab);

    const origin = await clearIndexedDBAndRedirect(tab);

    if (removed) {
      showStatus(`${cookieName} removido · IndexedDB limpo · ${origin}`);
    } else {
      showStatus(`${cookieName} não encontrado · IndexedDB limpo · ${origin}`);
    }
    closePopupAfterDelay();
  } catch (err) {
    showStatus(`Erro: ${err.message}`, true);
  }
}

function getRepoInitials(repoName) {
  const parts = repoName.split(/[-_]/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return repoName.slice(0, 2).toUpperCase();
}

function parseGitHubIssue(url) {
  const match = url.match(GITHUB_ISSUE_REGEX);
  if (!match) return null;
  const [, owner, repo, issueId] = match;
  return { owner, repo, issueId };
}

function getBranchPrefix(repoName, issueId) {
  const initials = getRepoInitials(repoName).toLowerCase();
  return `stage-${initials}${issueId}`;
}

async function generatePrText() {
  try {
    const tab = await getActiveTab();
    if (!tab?.url) throw new Error("Aba sem URL válida.");

    const issue = parseGitHubIssue(tab.url);
    if (!issue) {
      showStatus("Abra uma issue do GitHub.", true);
      return;
    }

    const { owner, repo, issueId } = issue;

    const [{ result: issueTitle }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        const el =
          document.querySelector("bdi.js-issue-title") ||
          document.querySelector('[data-testid="issue-title"]') ||
          document.querySelector("h1");
        if (el) return el.textContent.trim();
        return document.title.split("·")[0].trim();
      },
    });

    if (!issueTitle) throw new Error("Não foi possível ler o título da issue.");

    const initials = getRepoInitials(repo);
    const code = `${initials}-${issueId}`;
    const issueUrl = `https://github.com/${owner}/${repo}/issues/${issueId}`;

    const text = `${code} | ${issueTitle}\n\n[${code}](${issueUrl})`;

    await navigator.clipboard.writeText(text);
    showStatus("PR copiado ✅");
    closePopupAfterDelay();
  } catch (err) {
    showStatus(`Erro: ${err.message}`, true);
  }
}

async function generateBranchPrefix() {
  try {
    const tab = await getActiveTab();
    if (!tab?.url) throw new Error("Aba sem URL válida.");

    const issue = parseGitHubIssue(tab.url);
    if (!issue) {
      showStatus("Abra uma issue do GitHub.", true);
      return;
    }

    const branchPrefix = getBranchPrefix(issue.repo, issue.issueId);

    await navigator.clipboard.writeText(branchPrefix);
    showStatus(`Prefixo copiado · ${branchPrefix}`);
    closePopupAfterDelay();
  } catch (err) {
    showStatus(`Erro: ${err.message}`, true);
  }
}

syncTestCookieForm();
