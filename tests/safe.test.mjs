import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const Tree = require("../tree.js"), Safe = require("../safe.js");
const visit = (url, title = "") => ({ ...Tree.split(url), text: `${url} ${title}`.toLowerCase() });

test("Vorgaben erkennen pornografische Seiten", () => {
  const hit = Safe.matcher();
  for (const url of ["https://www.pornhub.com/", "https://de.xhamster.com/a", "https://m.chaturbate.com:443/", "https://sex.com/", "https://foo.xxx/", "https://google.com/search?q=free%20porn", "https://reddit.com/r/nsfw"])
    assert.equal(hit(visit(url)), true, url);
});
test("Vorgaben lassen andere Seiten stehen", () => {
  const hit = Safe.matcher();
  for (const url of ["https://essex.ac.uk/", "https://github.com/a", "https://notbeeg.com/", "https://heise.de/"])
    assert.equal(hit(visit(url)), false, url);
  assert.equal(hit(visit("https://youtube.com/watch", "Popcorn selbst machen")), false);
});
test("eigene Begriffe und Adressen", () => {
  const hit = Safe.matcher(["casino"], Safe.lines("https://www.Reddit.com/r/Beispiel/\n\n*.example.org\n"));
  for (const url of ["https://reddit.com/r/beispiel/comments/1", "https://old.reddit.com/r/Beispiel", "https://a.example.org/x", "https://mein-casino.de/"])
    assert.equal(hit(visit(url)), true, url);
  for (const url of ["https://reddit.com/r/beispiele", "https://reddit.com/", "https://pornhub.com/"])
    assert.equal(hit(visit(url)), false, url);
});
test("leere Listen blenden nichts aus", () => {
  assert.equal(Safe.matcher([], [])(visit("https://pornhub.com/")), false);
});
