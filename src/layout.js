// 排版引擎：把樂譜轉成繪圖指令。螢幕 (SVG)、列印、PNG (Canvas) 共用同一份結果。
import { splitChord } from './model.js';

export const PAGE_W = 794, PAGE_H = 1123; // A4 @96dpi
const MX = 20, CW = PAGE_W - MX * 2, TOP = 128, BOTTOM = PAGE_H - 40;
const TOPH = 34, BOXH = 90, JPH = 38, LYH = 18, GAP = 10;
const RED = '#c22a1f';

// 一律使用系統內建的普通黑體
const SANS = "Arial, 'PingFang TC', 'Microsoft JhengHei', 'Noto Sans TC', 'Noto Sans CJK TC', sans-serif";
const role = (w) => ({ f: SANS, w, k: 0.95 });
export const THEME = {
  ink: '#101114', muted: '#6b7280', paper: '#ffffff', red: '#b91c1c',
  chord: role(700), text: role(400), title: role(700), num: role(500),
};

let mctx;
export const fontString = (o) => `${o.weight} ${o.size}px ${o.font}`;
function measure(s, role, size) {
  mctx ||= document.createElement('canvas').getContext('2d');
  mctx.font = `${role.w} ${size * role.k}px ${role.f}`;
  return mctx.measureText(s).width;
}

