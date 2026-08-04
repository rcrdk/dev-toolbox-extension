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
    let count = 0;
    for (const key of TEST_COOKIE_KEYS) {
      const cookie = await chrome.cookies.get({ url: origin, name: key });
      if (cookie?.value && /^\d+$/.test(cookie.value)) count++;
    }

    await chrome.action.setBadgeText({ tabId, text: count > 0 ? String(count) : "" });
    await chrome.action.setBadgeBackgroundColor({ tabId, color: "#d93025" });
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
