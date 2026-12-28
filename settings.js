// Einstellungen: Skins (abgeleitet von Tabzettel, Aussehen in skins.css) und SFW-Filterliste
const Settings = (() => {
  const el = id => document.getElementById(id);
  const SKINS = {
    klassisch: ["Klassisch", "Das bisherige Design"],
    schwebend: ["Schwebend", "Verlauf als eigene Fläche"],
    zettel: ["Zettel", "Jede Website hat eine Farbe"],
    fokus: ["Fokus", "Fast nur Text, Details erscheinen beim Überfahren"],
  };
  const HUES = [195, 150, 110, 75, 45, 20, 330, 300, 255];
  const hue = host => HUES[[...host].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) >>> 0, 7) % HUES.length];

  const read = key => { try { return localStorage.getItem(key); } catch { return null; } };

  /* ---------- Skins ---------- */

  const SKIN = "tachyon.skin";
  function apply(name) {
    const skin = Object.hasOwn(SKINS, name ?? "") ? name : "klassisch";
    document.documentElement.dataset.skin = skin;
    for (const button of el("skins").children) button.setAttribute("aria-pressed", button.dataset.skinName === skin);
  }
  el("skins").innerHTML = Object.entries(SKINS)
    .map(([name, [title, text]]) => `<button data-skin-name="${name}"><b>${title}</b><small>${text}</small></button>`).join("");
  el("skins").onclick = event => {
    const button = event.target.closest("button");
    if (!button) return;
    localStorage.setItem(SKIN, button.dataset.skinName);
    apply(button.dataset.skinName);
  };
  apply(read(SKIN));

  /* ---------- Filterliste ---------- */

  // Gespeichert werden nur Abweichungen, damit neue Vorgaben sonst weiter ankommen
  const LISTS = { terms: ["tachyon.terms", Safe.TERMS], sites: ["tachyon.sites", Safe.SITES] };
  const list = name => {
    const [key, preset] = LISTS[name], saved = read(key);
    return saved === null ? preset : Safe.lines(saved);
  };
  const matcher = () => Safe.matcher(list("terms"), list("sites"));

  let changed = false, onChange = () => {};
  const fill = () => { for (const name in LISTS) el(`list-${name}`).value = list(name).join("\n"); };
  for (const name in LISTS) el(`list-${name}`).oninput = () => {
    const [key, preset] = LISTS[name], text = Safe.lines(el(`list-${name}`).value).join("\n");
    if (text === preset.join("\n")) localStorage.removeItem(key); else localStorage.setItem(key, text);
    changed = true;
  };
  el("preset").onclick = () => {
    for (const name in LISTS) localStorage.removeItem(LISTS[name][0]);
    changed = true;
    fill();
  };

  const dialog = el("settings");
  el("gear").onclick = () => { fill(); el("filter").open = false; dialog.showModal(); };
  el("close").onclick = () => dialog.close();
  dialog.onclick = event => { if (event.target === dialog) dialog.close(); };
  dialog.onclose = () => { if (changed) { changed = false; onChange(); } };

  return { hue, matcher, set onChange(callback) { onChange = callback; } };
})();
