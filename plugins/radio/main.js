// «Радио»: страница с радиостанциями по жанрам и вкладка «Радио» в «Жанрах и настроениях».
// Звук играет приложение (Whisper.radio): у страниц плагинов звука из сети нет (CSP), поток принимает Rust и отдаёт
// нижней панели — там название станции и что сейчас играет, «Играть/пауза» и громкость приложения.
// Адреса станций — только сайты из "radio" в plugin.json (каждый человек выдаёт при установке).
// Что запомнить, лежит в Whisper.storage["radio"]: избранное, свои станции, последняя станция.
const W = window.Whisper;
const $ = (s) => document.querySelector(s);
const T = (ru, en) => (W.lang === "en" ? en : ru);
const PLAY = "M8 5.5v13l11-6.5z", STOP = "M7 6h10v12H7z";
const HEART = '<svg viewBox="0 0 24 24"><path d="M12 20.5s-7.5-4.6-7.5-10.1A4.1 4.1 0 0 1 12 8a4.1 4.1 0 0 1 7.5 2.4c0 5.5-7.5 10.1-7.5 10.1Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
const TRASH = '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V5h4v2m-6 0 .7 12h6.6L16 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

let saved = { fav: [], custom: [], last: "" };
let filter = "all";                 // all | fav | custom | id жанра
let cur = null;                     // станция в эфире (или последняя)
let mode = "idle";                  // idle | loading | live | paused | error
let song = "", err = "", seq = 0;

const genreName = (id) => { const g = window.GENRES.find((x) => x.id === id); return g ? T(g.ru, g.en) : id; };
const all = () => window.STATIONS.concat(saved.custom.map((c) => ({ ...c, custom: true })));
const desc = (s) => (s.custom ? genreName(s.genre) : T(s.ru, s.en));
const persist = () => W.storage.set("radio", saved).catch(() => {});

