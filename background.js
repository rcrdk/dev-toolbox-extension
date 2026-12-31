importScripts("shared-constants.js", "url-utils.js");

async function updateBadgeForTab(tabId, url) {
  try {
    const origin = getHttpOrigin(url);
    if (!origin) {
      await chrome.action.setBadgeText({ tabId, text: "" });
      return;
    }

    const pattern = getOriginPermissionPattern(origin);
    const granted = await chrome.permissions.contains({ origins: [pattern] });
    if (!granted) {
      await chrome.action.setBadgeText({ tabId, text: "" });
      return;
    }

    const cookies = await Promise.all(
      TEST_COOKIE_KEYS.map((name) => chrome.cookies.get({ url: origin, name }))
    );
    const count = cookies.filter((cookie) => isTestCookieValue(cookie?.value)).length;

    await chrome.action.setBadgeText({ tabId, text: count > 0 ? String(count) : "" });
    if (count > 0) {
      await chrome.action.setBadgeBackgroundColor({ tabId, color: BADGE_COLOR });
    }
  } catch (err) {
    console.warn("Não foi possível atualizar o badge:", err);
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
