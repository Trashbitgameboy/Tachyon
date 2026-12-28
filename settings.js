// Einstellungen: Skins, Darstellung, Baum-Optionen, Archiv/Backup, Ignorier-Liste und SFW-Filterliste
const Settings = (() => {
  const el = id => document.getElementById(id);
  const t = I18n.t;
  const SKINS = {
    klassisch: [t("skinKlassischTitle"), t("skinKlassischDesc")],
    schwebend: [t("skinSchwebendTitle"), t("skinSchwebendDesc")],
    zettel: [t("skinZettelTitle"), t("skinZettelDesc")],
    fokus: [t("skinFokusTitle"), t("skinFokusDesc")],
  };
  const HUES = [195, 150, 110, 75, 45, 20, 330, 300, 255];
  const hue = host => HUES[[...host].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) >>> 0, 7) % HUES.length];

  const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const write = (key, val) => { try { localStorage.setItem(key, val); } catch {} };

  /* ---------- Skins ---------- */

  const SKIN = "tachyon.skin";
  function applySkin(name) {
    const skin = Object.hasOwn(SKINS, name ?? "") ? name : "klassisch";
    document.documentElement.dataset.skin = skin;
    for (const button of el("skins").children) button.setAttribute("aria-pressed", button.dataset.skinName === skin);
  }
  el("skins").innerHTML = Object.entries(SKINS)
    .map(([name, [title, text]]) => `<button data-skin-name="${name}"><b>${title}</b><small>${text}</small></button>`).join("");
  el("skins").onclick = event => {
    const button = event.target.closest("button");
    if (!button) return;
    write(SKIN, button.dataset.skinName);
    applySkin(button.dataset.skinName);
  };
  applySkin(read(SKIN));

  /* ---------- Darstellung (Hell / Dunkel / System) ---------- */

  const THEME = "tachyon.theme";
  function applyTheme(name) {
    const theme = ["system", "light", "dark"].includes(name) ? name : "system";
    if (theme === "system") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
    for (const button of el("themes").children) button.setAttribute("aria-pressed", button.dataset.theme === theme);
  }
  el("themes").onclick = event => {
    const button = event.target.closest("button");
    if (!button) return;
    write(THEME, button.dataset.theme);
    applyTheme(button.dataset.theme);
  };
  applyTheme(read(THEME));

  /* ---------- Baum-Optionen ---------- */

  const OPT_SUB = "tachyon.subdomains";
  const OPT_TRK = "tachyon.tracking";
  const treeOptions = () => ({
    groupSubdomains: read(OPT_SUB) === "1",
    cleanTracking: read(OPT_TRK) !== "0",
  });

  /* ---------- SFW-Filterliste & Ignorier-Liste ---------- */

  const LISTS = { terms: ["tachyon.terms", Safe.TERMS], sites: ["tachyon.sites", Safe.SITES] };
  const IGNORE_SITES = "tachyon.ignore.sites";
  const IGNORE_SKIP = "tachyon.ignore.skip";

  const list = name => {
    const [key, preset] = LISTS[name], saved = read(key);
    return saved === null ? preset : Safe.lines(saved);
  };
  const ignoreSites = () => Safe.lines(read(IGNORE_SITES) ?? "");
  const ignoreSkip = () => read(IGNORE_SKIP) === "1";

  const matcher = () => Safe.matcher(list("terms"), list("sites"));
  const ignoreMatcher = () => {
    const sites = ignoreSites();
    return sites.length ? Safe.matcher([], sites) : () => false;
  };

  let changed = false, onChange = () => {}, onOpen = () => {};
  const syncIgnoreMeta = () => DB.setMeta("ignoreConfig", { sites: ignoreSites(), skipRecord: ignoreSkip() }).catch(() => {});

  const fill = () => {
    for (const name in LISTS) el(`list-${name}`).value = list(name).join("\n");
    el("list-ignore").value = ignoreSites().join("\n");
    el("ignore-skip").checked = ignoreSkip();
    const opts = treeOptions();
    el("opt-subdomains").checked = opts.groupSubdomains;
    el("opt-tracking").checked = opts.cleanTracking;
  };

  el("opt-subdomains").onchange = e => { write(OPT_SUB, e.target.checked ? "1" : "0"); changed = true; };
  el("opt-tracking").onchange = e => { write(OPT_TRK, e.target.checked ? "1" : "0"); changed = true; };

  el("list-ignore").oninput = () => {
    write(IGNORE_SITES, Safe.lines(el("list-ignore").value).join("\n"));
    syncIgnoreMeta();
    changed = true;
  };
  el("ignore-skip").onchange = e => {
    write(IGNORE_SKIP, e.target.checked ? "1" : "0");
    syncIgnoreMeta();
  };

  for (const name in LISTS) el(`list-${name}`).oninput = () => {
    const [key, preset] = LISTS[name], text = Safe.lines(el(`list-${name}`).value).join("\n");
    if (text === preset.join("\n")) localStorage.removeItem(key); else write(key, text);
    changed = true;
  };
  el("preset").onclick = () => {
    for (const name in LISTS) localStorage.removeItem(LISTS[name][0]);
    changed = true;
    fill();
  };

  const dialog = el("settings");
  el("gear").onclick = () => {
    fill();
    el("filter").open = false;
    el("ignore").open = false;
    dialog.showModal();
    onOpen();
  };
  el("close").onclick = () => dialog.close();
  dialog.onclick = event => { if (event.target === dialog) dialog.close(); };
  dialog.onclose = () => { if (changed) { changed = false; onChange(); } };

  return {
    hue,
    matcher,
    ignoreMatcher,
    treeOptions,
    set onChange(callback) { onChange = callback; },
    set onOpen(callback) { onOpen = callback; },
  };
})();
