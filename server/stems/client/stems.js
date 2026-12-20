// Разделение трека на вокал и бит в «Студии» — без сети и нейросетей, прямо в странице плагина.
// Это сигнальная обработка (DSP), а не ИИ: она слышимо убирает голос из «минуса» и вынимает его отдельно,
// но на плотных миксах остаются «хвосты» — у настоящих нейросетей (Demucs и т. п.) качество выше.
// Как работает: звук режется на короткие окна (STFT), и для каждой точки «время × частота» считается маска «это вокал»:
//   · центр — вокал почти всегда по центру стерео: сравниваем левый и правый каналы (одинаково громкие и в фазе → центр);
//   · гармоничность — голос тянется во времени (гармоники), барабаны — короткие вспышки на всех частотах (по Фицджеральду);
//   · маска — гладкая ступенька: что явно похоже на вокал, берётся целиком, остальное отдаётся биту;
//   · диапазон — ниже ~100 Гц (бас, бочка) и выше ~12 кГц (тарелки, шипение) голосу не отдаём.
// Бит = исходный звук − вокал по мягкой маске; сама дорожка вокала берётся по более строгой маске — в ней меньше бита.
//   studioStems.separate({ sr, left, right, strength, onProgress, cancelled }) → Promise<{ vocal: [L, R], beat: [L, R] }>
//   studioStems.toWav([L, R], sr) → ArrayBuffer (WAV 16 бит)
// Обычный скрипт (в песочнице плагина модули не грузятся): отдаёт window.studioStems для main.js.
(() => {
"use strict";
const N = 4096, HOP = 1024, BINS = N / 2 + 1;
const MARG = 8, BLOCK = 96;                     // кадры: запас для сглаживания по времени и размер пачки
const TS = 8, FS = 16;                          // полуширина сглаживания: по времени (кадры) и по частоте (бины)

// ---------- БПФ ----------
function plan(n) {
  const bits = Math.log2(n), rev = new Uint16Array(n), cos = new Float64Array(n / 2), sin = new Float64Array(n / 2);
  for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b); rev[i] = r; }
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos((2 * Math.PI * i) / n); sin[i] = -Math.sin((2 * Math.PI * i) / n); }
  return { n, rev, cos, sin };
}
function fft(p, re, im) {                       // на месте
  const { n, rev, cos, sin } = p;
  for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1, step = n / size;
    for (let i = 0; i < n; i += size) {
      for (let j = 0, k = 0; j < half; j++, k += step) {
        const a = i + j, b = a + half, wr = cos[k], wi = sin[k];
        const tr = re[b] * wr - im[b] * wi, ti = re[b] * wi + im[b] * wr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
      }
    }
  }
}
const P = plan(N);
const WIN = new Float32Array(N);
for (let i = 0; i < N; i++) WIN[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);
const SCALE = 1 / (N * 1.5);                    // сумма квадратов окна Ханна при перекрытии в 4 раза = 1,5
const tick = () => new Promise((r) => setTimeout(r, 0));

// вес диапазона голоса: ниже f0 (80 Гц) — 0, к f1 (200 Гц) — 1; выше 8 кГц плавно до 0,5 к 16 кГц
const bandWeights = (sr, f0 = 80, f1 = 200) => {
  const w = new Float32Array(BINS);
  for (let k = 0; k < BINS; k++) {
    const f = (k * sr) / N;
    const lo = f <= f0 ? 0 : f >= f1 ? 1 : (f - f0) / (f1 - f0);
    const hi = f <= 8000 ? 1 : f >= 16000 ? 0.5 : 1 - (0.5 * (f - 8000)) / 8000;
    w[k] = lo * hi;
  }
  return w;
};

