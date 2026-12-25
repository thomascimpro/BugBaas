import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync("src/services/i18n.tsx", "utf8");
const starts = ["nl", "en", "fr"].map((language) => source.search(new RegExp(`\\nconst ${language}:`)));

function texts(from: number, to?: number): Map<string, string> {
  return new Map([...source.slice(from, to).matchAll(/\n  "([\w.]+)": "((?:[^"\\]|\\.)*)"/g)].map((match) => [match[1], match[2]]));
}

const [nl, en, fr] = [texts(starts[0], starts[1]), texts(starts[1], starts[2]), texts(starts[2])];
const fields = (value: string) => [...new Set(value.match(/\{\w+\}/g) ?? [])].sort().join();

test("every language fills in the same fields", () => {
  const wrong: string[] = [];
  for (const [key, value] of nl) {
    for (const other of [en.get(key), fr.get(key)]) {
      if (other !== undefined && fields(other) !== fields(value)) wrong.push(`${key}: ${value} <> ${other}`);
    }
  }
  assert.ok(nl.size > 500);
  assert.deepEqual(wrong, []);
});
