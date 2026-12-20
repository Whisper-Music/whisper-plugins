// Перевод страницы плагина на английский: приложение присылает язык в событии "theme" (Whisper.lang).
// Строки в разметке и коде — по-русски; t("…") и разметка подменяются по словарю (как i18n.js приложения, только проще).
(() => {
  const EN = {
    "Студия": "Studio",
    "Чтобы обрезать треки, студии нужны разрешения «Звук треков» и «Свои треки» — включи их в Настройки → Приложение → «Плагины» → «Разрешения…».":
      "To trim tracks, Studio needs the “Track audio” and “Own tracks” permissions — turn them on in Settings → App → “Plugins” → “Permissions…”.", "Обрезать трек": "Trim a track", "Обрезать играющий трек": "Trim the playing track", "Взять играющий трек": "Take the playing track",
    "Включи трек и нажми «Обрезать играющий трек» — или выбери «Обрезать в студии» в меню «⋯» любого трека. Получится своя версия: она сохранится у тебя, её можно лайкнуть, отправить в архив и поделиться ссылкой.":
      "Play a track and press “Trim the playing track” — or choose “Trim in Studio” in any track's “⋯” menu. You'll get your own version: it's saved on your device, you can like it, send it to the archive and share a link.",
    "Закрыть трек": "Close the track", "Тяни границы мышью; колесо — точнее (с Shift — по секунде)": "Drag the edges with the mouse; the wheel is finer (with Shift — by a second)",
    "Начало": "Start", "Конец": "End", "⇤ отсюда": "⇤ from here", "досюда ⇥": "to here ⇥", "длина": "length",
    "Начало — с того места, что звучит сейчас": "Start at the moment that's playing now", "Конец — на том месте, что звучит сейчас": "End at the moment that's playing now",
    "Конец отрезка": "End of the clip", "Последние 3 секунды отрезка — проверить, где он кончается": "The last 3 seconds of the clip — check where it ends",
    "Название версии": "Version title", "Сохранить версию": "Save version", "Мои версии": "My versions", "Все": "All", "Любимые": "Favorites",
    "Лайк, «Переименовать», «Поделиться через архив» и «Удалить» — в меню «⋯» версии в «Лайках» → «Скачанные».":
      "Like, “Rename”, “Share via archive” and “Delete” are in the version's “⋯” menu in “Likes” → “Downloaded”.",
    "Послушать": "Listen", "Перемотка": "Seek", "Стоп": "Stop", "Загрузка трека…": "Loading the track…", "Без названия": "Untitled", "Трек": "Track", "(обрезка)": "(trim)",
    "Обрезать в студии": "Trim in Studio", "Открыть исходник в студии": "Open the original in Studio",
    "Обрезать можно только трек Яндекс Музыки": "Only Yandex Music tracks can be trimmed", "Не удалось загрузить трек: {}": "Couldn't load the track: {}",
    "Включи прослушивание, чтобы взять текущее место": "Start listening to take the current moment", "Дай версии название": "Give the version a title",
    "«{}» — в «Моих версиях»": "“{}” is in “My versions”", "Не удалось сохранить: {}": "Couldn't save: {}",
    "Любимых версий пока нет — поставь ♥ версии в «Лайках».": "No favorite versions yet — like a version in “Likes”.",
    "Здесь появятся твои версии треков.": "Your track versions will appear here.", "Любимые · {}": "Favorites · {}",
    "замена · {}": "replacement · {}", "свой файл · {}": "own file · {}",
    "Темп": "Tempo", "Тональность": "Key", "Громкость": "Loudness", "Длительность": "Duration", "Формат": "Format", "Битрейт": "Bitrate",
    "Частота": "Sample rate", "Размер": "Size", "Альбом": "Album", "Жанр": "Genre", "подсчёт…": "counting…", "не удалось определить": "couldn't determine",
    "примерно": "approximately", "оценка неуверенная": "uncertain estimate", "переменный (VBR)": "variable (VBR)", "постоянный (CBR)": "constant (CBR)",
    "файл с диска (скачан или в кэше)": "file from disk (saved or cached)", "файл с Яндекс Музыки": "file from Yandex Music",
    "стерео": "stereo", "стерео (joint stereo)": "stereo (joint stereo)", "два моно-канала": "two mono channels", "моно": "mono",
    "медленно — ларго, адажио": "slow — largo, adagio", "неспешно — адажио": "unhurried — adagio", "умеренно — анданте, модерато": "moderate — andante, moderato",
    "оживлённо — аллегретто": "lively — allegretto", "быстро — аллегро": "fast — allegro", "очень быстро — виваче": "very fast — vivace", "стремительно — престо": "rapid — presto",
    "мажор": "major", "минор": "minor",
    "Оценка по ударам в середине трека. Бывает, что верный темп — вдвое меньше или больше": "Estimated from the beats in the middle of the track. Sometimes the right tempo is half or double",
    "Оценка по нотам за весь трек (профили Крумхансла). У модальной и атональной музыки может ошибаться": "Estimated from the notes across the whole track (Krumhansl profiles). Can be wrong for modal and atonal music",
    "Средняя громкость (RMS) и самый громкий момент относительно максимума": "Average loudness (RMS) and the loudest moment relative to full scale",
    "Разделить на дорожки": "Split into stems",
    "Только выделенный отрезок": "Selected clip only", "Сила": "Strength", "Выше — чище вокал и «минус», но больше «булькающих» хвостов": "Higher — cleaner vocals and instrumental, but more watery artifacts",
    "Разделить": "Split", "Отмена": "Cancel", "Вокал": "Vocals", "Бит": "Beat", "вокал": "vocals", "бит": "beat", "Сохранить": "Save", "Сохраняю…": "Saving…",
    "Не удалось разделить: {}": "Couldn't split: {}",
    "Сохранение дорожек пока недоступно в приложении.": "Saving stems isn't available in the app yet.", "Играть": "Play", "Скачать": "Download", "Скачать трек": "Download track", "Закрыть трек": "Close the track", "Готовлю файл…": "Preparing the file…", "«{}» — скачан": "“{}” downloaded", "Не удалось скачать: {}": "Couldn't download: {}", "Нужны разрешения «Звук треков» и «Свои треки»": "The “Track audio” and “Own tracks” permissions are needed", "Без нейросети": "Without neural net", "Ключ сервера": "Server key", "серверу нужен ключ": "the server needs a key", "сервер вернул не то": "the server returned unexpected data",
    "Информация о треке": "Track info", "Разделить на вокал и бит": "Split into vocals and beat",
    "Выбери «Информация о треке» в меню «⋯» любого трека — или открой трек в студии: здесь появятся темп, тональность, громкость, формат и всё, что известно о файле.":
      "Choose “Track info” in any track's “⋯” menu — or open a track in Studio: tempo, key, loudness, format and everything known about the file will appear here.",
    "У своей версии звука для разбора нет — «Открыть исходник в студии» откроет трек Яндекс Музыки.": "A version of your own has no audio to analyze — “Open the original in Studio” opens the Yandex Music track.",
    "Звук": "Sound", "Файл": "File", "Исходник": "Original", "Номер": "ID", "в Яндекс Музыке": "in Yandex Music", "своя версия: обрезка исходного трека": "your own version: a trim of the original track",
    "Пик-фактор": "Crest factor", "{} дБ": "{} dB", "сильно сжато (громкий мастеринг)": "heavily compressed (loud mastering)", "обычная динамика": "normal dynamics", "живая, широкая динамика": "live, wide dynamics",
    "Разница между самым громким моментом и средней громкостью: чем она меньше, тем сильнее трек сжат компрессором": "The gap between the loudest moment and the average loudness: the smaller it is, the more the track is compressed",
    "Стерео": "Stereo", "по сути моно": "essentially mono", "узкое стерео": "narrow stereo", "широкое стерео": "wide stereo", "очень широкое, местами в противофазе": "very wide, partly out of phase",
    "Корреляция левого и правого каналов: 1 — одинаковые (моно), около 0 — независимые, меньше нуля — в противофазе": "Correlation of the left and right channels: 1 — identical (mono), about 0 — independent, below 0 — out of phase",
    "Полоса частот": "Bandwidth", "до {}": "up to {}", "до самого края": "all the way up", "выше — тишина: срез кодера или записи": "silence above: encoder or recording cutoff",
    "Верхняя частота, где в звуке ещё что-то есть. У mp3 по ней видно срез кодера (16, 19, 20 кГц)": "The highest frequency with anything in it. For mp3 it shows the encoder cutoff (16, 19, 20 kHz)",
    "{} кадров mp3": "{} mp3 frames", "пик {} дБFS": "peak {} dBFS", "{} дБ RMS": "{} dB RMS", "{} кбит/с": "{} kbps", "{} кГц": "{} kHz", "{} МБ": "{} MB", "{} КБ": "{} KB", "{} с": "{} s",
  };
  const NOTE_EN = { "до": "C", "до-диез": "C♯", "ре": "D", "ми-бемоль": "E♭", "ми": "E", "фа": "F", "фа-диез": "F♯", "соль": "G", "ля-бемоль": "A♭", "ля": "A", "си-бемоль": "B♭", "си": "B" };
  const en = () => window.Whisper?.lang === "en";
  // t("Не удалось сохранить: {}", err) — {} по порядку
  window.t = (s, ...a) => {
    let out = en() && EN[s] ? EN[s] : s;
    for (const v of a) out = out.replace("{}", v);
    return out;
  };
  window.tNote = (n) => (en() ? NOTE_EN[n] || n : n);
  // разметка: текстовые узлы и title/placeholder; исходник запоминается, чтобы вернуть русский
  const orig = new WeakMap();
  window.translatePage = () => {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (n.parentElement?.closest("#stuList, #stuInfo, #stuTitle, #stuArtist, #stuSideTitle, #stuSideArtist")) continue;
      if (!orig.has(n)) orig.set(n, n.nodeValue);
      const src = orig.get(n), key = src.trim();
      n.nodeValue = en() && EN[key] ? src.replace(key, EN[key]) : src;
    }
    for (const el of document.querySelectorAll("[title], [placeholder]")) {
      for (const a of ["title", "placeholder"]) {
        if (!el.hasAttribute(a)) continue;
        const k = "data-ru-" + a;
        if (!el.hasAttribute(k)) el.setAttribute(k, el.getAttribute(a));
        const src = el.getAttribute(k);
        el.setAttribute(a, en() && EN[src] ? EN[src] : src);
      }
    }
    document.title = window.t("Студия");
  };
})();