function hue(str) { let h = 0; for (const c of str) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
function initials(name) {
  const w = name.replace(/[·—-]/g, " ").split(/\s+/).filter((x) => x && !/^(fm|radio)$/i.test(x));
  return ((w[0] || name)[0] + (w[1]?.[0] || "")).toUpperCase();
}
function logo(s, cls) {
  const d = document.createElement("div"); d.className = "logo" + (cls ? " " + cls : "");
  const h = hue(s.id), a = 25 + (h % 70), b = 20 + ((h >>> 8) % 70);
  d.style.setProperty("--c1", `color-mix(in srgb, var(--accent) ${a}%, var(--accent2, var(--accent)))`);
  d.style.setProperty("--c2", `color-mix(in srgb, var(--accent2, var(--accent)) ${b}%, var(--accent))`);
  if (!cls) { const c = document.createElement("span"); c.className = "ch"; c.textContent = initials(s.name); d.append(c); }
  for (let i = 0; i < 4; i++) d.append(document.createElement("i"));
  return d;
}

// ---------- список ----------
function chips() {
  const nav = $("#chips"); nav.replaceChildren();
  const list = all();
  const items = [["all", T("Все", "All"), list.length], ["fav", "♥ " + T("Избранное", "Favorites"), list.filter((s) => saved.fav.includes(s.id)).length]];
  for (const g of window.GENRES) items.push([g.id, T(g.ru, g.en), list.filter((s) => s.genre === g.id).length]);
  if (saved.custom.length) items.push(["custom", T("Свои", "Mine"), saved.custom.length]);
  for (const [id, label, n] of items) {
    const b = document.createElement("button"); b.type = "button"; b.className = "chip" + (filter === id ? " active" : "");
    b.append(label); const c = document.createElement("small"); c.textContent = n; b.append(c);
    b.onclick = () => { filter = id; render(); };
    nav.append(b);
  }
}
function card(s) {
  const el = document.createElement("div"); el.className = "st" + (cur?.id === s.id && mode !== "idle" ? " on" : "");
  const main = document.createElement("button"); main.type = "button"; main.className = "main"; main.title = s.name; main.setAttribute("aria-label", s.name);
  main.onclick = () => play(s);
  const txt = document.createElement("div"); txt.className = "txt";
  const nm = document.createElement("span"); nm.className = "nm"; nm.textContent = s.name;
  const ds = document.createElement("span"); ds.className = "ds"; ds.textContent = desc(s);
  txt.append(nm, ds);
  const tools = document.createElement("div"); tools.className = "tools";
  const fav = document.createElement("button"); fav.type = "button"; fav.innerHTML = HEART;
  fav.className = "fav" + (saved.fav.includes(s.id) ? " on" : ""); fav.title = T("В избранное", "Favorite");
  fav.onclick = () => { saved.fav = saved.fav.includes(s.id) ? saved.fav.filter((x) => x !== s.id) : [...saved.fav, s.id]; persist(); render(); publish(); };
  tools.append(fav);
  if (s.custom) {
    const del = document.createElement("button"); del.type = "button"; del.innerHTML = TRASH; del.title = T("Убрать станцию", "Remove");
    del.onclick = () => { if (cur?.id === s.id) halt(); saved.custom = saved.custom.filter((x) => x.id !== s.id); saved.fav = saved.fav.filter((x) => x !== s.id); persist(); render(); publish(); };
    tools.append(del);
  }
  el.append(logo(s), txt, main, tools);
  return el;
}
function render() {
  chips();
  const list = all().filter((s) => filter === "all" || (filter === "fav" ? saved.fav.includes(s.id) : filter === "custom" ? s.custom : s.genre === filter));
  $("#grid").replaceChildren(...list.map(card));
  const e = $("#empty"); e.hidden = !!list.length;
  e.textContent = filter === "fav" ? T("Пока пусто — нажми сердечко у станции.", "Nothing here yet — tap the heart on a station.")
    : T("Здесь пока пусто — добавь станцию ниже: достаточно ссылки на поток.", "Nothing here yet — add a station below, a stream link is enough.");
  // сайты станций при установке выключены (их выдают по одному) — без них ничего не заиграет
  const none = !all().some((s) => allowed(s.url));
  $("#sub").textContent = none
    ? T("Сайты станций плагину пока не выданы — включи их: Настройки → Плагины → «Радио» → «Разрешения…», там отметь «Радио: …».", "The station sites aren’t granted yet — enable them in Settings → Plugins → Radio → Permissions (“Radio: …”).")
    : "";
  $("#sub").hidden = !none;
  paintBar();
}

// ---------- нижняя панель ----------
function paintBar() {
  $("#bar").hidden = !cur;
  if (!cur) return;
  $("#barName").textContent = cur.name;
  $("#barSong").textContent = mode === "loading" ? T("Подключаюсь…", "Connecting…")
    : mode === "error" ? err : mode === "paused" ? T("Пауза — продолжить можно кнопкой внизу окна", "Paused — resume with the player below")
    : mode === "live" ? song || T("В эфире · ", "On air · ") + genreName(cur.genre) : T("Остановлено", "Stopped");
  $("#barIc").setAttribute("d", mode === "live" || mode === "loading" ? STOP : PLAY);
  $("#barPlay").title = mode === "live" || mode === "loading" ? T("Остановить", "Stop") : T("Слушать", "Listen");
  $("#barPlay").setAttribute("aria-label", $("#barPlay").title);
  $("#barLogo").classList.toggle("live", mode === "live");
  const l = $("#barLogo"); l.style.setProperty("--c1", `color-mix(in srgb, var(--accent) ${25 + (hue(cur.id) % 70)}%, var(--accent2, var(--accent)))`);
  l.style.setProperty("--c2", `color-mix(in srgb, var(--accent2, var(--accent)) ${20 + ((hue(cur.id) >>> 8) % 70)}%, var(--accent))`);
}
// ---------- звук (приложение) ----------
const originOf = (url) => { try { const u = new URL(url); return `${u.protocol}//${u.hostname.toLowerCase()}${u.port ? ":" + u.port : ""}`; } catch { return ""; } };
const allowed = (url) => W.can("radio:" + originOf(url));
function halt() {
  seq++; mode = "idle"; song = ""; render();
  W.radio.stop().catch(() => {});
}
async function play(s) {
  if (cur?.id === s.id && (mode === "live" || mode === "loading" || mode === "paused")) return halt();
  const my = ++seq;
  cur = s; song = ""; saved.last = s.id; persist();
  if (!allowed(s.url)) {
    mode = "error"; err = T(`Сайт ${originOf(s.url)} не выдан плагину — включи его в «Плагинах» (разрешения «Радио»).`, `${originOf(s.url)} isn’t granted to the plugin — enable it in Plugins (Radio permissions).`);
    return render();
  }
  mode = "loading"; render();
  try { apply(await W.radio.play(s.url, { name: s.name, station: s.id }), my); }
  catch (e) { if (my === seq) { mode = "error"; err = T("Не открылось: ", "Didn’t open: ") + String(e?.message || e); render(); } }
}
// состояние радио приложения → вид страницы. Играет другая станция (или станция другого плагина) — наша просто не горит
function apply(st, my = seq) {
  if (my !== seq || !st) return;
  if (!st.on) { if (mode !== "error") { mode = "idle"; song = ""; } return render(); }
  const s = (st.station && all().find((x) => x.id === st.station)) || (st.url && all().find((x) => x.url === st.url));
  if (!s) { if (mode !== "error") mode = "idle"; return render(); }
  cur = s; mode = st.paused ? "paused" : "live"; song = st.title || ""; render();
}
$("#barPlay").onclick = () => { if (!cur) return; if (mode === "live" || mode === "loading" || mode === "paused") halt(); else play(cur); };
W.on("radio", (st) => apply(st));

// станции — во вкладку «Радио» «Жанров и настроений» (только те, чьи сайты выданы; там выбор играет сразу)
function publish() {
  const list = all().filter((s) => allowed(s.url)).sort((a, b) => saved.fav.includes(b.id) - saved.fav.includes(a.id)).slice(0, 30)
    .map((s) => ({ id: s.id, label: s.name.slice(0, 40), url: s.url }));
  W.radio.stations(list.length ? list : null).catch(() => {});
}

// ---------- свои станции ----------
function note(t, err) { const n = $("#aNote"); n.textContent = t || ""; n.classList.toggle("err", !!err); }
$("#aGo").onclick = () => {
  const name = $("#aName").value.trim(), raw = $("#aUrl").value.trim();
  if (!name || !raw) return note(T("Нужны название и ссылка на поток.", "A name and a stream link are required."), true);
  let u; try { u = new URL(raw); } catch { return note(T("Это не похоже на ссылку.", "That doesn’t look like a link."), true); }
  if (!/^https?:$/.test(u.protocol)) return note(T("Нужна ссылка с http:// или https://", "The link must start with http:// or https://"), true);
  if (!allowed(u.href)) return note(T(`Сайт ${u.host} плагину не выдан: добавь «${originOf(u.href)}» в "radio" в plugin.json и поставь плагин заново (или включи его в «Плагинах»).`, `${u.host} isn’t granted to this plugin: add “${originOf(u.href)}” to "radio" in plugin.json and reinstall (or enable it in Plugins).`), true);
  const s = { id: "c" + Date.now().toString(36), name, url: u.href, genre: $("#aGenre").value };
  saved.custom.push(s); persist();
  $("#aName").value = $("#aUrl").value = ""; note(T("Станция добавлена.", "Station added."));
  filter = s.genre; render(); publish();
};

// ---------- запуск ----------
function texts() {
  $("#ttl").textContent = T("Радио", "Radio");
  $("#addTtl").textContent = T("Своя станция", "Your own station");
  $("#aName").placeholder = T("Название", "Name"); $("#aUrl").placeholder = T("https://…/stream.mp3", "https://…/stream.mp3");
  $("#aGo").textContent = T("Добавить", "Add");
  $("#aGenre").replaceChildren(...window.GENRES.map((g) => { const o = document.createElement("option"); o.value = g.id; o.textContent = T(g.ru, g.en); return o; }));
}
async function init() {
  try { const o = await W.storage.get("radio"); if (o && typeof o === "object") saved = { ...saved, ...o, fav: o.fav || [], custom: Array.isArray(o.custom) ? o.custom.filter((c) => c && c.id && c.name && c.url) : [] }; } catch {}
  delete saved.vol;                                             // громкость теперь — приложения
  cur = all().find((s) => s.id === saved.last) || null;        // панель покажет, что играло в прошлый раз, но звук сам не включается
  texts(); render(); publish();
  try { apply(await W.radio.state()); } catch {}              // радио уже играет (включили из «Жанров и настроений»)
}
W.on("theme", () => { texts(); render(); });
// выдали или забрали сайты станций — приложение перезапускает плагин, но на всякий случай обновимся и по событию
W.on("permissions", () => { render(); publish(); });
init();
