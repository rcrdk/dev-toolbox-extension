import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const readMessages = (locale) => JSON.parse(read(`_locales/${locale}/messages.json`));

const en = readMessages("en");
const ptBr = readMessages("pt_BR");

// The Chrome Web Store rejects longer descriptions.
const MAX_DESCRIPTION_LENGTH = 132;

const getUsedNames = () => {
  const patterns = [
    [read("popup.html"), /data-i18n(?:-placeholder)?="(\w+)"/g],
    [read("popup.js"), /\bt\("(\w+)"/g],
    [read("manifest.json"), /__MSG_(\w+)__/g],
  ];

  return new Set(patterns.flatMap(([text, pattern]) => [...text.matchAll(pattern)].map(([, name]) => name)));
};

const getPlaceholders = ({ message }) => (message.match(/\$\d/g) ?? []).sort();

describe("locales", () => {
  it("has the same messages in both languages", () => {
    assert.deepEqual(Object.keys(ptBr), Object.keys(en));
  });

  it("defines every message in use, and no other", () => {
    assert.deepEqual([...getUsedNames()].sort(), Object.keys(en).sort());
  });

  it("uses the same placeholders in both languages", () => {
    for (const name of Object.keys(en)) {
      assert.deepEqual(getPlaceholders(ptBr[name]), getPlaceholders(en[name]), name);
    }
  });

  it("keeps the description within the store limit", () => {
    for (const messages of [en, ptBr]) {
      assert.ok(messages.extensionDescription.message.length <= MAX_DESCRIPTION_LENGTH);
    }
  });
});
