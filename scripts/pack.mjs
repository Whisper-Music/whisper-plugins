// Сборка плагинов: plugins/<id>/ → dist/<id>.wplug (zip) и index.json для «Библиотеки плагинов» в приложении.
// Node 18+, без зависимостей:  node scripts/pack.mjs            — все плагины
//                              node scripts/pack.mjs studio     — один
//                              node scripts/pack.mjs --check    — проверка без записи (её запускает CI на пул-реквест):
//                                                                  формат, запрещённое в коде, dist и index.json собраны,
//                                                                  версия поднята, если плагин изменился (--base <ветка>)
// Проверяет то же, что приложение при установке (plugins.rs): id, имена и типы файлов, разрешения, страницу и значок.
// Превью для библиотеки — previews/<id>.png | .jpg | .webp (16:9), если есть.
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { execFileSync } from "node:child_process";

const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const PERMISSIONS = ["page", "settings", "widget", "ui", "trackMenu", "player", "likes", "queue", "catalog", "playlists", "audio", "library", "cast", "automation", "wave"];
const TABS = ["look", "ui", "play", "out", "app", "int", "data"];
const TYPES = ["html", "js", "css", "json", "svg", "png", "jpg", "jpeg", "webp", "gif", "woff2", "woff", "txt"];
const MAX_FILES = 200, MAX_FILE = 10 << 20, MAX_TOTAL = 30 << 20;
const idOk = (s) => /^[a-z0-9][a-z0-9-]{0,47}$/.test(s);
const fileOk = (p) => p.length <= 160 && p.split("/").length <= 4 && p.split("/").every((s) => /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(s))
  && TYPES.includes(p.split(".").pop().toLowerCase());

// ---------- zip (stored / deflate) ----------
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = (b) => { let c = -1; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function zip(files) {
  const parts = [], dir = [];
  let off = 0;
  for (const { name, data } of files) {
    const nm = Buffer.from(name, "utf8"), crc = crc32(data);
    const def = deflateRawSync(data, { level: 9 });
    const useDef = def.length < data.length, body = useDef ? def : data, method = useDef ? 8 : 0;
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(method, 8);
    lh.writeUInt32LE(0, 10); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(body.length, 18); lh.writeUInt32LE(data.length, 22);
    lh.writeUInt16LE(nm.length, 26); lh.writeUInt16LE(0, 28);
    parts.push(lh, nm, body);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(method, 10);
    ch.writeUInt32LE(0, 12); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(body.length, 20); ch.writeUInt32LE(data.length, 24);
    ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(off, 42);
    dir.push(ch, nm);
    off += 30 + nm.length + body.length;
  }
  const cd = Buffer.concat(dir), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cd, end]);
}

