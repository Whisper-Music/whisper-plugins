// Карточка плеера на рабочем столе: обложка, что играет, полоса времени и «назад / играть / вперёд».
// Всё — через Whisper.player (разрешение «player»): перемотка — клик и перетаскивание по полосе, перемешивание, лайк и дизлайк («likes»).
// настройки — карточка «Виджет «Сейчас играет — карточка»» (settings.html).
const W = window.Whisper;
const $ = (s) => document.querySelector(s);
const PLAY = "M8 5.5v13l11-6.5z", PAUSE = "M7.5 5h3.5v14H7.5zM13 5h3.5v14H13z";
const T = (ru, en) => (W.lang === "en" ? en : ru);
let opts = { viz: true, cover: true, infl: 2, read: 70 };   // infl: 0 только цвета · 1 цвета и форма · 2 стиль полностью; read: 0…100 — насколько читаемым делать текст
let dur = 0, pos = 0, stamp = 0, playing = false;

const fmt = (s) => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };

function paintTrack(t) {
  $("#title").textContent = t?.title || T("Ничего не играет", "Nothing is playing");
  $("#artist").textContent = (t?.artists || []).map((a) => a.name).join(", ") || "Whisper";
  const src = opts.cover ? t?.coverUrl || (t?.coverUri ? W.cover(t.coverUri, "400x400") : "") : "";
  $("#cover").hidden = !src; $("#ph").hidden = !!src;
  if (src && $("#cover").getAttribute("src") !== src) $("#cover").src = src;
  paintPixel();
  dur = (t?.durationMs || 0) / 1000; pos = 0; stamp = performance.now();
  paintTime();
}
function paintPlay(p) {
  playing = !!p; pos = shown(); stamp = performance.now();
  $("#playIc").setAttribute("d", playing ? PAUSE : PLAY);
  $("#play").title = playing ? T("Пауза", "Pause") : T("Играть", "Play");
  $("#play").setAttribute("aria-label", $("#play").title);
  if (!playing) paintEq(null);
}
function labels() {
  for (const [id, ru, en] of [["#prev", "Предыдущий", "Previous"], ["#next", "Следующий", "Next"], ["#shuf", "Перемешать", "Shuffle"], ["#like", "Нравится", "Like"], ["#dis", "Не нравится", "Dislike"]]) {
    $(id).title = T(ru, en); $(id).setAttribute("aria-label", $(id).title);
  }
}

// ---------- полоса времени: место из player.state, между опросами считаем сами ----------
let drag = null;                                    // место, куда тянут ползунок (с), пока кнопка мыши зажата
const shown = () => { if (drag != null) return drag; const x = pos + (playing ? (performance.now() - stamp) / 1000 : 0); return dur ? Math.min(dur, x) : x; };
function paintTime() {
  const p = shown(), f = dur ? p / dur : 0;
  $("#pos").textContent = fmt(p); $("#dur").textContent = dur ? fmt(dur) : "–:––";
  $("#fill").style.width = f * 100 + "%"; $("#knob").style.left = f * 100 + "%";
}
async function sync() {
  try { const s = await W.player.state(); pos = +s.position || 0; stamp = performance.now(); playing = !!s.playing; if (s.track?.durationMs) dur = s.track.durationMs / 1000; paintTime(); } catch {}
}
function fracAt(e) { const r = $("#bar").getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / (r.width || 1))); }
const bar = $("#bar");
bar.addEventListener("pointerdown", (e) => { if (!dur || e.button) return; bar.setPointerCapture(e.pointerId); bar.classList.add("drag"); drag = fracAt(e) * dur; paintTime(); });
bar.addEventListener("pointermove", (e) => { if (drag != null) { drag = fracAt(e) * dur; paintTime(); } });
const endDrag = (e, ok) => {
  if (drag == null) return;
  const to = drag; drag = null; bar.classList.remove("drag");
  if (ok) { pos = to; stamp = performance.now(); W.player.seek(to).then(sync, () => {}); }
  paintTime();
};
bar.addEventListener("pointerup", (e) => endDrag(e, true));
bar.addEventListener("pointercancel", (e) => endDrag(e, false));
W.on("time", (t) => { if (drag != null || !t) return; pos = +t.position || 0; if (t.duration) dur = +t.duration; playing = !!t.playing; stamp = performance.now(); paintTime(); });
setInterval(paintTime, 250);
setInterval(() => { if (playing) sync(); }, 5000);

