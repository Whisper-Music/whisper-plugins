// Карточка в настройках (Интерфейс): что показывать в виджете. Виджет узнаёт об изменении событием "storage"
const W = window.Whisper;
const $ = (s) => document.querySelector(s);
const T = (ru, en) => (W.lang === "en" ? en : ru);
let opts = { viz: true, cover: true };

async function paint() {
  $("#hint").textContent = T("Мини-плеер лежит на рабочем столе. Убрать или вернуть — крестик на виджете или кнопка в «Плагинах».",
    "The mini player sits on your desktop. Remove it or bring it back with the × on the widget or the button in Plugins.");
  $("#vizL").textContent = T("Визуализатор за плашкой", "Visualizer behind the card");
  $("#coverL").textContent = T("Обложка трека", "Track cover");
  try { const o = await W.storage.get("opts"); if (o && typeof o === "object") opts = { ...opts, ...o }; } catch {}
  $("#viz").checked = !!opts.viz; $("#cover").checked = !!opts.cover;
}
for (const k of ["viz", "cover"]) $("#" + k).onchange = () => { opts[k] = $("#" + k).checked; W.storage.set("opts", opts).catch(() => {}); };
W.on("theme", paint);
paint();
