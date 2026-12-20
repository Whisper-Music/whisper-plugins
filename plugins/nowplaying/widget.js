// Мини-плеер на рабочем столе: что играет, «назад / играть / вперёд» и, если включён, визуализатор за плашкой.
// Всё — через Whisper.player (разрешение «player»); настройки — карточка «Виджет «Сейчас играет»» (settings.html)
const W = window.Whisper;
const $ = (s) => document.querySelector(s);
const PLAY = "M8 5.5v13l11-6.5z", PAUSE = "M7 5h3.5v14H7zM13.5 5H17v14h-3.5z";
const T = (ru, en) => (W.lang === "en" ? en : ru);
let opts = { viz: true, cover: true };

function paintTrack(t) {
  $("#title").textContent = t?.title || T("Ничего не играет", "Nothing is playing");
  $("#artist").textContent = (t?.artists || []).map((a) => a.name).join(", ") || "Whisper";
  const src = opts.cover ? t?.coverUrl || (t?.coverUri ? W.cover(t.coverUri, "200x200") : "") : "";
  $("#cover").hidden = !src;
  if (src && $("#cover").getAttribute("src") !== src) $("#cover").src = src;
}
function paintPlay(playing) {
  $("#playIc").setAttribute("d", playing ? PAUSE : PLAY);
  $("#play").title = playing ? T("Пауза", "Pause") : T("Играть", "Play");
  $("#play").setAttribute("aria-label", $("#play").title);
}
function labels() {
  for (const [id, ru, en] of [["#prev", "Предыдущий", "Previous"], ["#next", "Следующий", "Next"]]) {
    $(id).title = T(ru, en); $(id).setAttribute("aria-label", $(id).title);
  }
}

// ---------- визуализатор: 24 полосы от приложения (player.levels), плавно, цветами стиля ----------
const cv = $("#viz"), ctx = cv.getContext("2d");
let target = new Array(24).fill(0), raf = 0;
const cur = new Array(24).fill(0);
function draw() {
  raf = 0;
  const w = cv.clientWidth, h = cv.clientHeight, dpr = devicePixelRatio || 1;
  if (!w || !h) return;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const cs = getComputedStyle(document.documentElement);
  const g = ctx.createLinearGradient(0, h, 0, 0);
  g.addColorStop(0, cs.getPropertyValue("--accent").trim() || "#a66bff");
  g.addColorStop(1, cs.getPropertyValue("--accent2").trim() || "#ff5fa2");
  ctx.fillStyle = g;
  const n = cur.length, gap = 3, bw = (w - gap * (n - 1)) / n;
  let moving = false;
  for (let i = 0; i < n; i++) {
    cur[i] += (target[i] - cur[i]) * (target[i] > cur[i] ? 0.55 : 0.18);
    if (Math.abs(target[i] - cur[i]) > 0.5) moving = true;
    const bh = Math.max(2, (cur[i] / 255) * h * 0.9);
    ctx.beginPath();
    ctx.roundRect(i * (bw + gap), h - bh, bw, bh + 4, Math.min(4, bw / 2));
    ctx.fill();
  }
  if (moving) raf = requestAnimationFrame(draw);
}
const kick = () => { if (!raf) raf = requestAnimationFrame(draw); };
W.on("levels", (lv) => { if (opts.viz && Array.isArray(lv)) { target = lv.slice(0, 24).map((v) => +v || 0); kick(); } });

async function loadOpts() {
  try { const o = await W.storage.get("opts"); if (o && typeof o === "object") opts = { ...opts, ...o }; } catch {}
  cv.hidden = !opts.viz;
  W.player.levels(opts.viz).catch(() => {});
  if (!opts.viz) { target.fill(0); cur.fill(0); }
}
async function refresh() {
  labels();
  const ok = W.can("player");
  $("#np").hidden = !ok; $("#denied").hidden = ok;
  if (!ok) { $("#denied").textContent = T("Нет разрешения «Плеер» — включи его: Плагины → «Разрешения…».", "No “Player” permission — turn it on: Plugins → “Permissions…”."); return; }
  await loadOpts();
  try { const s = await W.player.state(); paintTrack(s.track); paintPlay(s.playing); } catch {}
}

$("#prev").onclick = () => W.player.prev().catch(() => {});
$("#next").onclick = () => W.player.next().catch(() => {});
$("#play").onclick = () => W.player.toggle().catch(() => {});
W.on("track", paintTrack);
W.on("playstate", ({ playing }) => paintPlay(playing));
W.on("show", refresh);
W.on("storage", refresh);
