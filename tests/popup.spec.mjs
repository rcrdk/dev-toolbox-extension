import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import vm from "node:vm";

const ORIGIN = "http://localhost:3000";
const COOKIE_NAME = "@DEV:USER_ID_OVERRIDE";

const createElement = () => ({
  addEventListener() {},
  classList: { toggle() {} },
  dataset: {},
  setAttribute() {},
  value: "",
});

// Like Chrome, "remove" answers with the cookie's details even when there was no cookie.
const createCookies = (jar) => ({
  get: async ({ name }) => (jar.has(name) ? { name, value: jar.get(name) } : null),
  remove: async ({ name, url }) => {
    jar.delete(name);
    return { name, url, storeId: "0" };
  },
});

const loadPopup = (jar) => {
  const context = vm.createContext({
    URL,
    chrome: {
      cookies: createCookies(jar),
      i18n: { getMessage: (name) => name },
      tabs: { query: async () => [] },
    },
    document: { documentElement: {}, getElementById: createElement, querySelectorAll: () => [] },
  });

  for (const file of ["shared-constants.js", "url-utils.js", "popup.js"]) {
    vm.runInContext(readFileSync(new URL(`../${file}`, import.meta.url), "utf8"), context);
  }

  return context;
};

describe("RemoveTestCookie", () => {
  it("should remove the cookie and return true when it exists", async () => {
    const jar = new Map([[COOKIE_NAME, "12"]]);

    assert.equal(await loadPopup(jar).removeTestCookie(ORIGIN, COOKIE_NAME), true);
    assert.equal(jar.has(COOKIE_NAME), false);
  });

  it("should return false when the cookie does not exist", async () => {
    assert.equal(await loadPopup(new Map()).removeTestCookie(ORIGIN, COOKIE_NAME), false);
  });
});
