// «Телевизор» — плагин Whisper: выбор телевизора или колонки DLNA в домашней сети (карточка в Настройках → Интеграции).
// Сам вывод (передача трека, пульт, громкость, следующий трек заранее) делает приложение (player/cast.js, dlna.rs) —
// плагин по разрешению «cast» ищет устройства, подключает и отключает: Whisper.cast.scan / connect / off / state.
(() => {
  "use strict";
  const W = window.Whisper;
  const $ = (id) => document.getElementById(id);
  const EN = {
    "Телевизор": "TV", "Подключение к телевизору": "Connect to a TV",
    "Телевизор или колонка с DLNA в той же сети. Звук идёт из телевизора, управлять можно и в приложении, и с пульта.":
      "A TV or speaker with DLNA on the same network. Sound comes from the TV; control it in the app or with the remote.",
    "Найти телевизоры": "Find TVs", "Поиск…": "Searching…", "Отключить": "Disconnect", "Поиск в сети…": "Searching the network…",
    "Звук идёт на «{}»": "Sound is going to “{}”", "Найденные устройства:": "Devices found:",
    "Не найдено. Телевизор должен быть включён и в той же сети.": "Nothing found. The TV must be on and on the same network.",
    "Прошлое подключение — «{}»": "Last connection — “{}”", "Не удалось: {}": "Failed: {}",
    "Нет разрешения «Вывод на телевизор» — включи его в Настройки → Приложение → «Плагины» → «Разрешения…».":
      "No “Casting to a TV” permission — turn it on in Settings → App → “Plugins” → “Permissions…”.",
  };
  const t = (s, ...a) => { let o = W.lang === "en" && EN[s] ? EN[s] : s; for (const v of a) o = o.replace("{}", v); return o; };
  let st = null, busy = false;

  function paint() {
    const s = st || { device: null, found: [], scanning: false, scanned: false, last: "" };
    const dev = s.device, scanning = s.scanning || busy;
    const list = $("list");
    list.textContent = "";
    const all = dev && !s.found.some((f) => f.id === dev.id) ? [dev, ...s.found] : s.found;
    for (const d of all) {
      const on = dev?.id === d.id;
      const b = document.createElement("button");
      b.type = "button"; b.className = "dev" + (on ? " on" : "");
      b.setAttribute("role", "radio"); b.setAttribute("aria-checked", on ? "true" : "false");
      const dot = document.createElement("i"); dot.className = "dot";
      const n = document.createElement("span"); n.className = "name"; n.textContent = d.name;
      b.append(dot, n);
      if (d.model && d.model !== d.name) { const m = document.createElement("small"); m.textContent = d.model; b.append(m); }
      b.onclick = () => run(on ? W.cast.off() : W.cast.connect(d.id));
      list.append(b);
    }
    $("scan").disabled = scanning;
    $("scan").textContent = t(scanning ? "Поиск…" : "Найти телевизоры");
    $("off").hidden = !dev;
    $("off").textContent = t("Отключить");
    const note = $("note");
    note.textContent = scanning ? t("Поиск в сети…")
      : dev ? t("Звук идёт на «{}»", dev.name)
      : s.found.length ? t("Найденные устройства:")
      : s.scanned ? t("Не найдено. Телевизор должен быть включён и в той же сети.")
      : s.last ? t("Прошлое подключение — «{}»", s.last) : "";
    note.classList.toggle("on", !!dev && !scanning);
  }
  async function run(p) {
    busy = true; paint();
    try { st = await p; } catch (e) { W.toast(t("Не удалось: {}", String(e?.message || e))); }
    busy = false; paint();
  }
  const refresh = () => W.cast.state().then((s) => { st = s; paint(); }).catch(() => {});
  function translate() {
    document.title = t("Телевизор");
    document.querySelector(".hint").textContent = t("Телевизор или колонка с DLNA в той же сети. Звук идёт из телевизора, управлять можно и в приложении, и с пульта.");
    $("list").setAttribute("aria-label", t("Телевизор"));
  }

  $("scan").onclick = () => run(W.cast.scan());
  $("off").onclick = () => run(W.cast.off());
  W.on("cast", (s) => { if (s) { st = s; paint(); } });
  // без разрешения «cast» искать нечем: кнопки прячутся, вместо них — подсказка
  W.on("permissions", () => {
    const ok = W.can("cast");
    for (const id of ["list", "scan", "off", "note"]) $(id).hidden = !ok || (id === "off" && !st?.device);
    $("denied").hidden = ok;
    $("denied").textContent = t("Нет разрешения «Вывод на телевизор» — включи его в Настройки → Приложение → «Плагины» → «Разрешения…».");
    if (ok) paint();
  });
  W.on("theme", () => { translate(); paint(); });
  // карточку впервые показали и ещё ничего не искали — сразу ищем
  W.on("show", async () => { if (!W.can("cast")) return; await refresh(); if (st && !st.scanned && !st.scanning && !st.device) run(W.cast.scan()); });
  paint();
  refresh();
})();