// ---------- значок-эквалайзер: пять столбиков от уровней звука (player.levels), плавно ----------
const bars = [...document.querySelectorAll("#eq rect")];
const base = [0.5, 0.77, 1, 0.74, 0.48];
function paintEq(lv) {
  bars.forEach((r, i) => {
    let k = base[i];
    if (lv) { const a = lv.slice(i * 4, i * 4 + 4); k = Math.max(0.18, Math.min(1, (a.reduce((x, y) => x + y, 0) / (a.length || 1) / 255) * 1.25)); }
    r.style.transform = `scaleY(${k})`;
  });
}
W.on("levels", (lv) => { if (opts.viz && playing && Array.isArray(lv)) paintEq(lv.map((v) => +v || 0)); });

async function loadOpts() {
  try { const o = await W.storage.get("opts"); if (o && typeof o === "object") opts = { ...opts, ...o }; } catch {}
  opts.infl = [0, 1, 2].includes(+opts.infl) ? +opts.infl : 2; opts.read = Math.max(0, Math.min(100, +opts.read || 0));
  look();
  W.player.levels(opts.viz).catch(() => {});
  if (!opts.viz) paintEq(null);
}
async function refresh() {
  labels();
  const ok = W.can("player");
  $("#np").hidden = !ok; $("#denied").hidden = ok;
  if (!ok) { $("#denied").textContent = T("Нет разрешения «Плеер» — включи его: Плагины → «Разрешения…».", "No “Player” permission — turn it on: Plugins → “Permissions…”."); return; }
  await loadOpts();
  const lk = W.can("likes"); $("#like").hidden = $("#dis").hidden = !lk;
  try { const s = await W.player.state(); paintFlags(s); paintTrack(s.track); pos = +s.position || 0; stamp = performance.now(); paintPlay(s.playing); paintTime(); } catch {}
}

// ---------- перемешивание, лайк, дизлайк ----------
const flag = (id, on) => { $(id).classList.toggle("on", !!on); $(id).setAttribute("aria-pressed", !!on); };
function paintFlags(s) {
  if (!s) return;
  if (s.modes) { $("#shuf").disabled = s.modes.available === false || (Array.isArray(s.modes.available) && !s.modes.available.includes("shuffle")); flag("#shuf", s.modes.shuffle); }
  flag("#like", s.liked); flag("#dis", s.disliked);
}
const flags = () => W.player.state().then(paintFlags, () => {});
$("#shuf").onclick = () => W.player.state().then((s) => W.player.shuffle(!s.modes?.shuffle)).then(flags, () => {});
$("#like").onclick = () => W.player.like().then(flags, () => {});
$("#dis").onclick = () => W.player.dislike().then(flags, () => {});
W.on("modes", flags); W.on("like", flags); W.on("dislike", flags);

$("#prev").onclick = () => W.player.prev().catch(() => {});
$("#next").onclick = () => W.player.next().catch(() => {});
$("#play").onclick = () => W.player.toggle().catch(() => {});
W.on("track", (t) => { paintTrack(t); sync(); flags(); });
W.on("playstate", ({ playing: p }) => { paintPlay(p); sync(); });
W.on("show", refresh);
W.on("storage", refresh);