// strength 0…1: какую долю «середины» звука считать вокалом (выше — строже: чище вокал и «минус», но больше «дыр» в голосе)
// Пороги не заданы числами, а подбираются по самому треку: сначала замеряем выборку кадров — насколько тональная середина
// (голос, лид) лежит по центру стерео и как распределены оценки «похоже на вокал» — и ставим порог так, чтобы вокалу
// досталась нужная доля энергии. Поэтому на треке с широким голосом и на почти моно-треке маска настраивается по-разному.
async function separate({ sr, left, right, strength = 0.5, onProgress, cancelled }) {
  const len = left.length, R = right || left;
  const vL = new Float32Array(len), vR = new Float32Array(len);          // вокал «в запас» — из него вычитается бит
  const wL = new Float32Array(len), wR = new Float32Array(len);          // вокал для прослушивания и сохранения — строже
  const F = Math.floor((len + N) / HOP) + 1;    // кадры; сигнал сдвинут на N от начала, чтобы края покрыли 4 окна
  const sg = Math.max(0, Math.min(1, strength));
  const bw = bandWeights(sr, 110, 280);                 // из бита голос вычитаем только выше ~150 Гц: бочка и бас остаются в нём
  const bwv = bandWeights(sr, 130, 320);                // для дорожки вокала бас и низ «бочки» отрезаем жёстче
  const re = new Float64Array(N), im = new Float64Array(N);
  const ext = BLOCK + 2 * MARG;
  const Lr = new Float32Array(ext * BINS), Li = new Float32Array(ext * BINS), Rr = new Float32Array(ext * BINS), Ri = new Float32Array(ext * BINS);
  const A = new Float32Array(ext * BINS);       // корень из амплитуды середины (сжатие, чтобы громкие пики не давили остальное)
  const H = new Float32Array(BINS), pre = new Float64Array(BINS + 1);
  const cF = new Float32Array(BINS), hF = new Float32Array(BINS), eF = new Float32Array(BINS);
  const mk = new Float32Array(BINS), sm = new Float32Array(BINS), mv = new Float32Array(BINS), smv = new Float32Array(BINS);
  const kLo = Math.max(1, Math.round((250 * N) / sr)), kHi = Math.min(BINS - 1, Math.round((3500 * N) / sr));   // «середина»: 250 Гц … 3,5 кГц

  // 1) спектры левого и правого каналов кадров [e0, e1) за одно БПФ: левый — вещественная часть, правый — мнимая
  function loadBlock(e0, e1) {
    for (let f = e0; f < e1; f++) {
      const s = f * HOP - N;
      for (let n = 0; n < N; n++) {
        const i = s + n, w = WIN[n];
        if (i >= 0 && i < len) { re[n] = left[i] * w; im[n] = R[i] * w; } else { re[n] = 0; im[n] = 0; }
      }
      fft(P, re, im);
      const base = (f - e0) * BINS;
      for (let k = 0; k < BINS; k++) {
        const k2 = (N - k) & (N - 1), zr = re[k], zi = im[k], cr = re[k2], ci = -im[k2];
        const lr = 0.5 * (zr + cr), li = 0.5 * (zi + ci), rr = 0.5 * (zi - ci), ri = -0.5 * (zr - cr);
        const o = base + k;
        Lr[o] = lr; Li[o] = li; Rr[o] = rr; Ri[o] = ri;
        const mr = 0.5 * (lr + rr), mi = 0.5 * (li + ri);
        A[o] = Math.sqrt(Math.sqrt(mr * mr + mi * mi));
      }
    }
  }
  // 2) для кадра f: «центр» c (1 — одинаково громко и в фазе), «протяжность» h (0…1) и энергия e по каждому бину
  function scoreFrame(f, e0, e1) {
    const t = (f - e0) * BINS;
    // гармоническая часть: среднее по времени; ударная: среднее по частоте
    const j0 = Math.max(e0, f - TS), j1 = Math.min(e1 - 1, f + TS), cnt = j1 - j0 + 1;
    H.fill(0);
    for (let j = j0; j <= j1; j++) { const b = (j - e0) * BINS; for (let k = 0; k < BINS; k++) H[k] += A[b + k]; }
    pre[0] = 0;
    for (let k = 0; k < BINS; k++) pre[k + 1] = pre[k] + A[t + k];
    for (let k = 0; k < BINS; k++) {
      const hv = H[k] / cnt, a = Math.max(0, k - FS), b = Math.min(BINS - 1, k + FS);
      const pv = (pre[b + 1] - pre[a]) / (b - a + 1);
      hF[k] = (hv * hv) / (hv * hv + pv * pv + 1e-12);
      const o = t + k, lr = Lr[o], li = Li[o], rr = Rr[o], ri = Ri[o];
      const e = lr * lr + li * li + rr * rr + ri * ri;
      let c = e > 1e-14 ? (2 * (lr * rr + li * ri)) / e : 0;
      cF[k] = c < 0 ? 0 : c; eF[k] = e;
    }
    return t;
  }

  // ---------- замер трека ----------
  const NS = 22, SB = 20;                        // сколько кусков и сколько кадров в куске
  const cap = NS * SB * (kHi - kLo + 1);
  const sc = new Float32Array(cap), sh = new Float32Array(cap), se = new Float32Array(cap);
  let ns = 0;
  for (let q = 0; q < NS; q++) {
    if (cancelled?.()) throw new Error("cancelled");
    const f0 = Math.floor(((F - SB) * (q + 0.5)) / NS), f1 = Math.min(F, f0 + SB);
    if (f0 < 0) continue;
    const e0 = Math.max(0, f0 - MARG), e1 = Math.min(F, f1 + MARG);
    loadBlock(e0, e1);
    for (let f = f0; f < f1; f++) {
      scoreFrame(f, e0, e1);
      for (let k = kLo; k <= kHi; k++) { sc[ns] = cF[k]; sh[ns] = hF[k]; se[ns] = eF[k]; ns++; }
    }
    await tick();
  }
  const prm = tune(sc, sh, se, ns, sg);
  onProgress?.(0.02);

  // ---------- разделение ----------
  for (let f0 = 0; f0 < F; f0 += BLOCK) {
    if (cancelled?.()) throw new Error("cancelled");
    const f1 = Math.min(F, f0 + BLOCK), e0 = Math.max(0, f0 - MARG), e1 = Math.min(F, f1 + MARG);
    loadBlock(e0, e1);
    for (let f = f0; f < f1; f++) {
      const t = scoreFrame(f, e0, e1);
      for (let k = 0; k < BINS; k++) {
        const c = cF[k], h = hF[k];
        let x = (Math.pow(c, prm.cb) * Math.pow(h, prm.hb) * bw[k]) / prm.hiB;       // мягкая маска — для вычитания голоса из бита
        x = x > 1 ? 1 : x;
        mk[k] = x * x * (3 - 2 * x);
        let y = (Math.pow(c, prm.cv) * Math.pow(h, prm.hv) * bwv[k]) / prm.hiV;      // строгая — сама дорожка вокала
        y = y > 1 ? 1 : y;
        mv[k] = y * y * (3 - 2 * y);
      }
      for (let k = 0; k < BINS; k++) sm[k] = 0.25 * mk[Math.max(0, k - 1)] + 0.5 * mk[k] + 0.25 * mk[Math.min(BINS - 1, k + 1)];
      for (let k = 0; k < BINS; k++) smv[k] = 0.25 * mv[Math.max(0, k - 1)] + 0.5 * mv[k] + 0.25 * mv[Math.min(BINS - 1, k + 1)];
      synth(f, t, sm, vL, vR);
      synth(f, t, smv, wL, wR);
    }
    onProgress?.(0.02 + 0.98 * Math.min(1, f1 / F));
    await tick();
  }
  const bL = new Float32Array(len), bR = new Float32Array(len);
  for (let i = 0; i < len; i++) { bL[i] = left[i] - vL[i]; bR[i] = R[i] - vR[i]; }
  const out = { vocal: [wL, wR], beat: [bL, bR] };
  Object.defineProperty(out, "params", { value: prm });
  return out;

  // маска → обратное БПФ → наложение окон в выходные массивы
  function synth(f, t, mask, outL, outR) {
    for (let k = 0; k < BINS; k++) {
      const m = mask[k], o = t + k;
      const lvr = Lr[o] * m, lvi = Li[o] * m, rvr = Rr[o] * m, rvi = Ri[o] * m;
      re[k] = lvr - rvi; im[k] = lvi + rvr;
      if (k > 0 && k < N / 2) { re[N - k] = lvr + rvi; im[N - k] = -lvi + rvr; }
    }
    fft(P, im, re);                           // обратное БПФ: поменять местами вещественную и мнимую части
    const s = f * HOP - N;
    for (let n = 0; n < N; n++) {
      const i = s + n;
      if (i >= 0 && i < len) { const w = WIN[n] * SCALE; outL[i] += re[n] * w; outR[i] += im[n] * w; }
    }
  }
}

