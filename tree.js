// Reine Logik ohne Browser-Schnittstellen: Adressen zerlegen und als Baum ordnen.
const Tree = (() => {
  const decode = text => { try { return decodeURIComponent(text); } catch { return text; } };

  // { host, parts }: Pfadteile, danach Suchteil und Anker als eigene Blätter
  function split(url) {
    let u;
    try { u = new URL(url); } catch { return { host: url, parts: ["/"] }; }
    const host = u.host.replace(/^www\./, "") || u.protocol;
    const parts = u.pathname.split("/").filter(Boolean).map(decode);
    const tail = u.search + u.hash;
    if (tail.length > 1) parts.push(decode(tail));
    return { host, parts: parts.length ? parts : ["/"] };
  }

  const node = (key, name) => ({ key, name, kids: new Map(), own: [], visits: [] });
  const child = (parent, name) => {
    let kid = parent.kids.get(name);
    if (!kid) parent.kids.set(name, kid = node(JSON.stringify([parent.key, name]), name));
    return kid;
  };
  const join = (a, b) => a + (/^[?#]/.test(b) ? "" : "/") + b;

  // Ordner ohne eigenen Besuch und mit nur einem Kind verschmelzen mit diesem: /docs/api/history
  function squash(parent, isRoot) {
    for (const [name, first] of parent.kids) {
      let kid = first;
      while (!isRoot && !kid.own.length && kid.kids.size === 1) {
        const [only] = kid.kids.values();
        only.name = join(kid.name, only.name);
        kid = only;
      }
      parent.kids.set(name, kid);
      squash(kid, false);
    }
  }

  // visits: neueste zuerst, jeweils mit host und parts
  function build(visits) {
    const root = node("", "");
    for (const visit of visits) {
      let at = child(root, visit.host);
      at.visits.push(visit);
      for (const part of visit.parts) {
        at = child(at, part);
        at.visits.push(visit);
      }
      at.own.push(visit);
    }
    squash(root, true);
    return root;
  }

  const sorts = {
    last: (a, b) => b.visits[0].t - a.visits[0].t,
    count: (a, b) => b.visits.length - a.visits.length || sorts.last(a, b),
    name: (a, b) => a.name.localeCompare(b.name, "de", { numeric: true }),
  };
  const order = (parent, sort) => [...parent.kids.values()].sort(sorts[sort]);

  // Text für eine CSV-Zelle; führende Formelzeichen werden für Tabellenprogramme entschärft
  const cell = value => `"${String(value).replace(/^[=+\-@\t\r]/, "'$&").replaceAll('"', '""')}"`;

  return { split, build, order, cell };
})();
if (typeof module !== "undefined") module.exports = Tree;