// ---------- вид: влияние стиля и читаемость текста ----------
// Приложение отдаёт плагину переменные стиля и id стиля (Whisper.style), но не его правила и картинки — поэтому форма карточки
// для знакомых стилей (pixel, japan) описана в widget.css по data-skin, а цвета текста подбираются здесь по настоящей плашке.
const probe = (() => { const c = document.createElement("canvas"); c.width = c.height = 1; return c.getContext("2d", { willReadFrequently: true }); })();
function rgba(str) {                              // любой формат цвета CSS (в т.ч. color-mix и color()) → [r, g, b, a], через пиксель холста
  try {
    probe.clearRect(0, 0, 1, 1); probe.fillStyle = "#000"; probe.fillStyle = String(str);
    probe.fillRect(0, 0, 1, 1);
    const d = probe.getImageData(0, 0, 1, 1).data;
    return d[3] ? [d[0], d[1], d[2], d[3] / 255] : [0, 0, 0, 0];
  } catch { return null; }
}
const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const mixc = (a, b, t) => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t);
const css = (c) => `rgb(${c.map((x) => Math.round(x)).join(",")})`;
// цвет fg, сдвинутый к чёрному или белому ровно настолько, чтобы на фоне bg контраст был не меньше need
function ensure(fg, bg, need) {
  if (!fg || need <= 1 || ratio(fg, bg) >= need) return fg;
  const target = ratio([0, 0, 0], bg) >= ratio([255, 255, 255], bg) ? [0, 0, 0] : [255, 255, 255];
  if (ratio(target, bg) < need) return target;
  let lo = 0, hi = 1;
  for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (ratio(mixc(fg, target, m), bg) >= need) hi = m; else lo = m; }
  return mixc(fg, target, hi);
}
function applyLook() {
  const root = document.documentElement, cs = getComputedStyle(root);
  root.dataset.infl = String(opts.infl);
  root.dataset.skin = String(W.style?.id || "").replace(/[^a-z0-9-]/gi, "").toLowerCase();
  const glow = parseFloat(cs.getPropertyValue("--glow")) || 0;
  root.style.setProperty("--g", (opts.infl === 0 ? 0 : glow * (opts.infl === 2 ? 1.6 : 1)) + "px");
  requestAnimationFrame(() => {                    // после того как правила по data-infl / data-skin применились
    const bgc = rgba(getComputedStyle($("#np")).backgroundColor) || [20, 20, 30, 1];
    const under = W.style?.dark === false ? [255, 255, 255] : [0, 0, 0];    // прозрачная плашка — считаем, что под ней обои
    const bg = mixc(under, bgc, bgc[3]);
    const R = 1 + (6 * Math.max(0, Math.min(100, opts.read))) / 100;       // 0 — как в стиле, 100 — контраст 7:1
    const pick = (name, fallback) => rgba(cs.getPropertyValue(name)) || fallback;
    const text = pick("--text", [240, 240, 255, 1]), muted = pick("--muted", [160, 160, 180, 1]), accent = pick("--accent", [160, 110, 255, 1]);
    const set = (n, c) => root.style.setProperty(n, css(c));
    set("--t-main", ensure(text, bg, Math.min(7, R * 1.15)));
    set("--t-sub", ensure(muted, bg, Math.max(1, R * 0.75)));
    set("--t-ui", ensure(accent, bg, Math.min(R, 3.2)));
  });
}
// pixel: обложка — 64×48 «пикселей», растянутых без сглаживания
function paintPixel() {
  const on = opts.infl === 2 && document.documentElement.dataset.skin === "pixel" && !$("#cover").hidden;
  const img = $("#cover"), cv = $("#px");
  if (!on) { cv.hidden = true; return; }
  const draw = () => { try { cv.getContext("2d").drawImage(img, 0, 0, 64, 48); cv.hidden = false; img.style.visibility = "hidden"; } catch {} };
  img.style.visibility = "";
  if (img.complete && img.naturalWidth) draw(); else img.addEventListener("load", draw, { once: true });
}
const look = () => { applyLook(); paintPixel(); };
W.on("theme", () => { look(); });
