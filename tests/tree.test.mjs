import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const Tree = createRequire(import.meta.url)("../tree.js");
const visit = (t, url, title = "", options = {}) => {
  const raw = Tree.split(url);
  const grouped = Tree.split(url, options);
  return { t, url, title, ...grouped, rawHost: raw.host, text: `${raw.host}/${raw.parts.join("/")} ${url} ${title}`.toLowerCase() };
};

test("zerlegt Adressen", () => {
  assert.deepEqual(Tree.split("https://www.a.de/x/y%20z/?q=%C3%BC#k"), { host: "a.de", parts: ["x", "y z", "?q=ü#k"] });
  assert.deepEqual(Tree.split("https://a.de"), { host: "a.de", parts: ["/"] });
  assert.deepEqual(Tree.split("https://a.de/%E0%A4%A"), { host: "a.de", parts: ["%E0%A4%A"] });
});

test("entfernt Tracking-Parameter optional", () => {
  assert.deepEqual(
    Tree.split("https://a.de/artikel?utm_source=news&id=42&fbclid=abc#top", { cleanTracking: true }),
    { host: "a.de", parts: ["artikel", "?id=42#top"] },
  );
  assert.deepEqual(
    Tree.split("https://a.de/artikel?utm_medium=mail&gclid=123", { cleanTracking: true }),
    { host: "a.de", parts: ["artikel"] },
  );
});

test("ermittelt Hauptdomain und bündelt Subdomains", () => {
  assert.equal(Tree.baseDomain("de.wikipedia.org"), "wikipedia.org");
  assert.equal(Tree.baseDomain("sub.foo.co.uk"), "foo.co.uk");
  assert.equal(Tree.baseDomain("foo.co.uk"), "foo.co.uk");
  assert.equal(Tree.baseDomain("127.0.0.1:8080"), "127.0.0.1:8080");
  assert.equal(Tree.baseDomain("localhost:3000"), "localhost:3000");

  assert.deepEqual(
    Tree.split("https://de.wikipedia.org/wiki/Tachyon", { groupSubdomains: true }),
    { host: "wikipedia.org", parts: ["de.wikipedia.org", "wiki", "Tachyon"] },
  );
  assert.deepEqual(
    Tree.split("https://wikipedia.org/wiki/Tachyon", { groupSubdomains: true }),
    { host: "wikipedia.org", parts: ["wiki", "Tachyon"] },
  );
});

test("Mehrwort-Suche und Operatoren", () => {
  const v1 = visit(3, "https://gist.github.com/user/123", "React Hooks Guide");
  const v2 = visit(2, "https://youtube.com/watch?v=1", "React Tutorial");
  const v3 = visit(1, "https://example.com/react", "Vue Guide");

  const q1 = Tree.compileQuery("react guide");
  assert.equal(q1.test(v1), true);
  assert.equal(q1.test(v2), false);
  assert.equal(q1.test(v3), true);

  const q2 = Tree.compileQuery('"react hooks" -youtube');
  assert.equal(q2.test(v1), true);
  assert.equal(q2.test(v2), false);

  const q3 = Tree.compileQuery("site:github.com title:hooks");
  assert.equal(q3.test(v1), true);
  assert.equal(q3.test(v2), false);
  assert.equal(q3.test(v3), false);

  const q4 = Tree.compileQuery("react -site:youtube.com");
  assert.equal(q4.test(v1), true);
  assert.equal(q4.test(v2), false);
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