// ---------- плагин ----------
function walk(dir) {
  const out = [];
  for (const n of readdirSync(dir).sort()) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) out.push(...walk(p)); else out.push(p);
  }
  return out;
}
function pack(id) {
  const dir = join(ROOT, "plugins", id);
  const fail = (m) => { throw new Error(`${id}: ${m}`); };
  const m = JSON.parse(readFileSync(join(dir, "plugin.json"), "utf8"));
  if (m.id !== id || !idOk(id)) fail("id в plugin.json должен совпадать с папкой: латиница в нижнем регистре, цифры, «-»");
  if (!m.name) fail("нет name");
  // текстовые файлы — с переводами строк LF: git на Windows мог отдать их с CRLF, а плагин должен собираться одинаково везде
  const TEXT = /\.(?:html|js|css|json|svg|txt)$/i;
  const files = walk(dir).map((p) => { const name = relative(dir, p).split(sep).join("/"), raw = readFileSync(p);
    return { name, data: TEXT.test(name) ? Buffer.from(raw.toString("utf8").replace(/\r\n/g, "\n"), "utf8") : raw }; })
    .filter((f) => !/(^|\/)\./.test(f.name));
  if (files.length > MAX_FILES) fail(`больше ${MAX_FILES} файлов`);
  let total = 0;
  for (const f of files) {
    if (f.name !== "plugin.json" && !fileOk(f.name)) fail(`файл «${f.name}» плагину не положен`);
    if (f.data.length > MAX_FILE) fail(`«${f.name}» больше 10 МБ`);
    total += f.data.length;
  }
  if (total > MAX_TOTAL) fail("больше 30 МБ");
  const names = new Set(files.map((f) => f.name));
  const entry = m.entry || "index.html";
  if (!entry.endsWith(".html") || !names.has(entry)) fail(`нет страницы «${entry}»`);
  for (const p of m.permissions || []) if (!PERMISSIONS.includes(p)) fail(`неизвестное разрешение «${p}»`);
  // сайты, к которым плагин просит доступ (как net_origin в plugins.rs): https + имя сайта, не IP и не локальная сеть
  const network = [];
  for (const o of m.network || []) {
    let u = null;
    try { u = new URL(o); } catch {}
    const h = u?.hostname.toLowerCase() || "";
    const bad = !u || u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443") || /^[\d.]+$|^\[|:/.test(h)
      || !h.includes(".") || h === "localhost" || /\.(localhost|local|lan|internal|home\.arpa)$/.test(h);
    if (bad) fail(`адрес «${o}» в network не подходит — только https://имя-сайта`);
    if (!network.includes("https://" + h)) network.push("https://" + h);
  }
  if (network.length > 8) fail("больше 8 адресов в network");
  // радио: http или https, имя сайта (не IP и не локальная сеть), можно с портом — до 16
  const radio = [];
  for (const o of m.radio || []) {
    let u = null;
    try { u = new URL(String(o)); } catch {}
    const h = u && u.hostname.toLowerCase();
    const bad = !u || !/^https?:$/.test(u.protocol) || u.username || u.password || !h.includes(".") || /^[\d.]+$/.test(h) || h.includes(":")
      || h === "localhost" || /\.(localhost|local|lan|internal|home\.arpa)$/.test(h);
    if (bad) fail(`радио «${o}» не подходит — только http(s)://имя-сайта[:порт]`);
    const n = `${u.protocol}//${h}${u.port ? ":" + u.port : ""}`;
    if (!radio.includes(n)) radio.push(n);
  }
  if (radio.length > 16) fail("больше 16 адресов в radio");
  if (m.page) {
    if (!(m.permissions || []).includes("page")) fail("своя страница (page) — нужно разрешение «page»");
    if (m.page.icon && !names.has(m.page.icon)) fail(`нет значка «${m.page.icon}»`);
  }
  if (m.settings) {
    if (!(m.permissions || []).includes("settings")) fail("карточка в настройках (settings) — нужно разрешение «settings»");
    if (m.settings.tab && !TABS.includes(m.settings.tab)) fail(`вкладки настроек «${m.settings.tab}» нет: ${TABS.join(", ")}`);
    const se = m.settings.entry || entry;
    if (!se.endsWith(".html") || !names.has(se)) fail(`нет страницы «${se}»`);
  }
  if (m.widget) {
    if (!(m.permissions || []).includes("widget")) fail("виджет (widget) — нужно разрешение «widget»");
    const we = m.widget.entry || entry;
    if (!we.endsWith(".html") || !names.has(we)) fail(`нет страницы «${we}»`);
    const { width: w, height: h } = m.widget;
    if (!(Number.isInteger(w) && w >= 80 && w <= 600 && Number.isInteger(h) && h >= 40 && h <= 600)) fail("размер виджета — ширина 80…600, высота 40…600");
  }
  const preview = ["png", "jpg", "webp"].map((e) => `previews/${id}.${e}`).find((p) => existsSync(join(ROOT, p)));
  const item = { id, name: m.name, version: m.version || "", author: m.author || "", description: m.description || "",
    permissions: m.permissions || [], ...(network.length ? { network } : {}), file: `dist/${id}.wplug`, ...(preview ? { preview } : {}) };
  return { item, files, m };
}

