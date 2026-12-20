// Карточка в настройках (Интерфейс): что показывать в виджете-карточке, насколько стиль приложения влияет на её вид
// и насколько читаемым делать текст. Виджет узнаёт об изменении событием "storage"
const W = window.Whisper;
const $ = (s) => document.querySelector(s);
const T = (ru, en) => (W.lang === "en" ? en : ru);
let opts = { viz: true, cover: true, infl: 2, read: 70 };
const save = () => W.storage.set("opts", opts).catch(() => {});

function readText(v) { return v <= 0 ? T("как в стиле", "as in style") : v >= 100 ? T("максимум", "max") : v + "%"; }
async function paint() {
  $("#hint").textContent = T("Большая карточка плеера лежит на рабочем столе. Убрать или вернуть — крестик на виджете или кнопка в «Плагинах».",
    "The big player card sits on your desktop. Remove it or bring it back with the × on the widget or the button in Plugins.");
  $("#vizL").textContent = T("Значок-эквалайзер двигается под музыку", "Equalizer icon moves with the music");
  $("#coverL").textContent = T("Обложка трека", "Track cover");
  $("#inflT").textContent = T("Влияние стиля приложения", "How much the app style affects the card");
  $("#infl0").textContent = T("Только цвета", "Colours only");
  $("#infl1").textContent = T("Цвета и форма", "Colours and shape");
  $("#infl2").textContent = T("Стиль полностью", "Full style");
  $("#inflH").textContent = T("«Только цвета» — карточка всегда одной формы, меняется лишь палитра. «Стиль полностью» — ещё скругления, рамка, свечение, а у стилей Pixel и Japan — своя форма карточки.",
    "“Colours only” keeps one card shape and takes only the palette. “Full style” also takes corners, border and glow, and has its own card shape for the Pixel and Japan styles.");
  $("#readT").textContent = T("Читаемость текста", "Text readability");
  $("#readH").textContent = T("Насколько название и время должны выделяться на плашке: если цвет стиля сливается с фоном, он темнеет или светлеет.",
    "How much the title and time must stand out on the card: a style colour that blends with the background is darkened or lightened.");
  try { const o = await W.storage.get("opts"); if (o && typeof o === "object") opts = { ...opts, ...o }; } catch {}
  $("#viz").checked = !!opts.viz; $("#cover").checked = !!opts.cover;
  const r = document.querySelector(`input[name="infl"][value="${[0, 1, 2].includes(+opts.infl) ? +opts.infl : 2}"]`); if (r) r.checked = true;
  $("#read").value = opts.read; $("#readV").textContent = readText(+opts.read);
}
for (const k of ["viz", "cover"]) $("#" + k).onchange = () => { opts[k] = $("#" + k).checked; save(); };
for (const r of document.querySelectorAll('input[name="infl"]')) r.onchange = () => { if (r.checked) { opts.infl = +r.value; save(); } };
$("#read").oninput = () => { opts.read = +$("#read").value; $("#readV").textContent = readText(opts.read); };
$("#read").onchange = save;
W.on("theme", paint);
paint();
