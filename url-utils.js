const GITHUB_HOSTNAME = "github.com";
const GITHUB_ISSUE_PATH_REGEX = /^\/([^/]+)\/([^/]+)\/issues\/(\d+)(?:\/|$)/;
const GITHUB_PANE_ISSUE_REGEX = /^([^|]+)\|([^|]+)\|(\d+)$/;

// Sufixo fixo: trocado à mão depois de colar.
const BRANCH_NAME_PLACEHOLDER = "replace_name";

function parseUrl(value) {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

function getHttpOrigin(tabUrl) {
  const url = parseUrl(tabUrl);
  if (!url || !["http:", "https:"].includes(url.protocol)) return null;
  return url.origin;
}

// Sem a porta: cookies valem para todas as portas do host, e o Chrome só avisa
// que um cookie mudou quando a permissão também não tem porta.
function getOriginPermissionPattern(origin) {
  const { protocol, hostname } = new URL(origin);
  return `${protocol}//${hostname}/*`;
}

// Board de project abre a issue num painel lateral: a URL não tem o path
// /issues/:id, e sim ?pane=issue&issue=owner|repo|number (com | encodado).
function parseProjectPaneIssue(url) {
  if (url.searchParams.get("pane") !== "issue") return null;

  const match = (url.searchParams.get("issue") ?? "").match(GITHUB_PANE_ISSUE_REGEX);
  if (!match) return null;

  const [, owner, repo, issueId] = match;
  return { owner, repo, issueId, inPane: true };
}

function parseGitHubIssue(tabUrl) {
  const url = parseUrl(tabUrl);
  if (url?.hostname !== GITHUB_HOSTNAME) return null;

  const match = url.pathname.match(GITHUB_ISSUE_PATH_REGEX);
  if (!match) return parseProjectPaneIssue(url);

  const [, owner, repo, issueId] = match;
  return { owner, repo, issueId, inPane: false };
}

// Iniciais das duas primeiras palavras do nome do repo: "hero-desktop" → "hd".
// O Git recusa branch que começa com ponto, então ".github" → "gi".
function getRepoInitials(repoName) {
  const words = repoName
    .split(/[-_]/)
    .map((word) => word.replace(/^\.+/, ""))
    .filter(Boolean);

  if (words.length >= 2) return (words[0][0] + words[1][0]).toLowerCase();
  return (words[0] ?? repoName).slice(0, 2).toLowerCase();
}

function getBranchName(repoName, issueId) {
  return `${getRepoInitials(repoName)}/issue-${issueId}/${BRANCH_NAME_PLACEHOLDER}`;
}