export function parseJianpu(src) {
  return src.trim().split(/\s+/).filter(Boolean).map((g) => {
    const notes = [];
    for (const m of g.matchAll(/([#b♮]?)([0-7\-–|])([',._=]*)/g)) {
      const mod = m[3];
      notes.push({
        acc: m[1], d: m[2] === '–' ? '-' : m[2],
        hi: (mod.match(/'/g) || []).length, lo: (mod.match(/,/g) || []).length,
        dot: mod.includes('.'),
        beam: mod.includes('=') ? 2 : Math.min(2, (mod.match(/_/g) || []).length),
      });
    }
    return notes;
  }).filter((g) => g.length);
}

function packRows(bars, perRow) {
  const rows = []; let row = null, used = 0, num = 1, cap = perRow;
  bars.forEach((bar, i) => {
    if (!row || used + Math.min(bar.span, cap) > cap || ((bar.newRow || bar.rowCols) && used)) {
      cap = bar.rowCols || perRow; // 每行可各自設定欄數
      row = []; row.cols = cap; row.slots = bar.rowSlots || 1; rows.push(row); used = 0;
    }
    const units = Math.min(bar.span, cap);
    row.push({ bar, i, col: used, units, from: num });
    used += units; num += bar.blank ? 0 : bar.count;
  });
  return rows;
}

export function layoutSheet(project) {
  const { meta, settings, bars } = project;
  const T = THEME;
  const rows = packRows(bars, settings.perRow);

  const voltaAt = new Array(bars.length).fill(null);
  bars.forEach((b, s) => {
    if (!b.volta) return;
    const end = Math.min(bars.length, s + b.volta.length) - 1;
    for (let i = s; i <= end; i++) voltaAt[i] = { ...b.volta, start: i === s, end: i === end };
  });

  const pages = [];
  let page, y, pageRow = 0;
  const addPage = () => { page = { ops: [], cells: [] }; pages.push(page); y = TOP; pageRow = 0; };

  // ---- 繪圖工具 ----
  const f = (n) => n.toFixed(2);
  const path = (d, width = 1.4, color = T.ink) => page.ops.push({ t: 'path', d, width, color });
  const line = (x1, y1, x2, y2, width = 1.5, color = T.ink) => path(`M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}`, width, color);
  const text = (s, x, yy, size, { role = T.text, color = T.ink, anchor = 'start', max } = {}) => {
    if (!s) return 0;
    let w = measure(s, role, size);
    if (max && w > max) { size *= Math.max(0.2, max / w); w = measure(s, role, size); }
    page.ops.push({ t: 'text', s, x, y: yy, size: size * role.k, font: role.f, weight: role.w, color, anchor });
    return w;
  };
  const dot = (x, yy, r, color = T.ink) => page.ops.push({ t: 'dot', x, y: yy, r, color });
  const rect = (x, yy, w, h, r, fill, stroke) => page.ops.push({ t: 'rect', x, y: yy, w, h, r, fill, stroke });

  const header = (pi) => {
    text(`Key: ${meta.key}`, MX, 52, 26, { role: T.chord, max: 120 });
    const [a, b] = meta.timeSig.split('/');
    if (b) {
      text(a, MX + 14, 81, 19, { role: T.num, anchor: 'middle' });
      line(MX + 3, 86, MX + 25, 86, 1.6);
      text(b, MX + 14, 104, 19, { role: T.num, anchor: 'middle' });
    } else text(meta.timeSig, MX, 94, 20, { role: T.num });
    text(`♩= ${meta.bpm}`, MX + 42, 94, 22, { role: T.chord });
    const tw = Math.max(120, text(meta.title, PAGE_W / 2, 72, 38, { role: T.title, anchor: 'middle', max: 430 }));
    line(PAGE_W / 2 - tw / 2 - 14, 86, PAGE_W / 2 + tw / 2 + 14, 86, 2.2);
    text(`第 ${meta.firstPage + pi} 頁`, PAGE_W - MX, 52, 20, { anchor: 'end' });
  };

  const chordParts = (s) => {
    const c = splitChord(s);
    return c ? [[c.root, 1, 0], [c.quality, 0.72, 0], [c.bass ? '/' + c.bass : '', 0.8, 3]].filter((p) => p[0]) : [[s, 1, 0]];
  };
  const chordWidth = (s, size) => chordParts(s).reduce((a, [t, k]) => a + measure(t, T.chord, size * k) + 0.5, 0);
  const chordText = (s, x, base, size, max) => {
    const parts = chordParts(s);
    const total = parts.reduce((a, [t, k]) => a + measure(t, T.chord, size * k), 0);
    const sc = total > max ? max / total : 1;
    let cx = x;
    for (const [t, k, dy] of parts) cx += text(t, cx, base + dy * sc, size * k * sc, { role: T.chord }) + 0.5;
    return cx - x;
  };

  const jianpu = (bar, x, w, top) => {
    const groups = parseJianpu(bar.jianpu);
    if (!groups.length) return;
    const adv = (n) => 12 + (n.acc ? 6 : 0) + (n.dot ? 5 : 0);
    const gapW = 9;
    const natural = groups.flat().reduce((a, n) => a + adv(n), 0) + gapW * (groups.length - 1);
    const sc = Math.min(1.15, (w - 14) / natural);
    const size = 17 * Math.min(1, sc);
    const base = top + 21;
    let cx = x + 8;
    for (const g of groups) {
      const pos = g.map((n) => {
        const left = cx + (n.acc ? 6 * sc : 0), mid = left + 6 * sc;
        if (n.acc) text(n.acc === '#' ? '♯' : n.acc === 'b' ? '♭' : '♮', left - 1, base - 6, size * 0.7, { role: T.num, anchor: 'middle' });
        if (n.d === '|') line(mid, base - 15, mid, base + 3, 1.2);
        else text(n.d, mid, base, size, { role: T.num, anchor: 'middle' });
        if (n.dot) dot(left + 13.5 * sc, base - 5, 1.7);
        for (let k = 0; k < n.hi; k++) dot(mid, base - 17 - k * 5, 1.8);
        for (let k = 0; k < n.lo; k++) dot(mid, base + 6 + n.beam * 3.5 + k * 5, 1.8);
        cx += adv(n) * sc;
        return { n, a: mid - 5 * sc, b: mid + 5 * sc };
      });
      for (let lv = 1; lv <= 2; lv++) {
        for (let i = 0; i < pos.length; i++) {
          if (pos[i].n.beam < lv) continue;
          let j = i;
          while (pos[j + 1] && pos[j + 1].n.beam >= lv) j++;
          line(pos[i].a, base + 1 + lv * 3.5, pos[j].b, base + 1 + lv * 3.5, 1.2);
          i = j;
        }
      }
      cx += gapW * sc;
    }
  };

  addPage();
  const beats = parseInt(meta.timeSig, 10) || 4;

  for (const row of rows) {
    const hasJ = settings.showJianpu && row.some((c) => c.bar.jianpu.trim());
    const hasL = settings.showJianpu && row.some((c) => c.bar.lyric.trim());
    const extra = (hasJ ? JPH : 0) + (hasL ? LYH : 0);
    const n = settings.rowsPerPage;
    let h;
    if (n) {
      // 固定行數：以整張紙等分（2 行時正好在紙張中線分開）
      const r = Math.min(row.slots, n);
      if (pageRow + r > n) addPage();
      y = pageRow ? (PAGE_H * pageRow) / n : TOP;
      h = (pageRow + r >= n ? BOTTOM : (PAGE_H * (pageRow + r)) / n) - y;
      pageRow += r;
    } else {
      h = TOPH + BOXH + extra + GAP;
      if (y + h > BOTTOM && y > TOP) addPage();
    }
    const BOXH_ = n ? h - TOPH - extra - GAP : BOXH;
    const unit = CW / row.cols;

    row.forEach((cell, ci) => {
      const { bar, i, from } = cell;
      const x = MX + cell.col * unit, w = cell.units * unit, by = y + TOPH, mid = by + BOXH_ / 2;
      page.cells.push({ id: bar.id, i, x, y, w, h: h - GAP / 2, cx: x + w / 2 });

      // 格線
      // 手稿式：沒有橫線，只有分隔小節的長豎線
      if (settings.boxStyle !== 'lines') line(x, by, x + w, by, 1.6);
      line(x, by, x, by + BOXH_, 1.6);
      if (ci === row.length - 1 || settings.boxStyle === 'four') line(x + w, by, x + w, by + BOXH_, 1.6);
      if (settings.boxStyle === 'four') line(x, by + BOXH_, x + w, by + BOXH_, 1.6);

      // 段落標籤
      if (bar.section) {
        const color = bar.sectionColor === 'red' ? T.red : T.ink;
        const tw = Math.min(w - 36, measure(bar.section, T.title, 17));
        if (bar.sectionColor !== 'plain') rect(x + 1, y + 1, tw + 12, 20, 4, null, color);
        text(bar.section, x + 7, y + 16.5, 17, { role: T.title, color, max: w - 36 });
      }
      if (settings.showNumbers && !bar.blank) {
        const label = bar.count > 1 ? `${from}–${from + bar.count - 1}` : `${from}`;
        text(label, x + w - 4, y + 15, 10.5, { color: T.muted, anchor: 'end' });
      }

      // 房子括號（跨行時自動延續）
      const v = voltaAt[i];
      if (v) {
        const vy = y + 24, x1 = x + (v.start ? 3 : 0), x2 = x + w - (v.end ? 3 : 0);
        line(x1, vy, x2, vy, 1.4);
        if (v.start) line(x1, vy, x1, by - 1, 1.4);
        if (v.end && v.closed) line(x2, vy, x2, by - 1, 1.4);
        if (v.start || ci === 0) {
          const lx = v.start && bar.section ? x + Math.min(w - 36, measure(bar.section, T.title, 17)) + 20 : x + 8;
          text(v.start ? v.label : `(${v.label})`, lx, vy - 4, v.start ? 15 : 12, { role: T.num, color: v.start ? T.ink : T.muted });
        }
      }

      // 反覆記號
      const dots = (dx) => { dot(dx, mid - 8, 2.7); dot(dx, mid + 8, 2.7); };
      if (bar.repeatStart) { line(x + 2.5, by, x + 2.5, by + BOXH_, 4.2); line(x + 8, by, x + 8, by + BOXH_, 1.2); dots(x + 14); }
      if (bar.repeatEnd) { line(x + w - 2.5, by, x + w - 2.5, by + BOXH_, 4.2); line(x + w - 8, by, x + w - 8, by + BOXH_, 1.2); dots(x + w - 14); }

      const L = x + (bar.repeatStart ? 20 : 7), R = x + w - (bar.repeatEnd ? 20 : 4), iw = R - L;
      const chords = bar.chords.filter((c) => c.trim());
      const isMulti = bar.count > 1; // 空白格也顯示 ×n，只是不計入小節編號
      const bottom = !!bar.note;
      const base = by + (bottom ? 45 : 54);
      // 固定行數（加高的格子）：字放大、上下左右置中
      const tall = !!n && BOXH_ > 120;
      const CS = Math.min(56, BOXH_ * 0.3), NS = Math.min(24, CS * 0.45);
      const noteLines = bar.note ? bar.note.split('\n') : [];
      const block = CS * 0.75 + noteLines.length * (NS + 12) + (noteLines.length ? 4 : 0);
      const tBase = by + BOXH_ / 2 - block / 2 + CS * 0.75;

      if (tall && bar.mode !== 'rest') {
        if (chords.length) {
          const gap = CS * 0.35;
          let ws = chords.map((c) => chordWidth(c, CS));
          const total = ws.reduce((a, v) => a + v, 0) + gap * (ws.length - 1);
          const k = Math.min(1, (iw - 8) / total);
          let cx0 = (L + R) / 2 - (total * k) / 2;
          chords.forEach((c, i) => { chordText(c, cx0, tBase, CS * k, ws[i] * k + 1); cx0 += (ws[i] + gap) * k; });
        } else if (isMulti) text('%', (L + R) / 2, tBase, CS, { role: T.chord, anchor: 'middle' });
        noteLines.forEach((t, i) => text(t, (L + R) / 2, tBase + (NS + 12) * (i + 1) + 4, NS, { anchor: 'middle', max: iw - 8 }));
      } else if (bar.mode === 'rest') {
        const ly = by + (bar.note ? 40 : 45), a = L + 6, b = R - 6;
        line(a, ly - 9, a, ly + 9, 2.4); line(b, ly - 9, b, ly + 9, 2.4);
        line(a, ly, b, ly, 6.5);
      } else if (!chords.length) {
        if (isMulti) text('%', (L + R) / 2, base + 1, 28, { role: T.chord, anchor: 'middle' });
      } else {
        // 依拍點定位：1 置左、2 對分、3 為 1/3/4 拍、4 為各拍
        const n = chords.length;
        const starts = n === 1 ? [0] : n === 2 ? [0, 0.5]
          : n === 3 ? (beats % 3 === 0 ? [0, 1 / 3, 2 / 3] : [0, 0.5, 0.75]) : [0, 0.25, 0.5, 0.75];
        // 先依拍點擺放；長和弦可借用鄰近空位，整格真的放不下才一起縮小
        let size = n >= 4 ? 22 : 25;
        const gap = 5;
        let widths = chords.map((c) => chordWidth(c, size));
        const need = widths.reduce((a, v) => a + v, 0) + gap * (n - 1);
        if (need > iw - 2) {
          const k = (iw - 2 - gap * (n - 1)) / (need - gap * (n - 1));
          size *= k; widths = widths.map((v) => v * k);
        }
        const xs = starts.map((st) => L + st * iw);
        for (let k = 1; k < n; k++) xs[k] = Math.max(xs[k], xs[k - 1] + widths[k - 1] + gap);
        let limit = R - 1;
        for (let k = n - 1; k >= 0; k--) { xs[k] = Math.min(xs[k], limit - widths[k]); limit = xs[k] - gap; }
        chords.forEach((c, k) => chordText(c, xs[k], base, size, widths[k] + 1));
      }

      // 多小節：只在格子上方寫 ×n（有房子括號時再往上移）
      if (isMulti) {
        const label = `×${bar.count}`;
        const half = measure(label, T.title, 17) / 2;
        const labelEnd = bar.section ? x + Math.min(w - 36, measure(bar.section, T.title, 17)) + 18 : x;
        text(label, Math.max(x + w / 2, labelEnd + half), v ? y + 19 : by - 6, 17, { role: T.title, anchor: 'middle' });
      }
      if (bar.note && !(tall && bar.mode !== 'rest')) text(bar.note.replace(/\n/g, ' '), L, base + 26, 13.5, { max: iw });

      if (hasJ) jianpu(bar, x, w, by + BOXH_ + 5);
      if (hasL) text(bar.lyric, x + 8, by + BOXH_ + (hasJ ? JPH : 0) + 15, 14.5, { max: w - 12 });
    });
    y += h;
  }
  const saved = page;
  pages.forEach((p, pi) => { page = p; header(pi); });
  page = saved;
  return { pages, theme: T, rows };
}

export function drawPage(ctx, page, theme, offsetY = 0) {
  ctx.save();
  ctx.translate(0, offsetY);
  ctx.fillStyle = theme.paper;
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);
  ctx.lineCap = 'round';
  for (const o of page.ops) {
    if (o.t === 'path') { ctx.strokeStyle = o.color; ctx.lineWidth = o.width; ctx.stroke(new Path2D(o.d)); }
    else if (o.t === 'dot') { ctx.fillStyle = o.color; ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, 7); ctx.fill(); }
    else if (o.t === 'rect') {
      ctx.beginPath(); ctx.roundRect(o.x, o.y, o.w, o.h, o.r);
      if (o.fill) { ctx.fillStyle = o.fill; ctx.fill(); }
      if (o.stroke) { ctx.strokeStyle = o.stroke; ctx.lineWidth = 1.5; ctx.stroke(); }
    } else {
      ctx.fillStyle = o.color; ctx.font = fontString(o);
      ctx.textAlign = o.anchor === 'middle' ? 'center' : o.anchor === 'end' ? 'right' : 'left';
      ctx.fillText(o.s, o.x, o.y);
    }
  }
  ctx.restore();
}
