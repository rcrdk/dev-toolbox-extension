importScripts("shared-constants.js");

function getOriginPermissionPattern(url) {
  return `${new URL(url).origin}/*`;
}

async function updateBadgeForTab(tabId, url) {
  try {
    if (!url || !url.startsWith("http")) {
      await chrome.action.setBadgeText({ tabId, text: "" });
      return;
    }

    const pattern = getOriginPermissionPattern(url);
    const granted = await chrome.permissions.contains({ origins: [pattern] });
    if (!granted) {
      await chrome.action.setBadgeText({ tabId, text: "" });
      return;
    }

    const origin = new URL(url).origin;
    const cookies = await Promise.all(
      TEST_COOKIE_KEYS.map((name) => chrome.cookies.get({ url: origin, name }))
    );
    const count = cookies.filter((cookie) => isTestCookieValue(cookie?.value)).length;

    await chrome.action.setBadgeText({ tabId, text: count > 0 ? String(count) : "" });
    if (count > 0) {
      await chrome.action.setBadgeBackgroundColor({ tabId, color: BADGE_COLOR });
    }
  } catch {
  }
}

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === "complete") {
    updateBadgeForTab(tabId, tab.url);
  }
});

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  const tab = await chrome.tabs.get(tabId);
  updateBadgeForTab(tabId, tab.url);
});

chrome.cookies.onChanged.addListener(async ({ cookie }) => {
  if (!TEST_COOKIE_KEYS.includes(cookie.name)) return;

  const tabs = await chrome.tabs.query({ url: `*://${cookie.domain.replace(/^\./, "")}/*` });
  for (const tab of tabs) {
    updateBadgeForTab(tab.id, tab.url);
  }
});
