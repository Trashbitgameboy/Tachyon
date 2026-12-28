import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const Tree = createRequire(import.meta.url)("../tree.js");
const visit = (t, url) => ({ t, url, ...Tree.split(url) });

test("zerlegt Adressen", () => {
  assert.deepEqual(Tree.split("https://www.a.de/x/y%20z/?q=%C3%BC#k"), { host: "a.de", parts: ["x", "y z", "?q=ü#k"] });
  assert.deepEqual(Tree.split("https://a.de"), { host: "a.de", parts: ["/"] });
  assert.deepEqual(Tree.split("https://a.de/%E0%A4%A"), { host: "a.de", parts: ["%E0%A4%A"] });
});
test("Unterseiten liegen unter ihrer Seite, leere Ordner werden zusammengefasst", () => {
  const root = Tree.build([visit(3, "https://a.de/p/issues/14"), visit(2, "https://a.de/p/issues"), visit(1, "https://a.de/docs/api/history")]);
  const [site] = Tree.order(root, "last");
  assert.equal(site.visits.length, 3);
  assert.deepEqual(Tree.order(site, "name").map(kid => kid.name), ["docs/api/history", "p/issues"]);
  const issues = Tree.order(site, "last")[0];
  assert.equal(issues.own.length, 1);
  assert.deepEqual([...issues.kids.keys()], ["14"]);
});
test("CSV entschärft Formeln und Anführungszeichen", () => {
  assert.equal(Tree.cell('=1+"a"'), `"'=1+""a"""`);
});
