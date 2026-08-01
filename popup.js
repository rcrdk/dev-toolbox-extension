const GITHUB_ISSUE_REGEX = /github\.com\/([^/]+)\/([^/]+)\/issues\/(\d+)/;

document.getElementById("clear-idb").addEventListener("click", clearIndexedDB);
document.getElementById("clear-site-data").addEventListener("click", clearAllSiteData);
document.getElementById("gen-mr").addEventListener("click", generateMrText);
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

/**
 * 1) Limpa o IndexedDB da origin da aba ativa.
 */
async function clearIndexedDB() {
  try {
    const tab = await getActiveTab();
    if (!tab?.url) throw new Error("Aba sem URL válida.");

    const origin = new URL(tab.url).origin;

    await chrome.browsingData.remove(
      { origins: [origin] },
      { indexedDB: true }
    );

    await redirectHttpTab(tab);

    showStatus(`IndexedDB limpo · ${origin}`);
  } catch (err) {
    showStatus(`Erro: ${err.message}`, true);
  }
}

/**
 * Limpa storage da origin da aba ativa (IndexedDB, localStorage,
 * cache, service workers, etc.), mantendo cookies/sessão.
 * sessionStorage não é exposto pela browsingData API — limpo via script.
 */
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

    await reloadHttpTab(tab);

    showStatus(`Storage limpo · cookies mantidos · ${origin}`);
  } catch (err) {
    showStatus(`Erro: ${err.message}`, true);
  }
}

/**
 * Deriva as iniciais de 2 letras do nome do repo.
 * "meu-repo" -> "MR" | "backend" -> "BE"
 */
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
  return `stage-${initials}_${issueId}`;
}

/**
 * 2) Gera título + descrição do MR a partir de uma issue do GitHub
 * e copia tudo formatado para o clipboard.
 */
async function generateMrText() {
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
        // fallback: "Título · Issue #123 · owner/repo"
        return document.title.split("·")[0].trim();
      },
    });

    if (!issueTitle) throw new Error("Não foi possível ler o título da issue.");

    const initials = getRepoInitials(repo);
    const code = `${initials}-${issueId}`;
    const issueUrl = `https://github.com/${owner}/${repo}/issues/${issueId}`;

    const text = `${code} | ${issueTitle}\n\n[${code}](${issueUrl})`;

    await navigator.clipboard.writeText(text);
    showStatus("MR copiado ✅");
  } catch (err) {
    showStatus(`Erro: ${err.message}`, true);
  }
}

/**
 * Gera prefixo de branch (stage-{initials}_{issueId}) a partir de uma issue do GitHub.
 */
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
  } catch (err) {
    showStatus(`Erro: ${err.message}`, true);
  }
}