// Подбор весов по замеру: c — центр, h — протяжность, e — энергия точек «время × частота» из середины спектра.
function tune(c, h, e, n, sg) {
  let tot = 0;
  for (let i = 0; i < n; i++) tot += e[i];
  const def = { k: 1, cMed: 1, cv: 5, hv: 3, hiV: 0.3, cb: 2.4, hb: 0.7, hiB: 0.3 };
  if (!(tot > 1e-9)) return def;
  // 1) насколько тональная середина лежит по центру: медиана c среди «протяжных» точек, взвешенная энергией
  const B = 40, hist = new Float64Array(B);
  let ht = 0;
  for (let i = 0; i < n; i++) if (h[i] > 0.5) { hist[Math.min(B - 1, (c[i] * B) | 0)] += e[i]; ht += e[i]; }
  let cMed = 1;
  if (ht > 0.02 * tot) { let a = 0; for (let b = 0; b < B; b++) { a += hist[b]; if (a >= ht / 2) { cMed = (b + 0.5) / B; break; } } }
  // 2) чем шире голос (низкий cMed), тем меньше доверяем «центру» и тем больше «протяжности»
  const k = Math.max(0.2, Math.min(1, (cMed - 0.3) / 0.6));
  const cv = (3 + 2 * sg) * k + 0.3, hv = 2.5 + 1.5 * (1 - k);
  const cb = 1.5 * k + 0.3, hb = 1;
  // 3) порог — так, чтобы оценка выше него забирала нужную долю энергии середины
  const shareV = 0.65 - 0.4 * sg, shareB = Math.min(0.92, shareV + 0.3);
  const idx = new Uint32Array(n); for (let i = 0; i < n; i++) idx[i] = i;
  const sv = new Float32Array(n), sb = new Float32Array(n);
  for (let i = 0; i < n; i++) { sv[i] = Math.pow(c[i], cv) * Math.pow(h[i], hv); sb[i] = Math.pow(c[i], cb) * Math.pow(h[i], hb); }
  const quant = (s, share) => {
    const order = Array.from(idx).sort((a, b) => s[b] - s[a]);
    let a = 0;
    for (const i of order) { a += e[i]; if (a >= share * tot) return Math.max(1e-4, s[i]); }
    return 1e-4;
  };
  // потолок порога: треку, где вокала мало или он тихий, порог только понижается (мягче), но никогда не строже базового
  return { k, cMed, cv, hv, hiV: Math.min(0.08 + 0.14 * sg, quant(sv, shareV)), cb, hb, hiB: Math.min(0.06 + 0.12 * sg, quant(sb, shareB)) };
}

// WAV, 16 бит, интерлив; значения за пределами ±1 обрезаются
function toWav(chs, sr) {
  const n = chs[0].length, c = chs.length, out = new ArrayBuffer(44 + n * c * 2), v = new DataView(out);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, "RIFF"); v.setUint32(4, 36 + n * c * 2, true); str(8, "WAVE"); str(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, c, true); v.setUint32(24, sr, true);
  v.setUint32(28, sr * c * 2, true); v.setUint16(32, c * 2, true); v.setUint16(34, 16, true); str(36, "data"); v.setUint32(40, n * c * 2, true);
  let o = 44;
  for (let i = 0; i < n; i++) for (let k = 0; k < c; k++) { const x = Math.max(-1, Math.min(1, chs[k][i])); v.setInt16(o, x < 0 ? x * 32768 : x * 32767, true); o += 2; }
  return out;
}

window.studioStems = { separate, toWav };
})();
