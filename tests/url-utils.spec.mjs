import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import vm from "node:vm";

// The extension uses classic scripts, so the functions are read from a context instead of imported.
const context = vm.createContext({ URL });
for (const file of ["shared-constants.js", "url-utils.js"]) {
  vm.runInContext(readFileSync(new URL(`../${file}`, import.meta.url), "utf8"), context);
}

const { getBranchName, getHttpOrigin, getOriginPermissionPattern, isTestCookieValue } = context;
const parseGitHubIssue = (url) => {
  const issue = context.parseGitHubIssue(url);
  return issue && { ...issue };
};

const ISSUE = { owner: "acme", repo: "hero-desktop", issueId: "13" };

describe("GetHttpOrigin", () => {
  it("should return the origin of http and https pages", () => {
    assert.equal(getHttpOrigin("http://localhost:3000/a#b"), "http://localhost:3000");
    assert.equal(getHttpOrigin("https://example.com/a?b=1"), "https://example.com");
  });

  for (const url of ["chrome://extensions", "file:///tmp/a.html", "about:blank", "", undefined]) {
    it(`should return null for "${url}"`, () => assert.equal(getHttpOrigin(url), null));
  }
});

describe("GetOriginPermissionPattern", () => {
  it("should leave the port out", () => {
    assert.equal(getOriginPermissionPattern("http://localhost:3000"), "http://localhost/*");
    assert.equal(getOriginPermissionPattern("https://example.com"), "https://example.com/*");
  });
});

describe("ParseGitHubIssue", () => {
  for (const suffix of ["", "/", "?a=1", "#issuecomment-1"]) {
    it(`should read an issue page ending in "${suffix}"`, () => {
      const issue = parseGitHubIssue(`https://github.com/acme/hero-desktop/issues/13${suffix}`);
      assert.deepEqual(issue, { ...ISSUE, inPane: false });
    });
  }

  it("should read an issue open in the project panel", () => {
    const url = "https://github.com/orgs/acme/projects/1?pane=issue&issue=acme%7Chero-desktop%7C13";
    assert.deepEqual(parseGitHubIssue(url), { ...ISSUE, inPane: true });
  });

  for (const url of [
    "https://example.com/github.com/acme/hero-desktop/issues/13",
    "https://notgithub.com/acme/hero-desktop/issues/13",
    "https://github.com/acme/hero-desktop/pull/13",
    "https://github.com/acme/hero-desktop/issues",
    "https://github.com/orgs/acme/projects/1",
    "not a url",
  ]) {
    it(`should return null for "${url}"`, () => assert.equal(parseGitHubIssue(url), null));
  }
});

describe("GetBranchName", () => {
  for (const [repo, initials] of [
    ["hero-desktop", "hd"],
    ["meu_repo", "mr"],
    ["backend", "ba"],
    ["next.js", "ne"],
    [".github", "gi"],
    [".github-private", "gp"],
  ]) {
    it(`should start with "${initials}" for "${repo}"`, () => {
      assert.equal(getBranchName(repo, "13"), `${initials}/issue-13/replace_name`);
    });
  }
});

describe("IsTestCookieValue", () => {
  it("should accept only digits", () => {
    assert.equal(isTestCookieValue("42"), true);
    for (const value of ["", "4a", "-1", null, undefined]) assert.equal(isTestCookieValue(value), false);
  });
});