// ---------- что в коде плагина не пройдёт или не положено ----------
// Ошибка — то, что в приложении всё равно не заработает (CSP, песочница) или выглядит как попытка выбраться из неё.
// Предупреждение — то, на что стоит посмотреть при проверке пул-реквеста.
const RULES = [
  ["err", /__TAURI|\bwindow\.ipc\b|chrome\.webview|webkit\.messageHandlers|ipc\.localhost/, "обращение к мосту приложения — плагину оно недоступно, а попытка выглядит как побег из песочницы"],
  ["err", /\beval\s*\(|\bnew\s+Function\s*\(|set(?:Timeout|Interval)\s*\(\s*["'`]/, "код из строки (eval, new Function) — CSP плагина его запрещает"],
  ["err", /<script\b[^>]*\btype\s*=\s*["']?module/i, "type=\"module\" в песочнице не грузится — только обычные <script src>", "html"],
  ["err", /<script\b(?![^>]*\bsrc\s*=)[^>]*>\s*\S/i, "встроенный <script> — CSP плагина его не выполнит, вынеси в файл", "html"],
  ["err", /\son[a-z]+\s*=\s*["']/i, "обработчик в разметке (onclick=…) — CSP плагина его не выполнит", "html"],
  ["warn", /\b(?:src|href)\s*=\s*["']https?:\/\//i, "внешний адрес в разметке — сеть плагину закрыта, загрузится только картинка с Яндекса", "html"],
  ["warn", /(?<!net\.)\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon)\b/, "сетевой запрос — сеть плагину закрыта: Whisper.net.fetch и network в plugin.json"],
  ["warn", /\b(?:localStorage|sessionStorage|indexedDB|document\.cookie)\b/, "хранилище браузера в песочнице недоступно — есть Whisper.storage"],
];
function lint(id, files, m) {
  const out = [];
  for (const f of files) {
    const ext = f.name.split(".").pop().toLowerCase();
    if (!["js", "html"].includes(ext)) continue;
    const text = f.data.toString("utf8");
    for (const [lvl, re, why, only] of RULES) {
      if (only && only !== ext) continue;
      const hit = re.exec(text);
      if (hit) out.push([lvl, `${id}/${f.name}:${text.slice(0, hit.index).split("\n").length}: ${why}`]);
    }
  }
  for (const o of m.radio || []) out.push(["warn", `${id}: радио — ${o}: проверь, что это открытая станция, которую можно ретранслировать`]);
  for (const o of m.network || []) out.push(["warn", `${id}: доступ в сеть — ${o}: проверь, что это за сервис, что туда уходит и есть ли у него политика конфиденциальности`]);
  if ((m.description || "").length > 120) out.push(["warn", `${id}: описание длиннее 120 символов — в библиотеке нужно коротко`]);
  if (!m.version) out.push(["warn", `${id}: нет version — без неё приложение не покажет «Обновить»`]);
  return out;
}

// ---------- проверка собранного: dist/<id>.wplug совпадает с папкой ----------
function unzip(b) {
  let e = -1;
  for (let p = b.length - 22; p >= 0; p--) if (b.readUInt32LE(p) === 0x06054b50) { e = p; break; }
  if (e < 0) throw new Error("не zip");
  const out = new Map();
  let p = b.readUInt32LE(e + 16);
  for (let k = 0, n = b.readUInt16LE(e + 10); k < n; k++) {
    const method = b.readUInt16LE(p + 10), csize = b.readUInt32LE(p + 20), nl = b.readUInt16LE(p + 28);
    const name = b.toString("utf8", p + 46, p + 46 + nl), off = b.readUInt32LE(p + 42);
    const start = off + 30 + b.readUInt16LE(off + 26) + b.readUInt16LE(off + 28), raw = b.subarray(start, start + csize);
    out.set(name, method === 8 ? inflateRawSync(raw) : Buffer.from(raw));
    p += 46 + nl + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
  }
  return out;
}
const sameFiles = (files, z) => z.size === files.length && files.every((f) => z.get(f.name)?.equals(f.data));
// файл из базовой ветки (для пул-реквеста — то, что сейчас в main): null — его там нет
function fromBase(base, path) {
  try { return execFileSync("git", ["show", `${base}:${path}`], { cwd: ROOT, maxBuffer: 64 << 20 }); } catch { return null; }
}

const args = process.argv.slice(2);
const CHECK = args.includes("--check");
const base = args.includes("--base") ? args[args.indexOf("--base") + 1] : null;
const only = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--base");
const ids = readdirSync(join(ROOT, "plugins")).filter((n) => statSync(join(ROOT, "plugins", n)).isDirectory());
const idxPath = join(ROOT, "index.json");
const prev = existsSync(idxPath) ? JSON.parse(readFileSync(idxPath, "utf8")).plugins || [] : [];
const byId = new Map(prev.map((p) => [p.id, p]));
const baseIdx = base ? JSON.parse(fromBase(base, "index.json")?.toString() || "{}").plugins || [] : [];
let bad = 0, warns = 0;
for (const id of ids) {
  if (only && id !== only) continue;
  const bad0 = bad;
  try {
    const { item, files, m } = pack(id);
    for (const [lvl, msg] of lint(id, files, m)) {
      if (lvl === "err") { console.error("✖ " + msg); bad++; } else { console.warn("⚠ " + msg); warns++; }
    }
    if (CHECK) {
      const dist = join(ROOT, "dist", `${id}.wplug`);
      if (!existsSync(dist) || !sameFiles(files, unzip(readFileSync(dist)))) { console.error(`✖ ${id}: dist/${id}.wplug не совпадает с plugins/${id} — запусти node scripts/pack.mjs ${id}`); bad++; }
      const was = baseIdx.find((p) => p.id === id), old = base && fromBase(base, `dist/${id}.wplug`);
      if (was && old && !sameFiles(files, unzip(old)) && was.version === item.version) { console.error(`✖ ${id}: плагин изменился, а версия та же (${item.version}) — подними version в plugin.json`); bad++; }
      if (was && (was.network || []).join() !== (item.network || []).join()) console.warn(`⚠ ${id}: сайты изменились: ${(was.network || []).join(", ") || "—"} → ${(item.network || []).join(", ") || "—"}`);
      if (was && was.permissions.join() !== item.permissions.join()) console.warn(`⚠ ${id}: разрешения изменились: ${was.permissions.join(", ") || "—"} → ${item.permissions.join(", ") || "—"}`);
      if (!was && base) console.warn(`⚠ ${id}: новый плагин — проверь код целиком`);
      if (bad === bad0) console.log(`✔ ${id} ${item.version} — проверен`);
    } else {
      mkdirSync(join(ROOT, "dist"), { recursive: true });
      const out = zip(files);
      writeFileSync(join(ROOT, "dist", `${id}.wplug`), out);
      console.log(`✔ ${id} ${item.version} — ${files.length} файлов, ${(out.length / 1024).toFixed(1)} КБ`);
    }
    byId.set(id, item);
  } catch (e) { console.error("✖ " + e.message); bad++; }
}
for (const id of [...byId.keys()]) if (!ids.includes(id)) byId.delete(id);       // папку убрали — и из списка
const idx = JSON.stringify({ version: 1, plugins: [...byId.values()].sort((a, b) => a.id.localeCompare(b.id)) }, null, 2) + "\n";
if (CHECK) {
  if (!only && (!existsSync(idxPath) || readFileSync(idxPath, "utf8").replace(/\r/g, "") !== idx)) { console.error("✖ index.json не собран — запусти node scripts/pack.mjs"); bad++; }
  for (const f of readdirSync(join(ROOT, "dist"))) if (!ids.includes(f.replace(/\.wplug$/, ""))) { console.error(`✖ dist/${f} — плагина с такой папкой нет`); bad++; }
  console.log(bad ? `Ошибок: ${bad}, предупреждений: ${warns}` : `Всё в порядке${warns ? `, предупреждений: ${warns}` : ""}`);
} else writeFileSync(idxPath, idx);
if (bad) process.exit(1);
