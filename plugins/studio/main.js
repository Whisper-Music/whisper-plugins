// «Студия» — плагин Whisper: обрезка трека без перекодирования и «Мои версии».
// Трек — играющий или из меню «⋯» → «Обрезать в студии». Звук трека даёт приложение (Whisper.audio.source — разрешение
// «audio»): по нему рисуется волна и слушается отрезок (Web Audio здесь же, отдельно от плеера). Сохраняет версию
// приложение (Whisper.library.saveCut — разрешение «library»): mp3 режется по кадрам, без перекодирования, и становится
// своим треком — с лайком, в «Скачанных», в архиве. Сводка о треке (правая панель) — info.js. Тексты — i18n.js (t).
(() => {
  "use strict";
  const W = window.Whisper;
  const $ = (id) => document.getElementById(id);
  const { loadInfo, paintInfo } = window.studioInfo;
  const MIN_LEN = 1;                                // секунды; столько же проверяет приложение
  const ICO = {
    play: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="18" height="18"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>',
    stop: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="18" height="18"><rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor"/></svg>',
  };
  const err = (e) => String(e?.message || e || "ошибка");
  const toast = (s) => W.toast(s);
  // обложка трека; нет её (свой файл, трек по ссылке) или не загрузилась — та же белая заглушка, что в приложении
  const COVER = "cover.jpg";
  // у своего трека бывает своя обложка с диска (coverUrl — превью ролика YouTube), у трека Яндекса — coverUri
  const setCover = (im, tr, size) => { im.onerror = () => { im.onerror = null; im.src = COVER; }; im.src = tr?.coverUrl || W.cover(tr?.coverUri, size) || COVER; };
  const svg = (el, html) => { el.textContent = ""; el.append(new DOMParser().parseFromString(html, "image/svg+xml").documentElement); };

  // ---------- время ----------
  const fmt = (s, dec = true) => {
    s = Math.max(0, s || 0);
    const m = Math.floor(s / 60), r = s - m * 60;
    return `${m}:${(dec ? r.toFixed(1) : Math.floor(r).toString()).padStart(dec ? 4 : 2, "0")}`;
  };
  // «1:23.4», «83.4», «1:23» — секунды; иначе NaN
  const parse = (v) => {
    const m = /^\s*(?:(\d{1,3}):)?(\d{1,4}(?:[.,]\d{1,3})?)\s*$/.exec(String(v));
    return m ? (+(m[1] || 0)) * 60 + parseFloat(m[2].replace(",", ".")) : NaN;
  };
  const lenText = (s) => (s < 60 ? t("{} с", W.lang === "en" ? s.toFixed(1) : s.toFixed(1).replace(".", ",")) : fmt(s, false));

  // ---------- что играет ----------
  let cur = null;                                   // трек плеера (описание от приложения)
  const refreshPlayer = () => W.player.state().then((s) => { cur = s.track; paintEditor(); paintPlaying(); }).catch(() => {});

  // ---------- редактор ----------
  // ed: { t — трек, buf — AudioBuffer, dur, a, b — границы в секундах, peaks — Float32Array (макс. по столбцам) }
  let ed = null, loadSeq = 0, actx = null;
  let view = null;                                  // трек без звука (свой), которому показана только правая панель
  const prev = { node: null, from: 0, at: 0, raf: 0, off: 0, tag: "" };   // off — где в треке начинается проигрываемый кусок; tag — дорожка («vocal», «beat») или "" для самого трека
  const canPick = (tr) => tr && !tr.own && /^\d{1,15}(:|$)/.test(String(tr.id));
  // Контекст для прослушивания отрезка живёт только пока отрезок играет: открытый AudioContext держит устройство
  // вывода, и эксклюзивный режим звука приложения не смог бы его занять. Разбор файла — без устройства.
  function ctx() {
    if (!actx || actx.state === "closed") actx = new AudioContext();
    if (actx.state === "suspended") actx.resume().catch(() => {});
    return actx;
  }
  const decode = (ab) => new OfflineAudioContext(1, 1, 44100).decodeAudioData(ab);
  async function take(tr) {
    if (!canPick(tr)) { toast(t("Обрезать можно только трек Яндекс Музыки")); return; }
    const my = ++loadSeq;
    view = null;
    stopPreview();
    let at = 0;
    if (cur && String(cur.id) === String(tr.id)) { try { at = (await W.player.state()).position || 0; } catch {} }
    ed = { t: tr, buf: null, dur: (tr.durationMs || 0) / 1000, a: 0, b: 0, peaks: null, loading: true, error: "" };
    paintEditor();
    try {
      const ab = await W.audio.source(String(tr.id));
      const buf = await decode(ab);
      if (my !== loadSeq) return;
      ed.buf = buf; ed.dur = buf.duration; ed.peaks = peaksOf(buf, 1200); ed.loading = false;
      ed.a = Math.min(at, Math.max(0, buf.duration - MIN_LEN));
      ed.b = Math.min(buf.duration, ed.a + 30);
      loadInfo(ed, () => my === loadSeq);
    } catch (e) {
      if (my !== loadSeq) return;
      ed.loading = false; ed.error = t("Не удалось загрузить трек: {}", err(e));
    }
    paintEditor(); draw();
  }

  // «Информация о треке»: трек Яндекса открывается в студии (звук нужен для темпа, тональности и громкости),
  // у своего трека звука для разбора нет — правая панель показывает то, что о нём знает приложение
  function showInfo(tr) {
    if (canPick(tr)) { take(tr); return; }
    loadSeq++; stopPreview();
    ed = null;
    view = { t: tr, buf: null, dur: (tr.durationMs || 0) / 1000, info: null };
    paintEditor();
  }

  function peaksOf(buf, n) {
    const out = new Float32Array(n), chs = Math.min(2, buf.numberOfChannels), len = buf.length;
    const step = Math.max(1, Math.floor(len / n / 64));       // не каждую выборку: на волну хватает и так
    for (let c = 0; c < chs; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < n; i++) {
        let m = out[i];
        const s = Math.floor((i * len) / n), e = Math.floor(((i + 1) * len) / n);
        for (let k = s; k < e; k += step) { const v = d[k] < 0 ? -d[k] : d[k]; if (v > m) m = v; }
        out[i] = m;
      }
    }
    let mx = 0; for (const v of out) if (v > mx) mx = v;
    if (mx > 0) for (let i = 0; i < n; i++) out[i] /= mx;
    return out;
  }
  const cv = $("stuCanvas"), wave = $("stuWave");
  function draw() {
    const dpr = window.devicePixelRatio || 1, w = Math.max(1, cv.clientWidth), h = Math.max(1, cv.clientHeight);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const g = cv.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    if (!ed?.peaks) return;
    const cs = getComputedStyle(document.documentElement);
    const on = cs.getPropertyValue("--accent").trim() || "#a66bff", off = cs.getPropertyValue("--muted").trim() || "#888";
    const n = ed.peaks.length, bars = Math.max(1, Math.floor(w / 3)), mid = h / 2;
    for (let i = 0; i < bars; i++) {
      const p0 = Math.floor((i * n) / bars), p1 = Math.max(p0 + 1, Math.floor(((i + 1) * n) / bars));
      let m = 0; for (let k = p0; k < p1; k++) if (ed.peaks[k] > m) m = ed.peaks[k];
      const tt = ((i + 0.5) / bars) * ed.dur, inSel = tt >= ed.a && tt <= ed.b;
      const bh = Math.max(1.5, m * (h - 8));
      g.globalAlpha = inSel ? 1 : 0.45;
      g.fillStyle = inSel ? on : off;
      g.fillRect(i * 3, mid - bh / 2, 2, bh);
    }
    g.globalAlpha = 1;
    paintSel();
  }
  const xOf = (tt) => (ed?.dur ? (tt / ed.dur) * 100 : 0);
  function paintSel() {
    if (!ed) return;
    const sel = $("stuSel"), ha = wave.querySelector('[data-h="a"]'), hb = wave.querySelector('[data-h="b"]');
    sel.style.left = xOf(ed.a) + "%"; sel.style.width = Math.max(0, xOf(ed.b) - xOf(ed.a)) + "%";
    ha.style.left = xOf(ed.a) + "%"; hb.style.left = xOf(ed.b) + "%";
    const head = $("stuHead");
    head.hidden = !prev.node;
    if (prev.node) head.style.left = xOf(prevPos()) + "%";
    if (document.activeElement !== $("stuA")) $("stuA").value = fmt(ed.a);
    if (document.activeElement !== $("stuB")) $("stuB").value = fmt(ed.b);
    $("stuLen").textContent = lenText(ed.b - ed.a);
  }
  function setRange(a, b, keep) {
    if (!ed?.buf) return;
    a = Math.max(0, Math.min(a, ed.dur)); b = Math.max(0, Math.min(b, ed.dur));
    if (b - a < MIN_LEN) {
      if (keep === "a") b = Math.min(ed.dur, a + MIN_LEN), a = Math.min(a, b - MIN_LEN);
      else a = Math.max(0, b - MIN_LEN), b = Math.max(b, a + MIN_LEN);
    }
    ed.a = Math.round(a * 10) / 10; ed.b = Math.round(b * 10) / 10;
    draw();
  }
  // человек мог не дать часть разрешений (Whisper.permissions приходят первыми): без звука и своих треков резать нечем
  let perms = null;
  const canCut = () => !perms || (W.can("audio") && W.can("library"));
  function paintEditor() {
    const has = !!ed, ok = !!ed?.buf, cut = canCut();
    paintInfo(ed || view);                          // правая панель: открытый трек или трек без звука
    $("stuDenied").hidden = cut;
    $("stuEmpty").hidden = has || !cut;
    if (!cut) { $("stuEditor").hidden = true; $("stuTake").hidden = true; return; }
    $("stuEditor").hidden = !has;
    $("stuTake").hidden = !canPick(cur) || String(cur?.id) === String(ed?.t?.id);
    $("stuTake").textContent = t(has ? "Взять играющий трек" : "Обрезать играющий трек");
    if (!has) return;
    const tr = ed.t;
    setCover($("stuCover"), tr, "200x200");
    $("stuTitle").textContent = tr.title || t("Без названия");
    $("stuArtist").textContent = (tr.artists || []).map((a) => a.name).join(", ");
    $("stuState").textContent = ed.loading ? t("Загрузка трека…") : ed.error;
    $("stuState").hidden = !ed.loading && !ed.error;
    wave.classList.toggle("busy", !ok);
    for (const id of ["stuPlay", "stuTail", "stuSave", "stuA", "stuB", "stuName", "stuFromNow", "stuToNow"]) $(id).disabled = !ok;
    if ($("stuName").dataset.for !== String(tr.id)) {
      $("stuName").value = `${tr.title || t("Трек")} ${t("(обрезка)")}`; $("stuName").dataset.for = String(tr.id);
    }
    paintPlayBtn();
  }

  // перетаскивание: ближняя граница едет за курсором, щелчок мимо — переносит ближнюю границу туда
  let drag = null;
  wave.addEventListener("pointerdown", (e) => {
    if (!ed?.buf || e.button !== 0) return;
    const r = wave.getBoundingClientRect(), tt = ((e.clientX - r.left) / r.width) * ed.dur;
    const hit = e.target.closest?.(".stuh")?.dataset.h;
    drag = { which: hit || (Math.abs(tt - ed.a) <= Math.abs(tt - ed.b) ? "a" : "b"), id: e.pointerId };
    wave.setPointerCapture(e.pointerId);
    moveTo(e);
    e.preventDefault();
  });
  function moveTo(e) {
    const r = wave.getBoundingClientRect(), tt = ((e.clientX - r.left) / Math.max(1, r.width)) * ed.dur;
    if (drag.which === "a") setRange(tt, ed.b, "a"); else setRange(ed.a, tt, "b");
  }
  wave.addEventListener("pointermove", (e) => { if (drag && e.pointerId === drag.id) moveTo(e); });
  const endDrag = (e) => { if (drag && e.pointerId === drag.id) drag = null; };
  wave.addEventListener("pointerup", endDrag);
  wave.addEventListener("pointercancel", endDrag);
  // колесо — точная подгонка ближней к курсору границы (по 0,1 с; с Shift — по секунде)
  wave.addEventListener("wheel", (e) => {
    if (!ed?.buf) return;
    e.preventDefault();
    const r = wave.getBoundingClientRect(), tt = ((e.clientX - r.left) / r.width) * ed.dur;
    const d = (e.deltaY > 0 ? 1 : -1) * (e.shiftKey ? 1 : 0.1);
    if (Math.abs(tt - ed.a) <= Math.abs(tt - ed.b)) setRange(ed.a + d, ed.b, "a"); else setRange(ed.a, ed.b + d, "b");
  }, { passive: false });
  for (const [id, k] of [["stuA", "a"], ["stuB", "b"]]) {
    const inp = $(id);
    inp.addEventListener("change", () => {
      const v = parse(inp.value);
      if (!isFinite(v)) { inp.value = fmt(ed[k]); return; }
      k === "a" ? setRange(v, ed.b, "a") : setRange(ed.a, v, "b");
      inp.value = fmt(ed[k]);
    });
    inp.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      e.preventDefault();
      const d = (e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 1 : 0.1);
      k === "a" ? setRange(ed.a + d, ed.b, "a") : setRange(ed.a, ed.b + d, "b");
      inp.value = fmt(ed[k]);
    });
  }
  // «с текущего места» — позиция прослушивания отрезка или плеера, если играет тот же трек
  async function nowPos() {
    if (prev.node) return prevPos();
    if (cur && ed && String(cur.id) === String(ed.t.id)) { try { return (await W.player.state()).position || 0; } catch {} }
    return NaN;
  }
  $("stuFromNow").onclick = async () => { const p = await nowPos(); if (isFinite(p)) setRange(p, Math.max(ed.b, p + MIN_LEN), "a"); else toast(t("Включи прослушивание, чтобы взять текущее место")); };
  $("stuToNow").onclick = async () => { const p = await nowPos(); if (isFinite(p)) setRange(Math.min(ed.a, p - MIN_LEN), p, "b"); else toast(t("Включи прослушивание, чтобы взять текущее место")); };

  // ---------- прослушивание отрезка ----------
  const prevPos = () => prev.off + prev.from + (actx ? actx.currentTime - prev.at : 0);
  // from, to — секунды внутри src (по умолчанию — сам трек); off — где src начинается в треке; tag — дорожка
  function playPreview(from, to, src = ed?.buf, off = 0, tag = "") {
    stopPreview();
    if (!src) return;
    W.player.pause().catch(() => {});               // плеер замолкает, чтобы не играть поверх
    const c = ctx(), n = c.createBufferSource();
    n.buffer = src; n.connect(c.destination);
    n.onended = () => { if (prev.node === n) stopPreview(); };
    prev.node = n; prev.from = from; prev.at = c.currentTime; prev.off = off; prev.tag = tag;
    n.start(0, from, Math.max(0.05, to - from));
    const tick = () => { if (!prev.node) return; paintSel(); prev.raf = requestAnimationFrame(tick); };
    tick(); paintPlayBtn();
  }
  function stopPreview() {
    const n = prev.node;
    prev.node = null; prev.tag = ""; cancelAnimationFrame(prev.raf);
    if (n) { n.onended = null; try { n.stop(); } catch {} n.disconnect(); }
    if (actx && actx.state !== "closed") { const c = actx; actx = null; c.close().catch(() => {}); }
    paintPlayBtn();
    if (ed) paintSel();
  }
  function paintPlayBtn() {
    const b = $("stuPlay");
    const on = prev.node && !prev.tag;
    svg(b, on ? ICO.stop : ICO.play);
    const s = document.createElement("span"); s.textContent = t(on ? "Стоп" : "Послушать"); b.append(s);
  }
  $("stuPlay").onclick = () => (prev.node ? stopPreview() : playPreview(ed.a, ed.b));
  $("stuTail").onclick = () => playPreview(Math.max(ed.a, ed.b - 3), ed.b);
  $("stuTake").onclick = () => { if (cur) take(cur); };
  $("stuClose").onclick = () => { stopPreview(); ++loadSeq; ed = null; view = null; paintEditor(); };

  // ---------- сохранение ----------
  $("stuSave").onclick = async () => {
    if (!ed?.buf) return;
    const b = $("stuSave"), name = $("stuName").value.trim();
    if (!name) { $("stuName").focus(); toast(t("Дай версии название")); return; }
    b.disabled = true;
    try {
      const it = await W.library.saveCut({ trackId: String(ed.t.id), startMs: Math.round(ed.a * 1000), endMs: Math.round(ed.b * 1000), title: name, track: ed.t });
      filter = "all";
      await loadList();
      toast(t("«{}» — в «Моих версиях»", it.title));
    } catch (e) { toast(t("Не удалось сохранить: {}", err(e))); }
    b.disabled = false;
  };

  // ---------- меню по правой кнопке в «Моих версиях» ----------
  let ctxEl = null;
  const closeCtx = () => { ctxEl?.remove(); ctxEl = null; };
  // items — [[подпись, действие]]; меню рисуется в цветах стиля приложения (см. .stuctx в style.css)
  function openCtx(e, items) {
    closeCtx();
    const m = document.createElement("div"); m.className = "stuctx";
    for (const [label, fn] of items) {
      const b = document.createElement("button"); b.type = "button"; b.textContent = t(label);
      b.onclick = () => { closeCtx(); fn(); };
      m.append(b);
    }
    document.body.append(m);
    m.style.left = Math.max(4, Math.min(e.clientX, window.innerWidth - m.offsetWidth - 4)) + "px";
    m.style.top = Math.max(4, e.clientY + (window.scrollY || 0)) + "px";
    ctxEl = m;
  }
  const ctxOn = (el, build) => el.addEventListener("contextmenu", (e) => {
    const items = build(e);
    if (items?.length) { e.preventDefault(); openCtx(e, items); }
  });
  // «Скачать трек»: файл трека Яндекса сохраняется своим треком (приложение спрашивает, сохранять ли)
  async function downloadTrack(tr) {
    if (!W.can("audio") || !W.can("library") || typeof W.library.saveAudio !== "function") { toast(t("Нужны разрешения «Звук треков» и «Свои треки»")); return; }
    try {
      toast(t("Готовлю файл…"));
      const ab = await W.audio.source(String(tr.id));
      const ms = Math.round((tr.durationMs || 0));
      const it = await W.library.saveAudio({ trackId: String(tr.id), kind: "track", title: tr.title || t("Трек"), startMs: 0, endMs: ms, durationMs: ms, audio: ab, track: tr });
      filter = "all"; await loadList();
      toast(t("«{}» — скачан", it?.title || tr.title));
    } catch (x) { toast(t("Не удалось скачать: {}", err(x))); }
  }
  const trackItems = (tr) => !canPick(tr) ? [] : [
    ["Информация о треке", () => showInfo(tr)],
    ["Обрезать в студии", () => take(tr)],
    ["Скачать трек", () => downloadTrack(tr)],
  ];
  const versionItems = (it) => {
    const tr = it.track || {}, src = tr.own?.src, base = src ? { ...tr, id: src, durationMs: 0, own: null } : null;
    const items = [["Играть", () => { stopPreview(); W.library.play(it.id).catch((x) => toast(err(x))); }], ["Информация о треке", () => showInfo(tr)]];
    if (base) items.push(["Открыть исходник в студии", () => take(base)]);
    return items;
  };
  ctxOn($("stuSide"), () => (ed?.buf ? trackItems(ed.t) : []));
  ctxOn(document.querySelector(".stutrack"), () => (ed ? [...trackItems(ed.t), ["Закрыть трек", () => $("stuClose").click()]] : []));
  document.addEventListener("pointerdown", (e) => { if (ctxEl && !ctxEl.contains(e.target)) closeCtx(); }, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeCtx(); });
  window.addEventListener("blur", closeCtx);
  W.on("hide", closeCtx);

  // ---------- «Мои версии» ----------
  let items = [], filter = "all";
  const list = $("stuList");
  const shown = () => (filter === "liked" ? items.filter((x) => x.liked) : items);
  async function loadList() {
    try { items = await W.library.list(); } catch { items = []; }
    paintList();
  }
  const what = (x) => {
    const m = /^(замена|свой файл) · (.+)$/.exec(x.what || "");
    return m ? t(m[1] === "замена" ? "замена · {}" : "свой файл · {}", m[2]) : x.what || "";
  };
  function paintList() {
    for (const c of $("stuFilter").querySelectorAll(".chip")) c.classList.toggle("active", c.dataset.f === filter);
    const nl = items.filter((x) => x.liked).length;
    $("stuFilter").querySelector('[data-f="liked"]').textContent = nl ? t("Любимые · {}", nl) : t("Любимые");
    $("stuFilter").querySelector('[data-f="all"]').textContent = t("Все");
    const arr = shown();
    list.textContent = "";
    $("stuNone").hidden = arr.length > 0;
    $("stuNone").textContent = t(items.length ? "Любимых версий пока нет — поставь ♥ версии в «Лайках»." : "Здесь появятся твои версии треков.");
    for (const it of arr) {
      const tr = it.track || {}, li = document.createElement("li");
      li.dataset.id = it.id;
      const im = document.createElement("img"); im.className = "art"; im.alt = "";
      setCover(im, tr, "100x100");
      const tx = document.createElement("div"); tx.className = "txt";
      const tt = document.createElement("div"); tt.className = "t"; tt.textContent = it.title;
      const a = document.createElement("div"); a.className = "a";
      a.textContent = [(tr.artists || []).map((x) => x.name).join(", "), what(it)].filter(Boolean).join(" · ");
      tx.append(tt, a);
      const lk = document.createElement("span"); lk.className = "lk"; lk.textContent = it.liked ? "♥" : "";
      const dur = document.createElement("span"); dur.className = "dur"; dur.textContent = fmt((tr.durationMs || 0) / 1000, false);
      li.append(im, tx, lk, dur);
      li.onclick = () => { stopPreview(); W.library.play(it.id).catch((e) => toast(err(e))); };
      li.oncontextmenu = (e) => { e.preventDefault(); openCtx(e, versionItems(it)); };
      list.append(li);
    }
    paintPlaying();
  }
  function paintPlaying() {
    const id = String(cur?.id || "");
    for (const li of list.querySelectorAll("li")) li.classList.toggle("playing", li.dataset.id === id);
  }
  for (const c of $("stuFilter").querySelectorAll(".chip")) c.onclick = () => { filter = c.dataset.f; paintList(); };

  // ---------- связь с приложением ----------
  W.on("menu", ({ item, track } = {}) => {
    if (!track) return;
    W.page.open().catch(() => {});
    if (item === "cut") take(track);
    else if (item === "src" && track.own?.src) take({ ...track, id: track.own.src, durationMs: 0, own: null });
    else if (item === "info") showInfo(track);
  });
  W.on("track", (tr) => { cur = tr; paintEditor(); paintPlaying(); });
  W.on("playstate", (s) => { if (s?.playing && prev.node) stopPreview(); });   // плеер заиграл — отрезок замолкает
  W.on("stop", stopPreview);
  W.on("hide", stopPreview);
  W.on("show", () => { refreshPlayer(); requestAnimationFrame(draw); });
  W.on("library", loadList);
  W.on("permissions", (p) => { perms = p; paintEditor(); });
  W.on("theme", () => { translatePage(); paintEditor(); paintList(); requestAnimationFrame(draw); });
  window.addEventListener("resize", draw);

  W.trackMenu.add({ id: "cut", label: "Обрезать в студии", when: "yandex" }).catch(() => {});
  W.trackMenu.add({ id: "src", label: "Открыть исходник в студии", when: "own" }).catch(() => {});
  W.trackMenu.add({ id: "info", label: "Информация о треке", when: "any" }).catch(() => {});
  paintEditor();
  refreshPlayer();
  loadList();
})();
