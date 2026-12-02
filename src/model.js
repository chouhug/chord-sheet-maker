// 資料模型、和弦解析、移調
let seq = 0;
export const uid = () => `b${Date.now().toString(36)}${(seq++).toString(36)}`;

export function newBar(patch = {}) {
  return {
    id: uid(), chords: ['', '', '', ''], section: '', sectionColor: 'red', note: '',
    count: 1, mode: 'loop', span: 1, newRow: false, blank: false, rowCols: 0, rowSlots: 1,
    repeatStart: false, repeatEnd: false, volta: null, // {label, length(格), closed}
    jianpu: '', lyric: '', ...patch,
  };
}

const SHARP = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const FLAT = ['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
const BASE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const noteName = (i, acc) => (acc === 'flat' ? FLAT : SHARP)[((i % 12) + 12) % 12];
const pitch = (letter, acc) => BASE[letter] + (acc === '#' || acc === '♯' ? 1 : acc === 'b' || acc === '♭' ? -1 : 0);

export function splitChord(str) {
  const m = /^([A-G])([#b♯♭]?)(.*)$/.exec(str.trim());
  if (!m) return null;
  let quality = m[3], bass = '';
  const s = /\/([A-G][#b♯♭]?)$/.exec(quality);
  if (s) { bass = s[1]; quality = quality.slice(0, s.index); }
  return { root: m[1] + m[2], quality, bass };
}

const shift = (name, n, acc) => noteName(pitch(name[0], name[1]) + n, acc);

export function transposeChord(str, n, acc) {
  // 允許 (E7) 這種括號和弦
  const p = /^(\()(.*)(\))$/.exec(str.trim());
  if (p) return `(${transposeChord(p[2], n, acc)})`;
  const c = splitChord(str);
  if (!c) return str; // %、N.C. 等原樣保留
  return shift(c.root, n, acc) + c.quality + (c.bass ? '/' + shift(c.bass, n, acc) : '');
}

export function transposeProject(pr, n, acc = pr.settings.accidental) {
  return {
    ...pr,
    settings: { ...pr.settings, accidental: acc },
    meta: { ...pr.meta, key: transposeChord(pr.meta.key, n, acc) },
    bars: pr.bars.map((b) => ({ ...b, chords: b.chords.map((c) => (c ? transposeChord(c, n, acc) : '')) })),
  };
}

export function diatonic(key, acc, sevenths) {
  const c = splitChord(key) || { root: 'C', quality: '' };
  const root = pitch(c.root[0], c.root[1]);
  const minor = /^m(?!aj)/.test(c.quality);
  const table = minor
    ? [[0,'m','m7','i'],[2,'dim','m7b5','ii°'],[3,'','maj7','III'],[5,'m','m7','iv'],[7,'m','m7','v'],[8,'','maj7','VI'],[10,'','7','VII'],[7,'','7','V']]
    : [[0,'','maj7','I'],[2,'m','m7','ii'],[4,'m','m7','iii'],[5,'','maj7','IV'],[7,'','7','V'],[9,'m','m7','vi'],[11,'dim','m7b5','vii°'],[4,'','7','III']];
  return table.map(([i, tri, sev, deg]) => ({ chord: noteName(root + i, acc) + (sevenths ? sev : tri), deg }));
}

export const totalMeasures = (bars) => bars.reduce((a, b) => a + (b.blank ? 0 : b.count), 0);

// ---- 房子記號在插入/刪除時維持正確範圍 ----
export function insertBar(bars, at, bar) {
  const out = bars.map((b, s) =>
    b.volta && s < at && at < s + b.volta.length ? { ...b, volta: { ...b.volta, length: b.volta.length + 1 } } : b);
  out.splice(at, 0, bar);
  return out;
}
export function removeBar(bars, at) {
  const out = bars.map((b, s) =>
    b.volta && s < at && at < s + b.volta.length ? { ...b, volta: { ...b.volta, length: b.volta.length - 1 } } : b);
  const gone = out[at];
  if (gone.volta && gone.volta.length > 1 && out[at + 1] && !out[at + 1].volta)
    out[at + 1] = { ...out[at + 1], volta: { ...gone.volta, length: gone.volta.length - 1 } };
  out.splice(at, 1);
  return out;
}
export function voltaOwner(bars, i) {
  for (let s = i; s >= 0; s--) {
    const v = bars[s].volta;
    if (v) return i < s + v.length ? s : -1;
  }
  return -1;
}

// ---- 匯入檢查 ----
const str = (v, d = '') => (typeof v === 'string' ? v.slice(0, 300) : d);
const int = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, Math.round(+v))) : d);
const one = (v, list) => (list.includes(v) ? v : list[0]);
export function sanitize(raw) {
  if (!raw || !Array.isArray(raw.bars) || !raw.bars.length) throw new Error('檔案中沒有小節資料');
  const m = raw.meta || {}, s = raw.settings || {};
  return {
    version: 2,
    meta: { title: str(m.title), key: str(m.key, 'C'), timeSig: str(m.timeSig, '4/4'), bpm: int(m.bpm, 1, 400, 90), firstPage: int(m.firstPage, 1, 999, 1) },
    settings: {
      perRow: one(+s.perRow, [4, 6, 8]), // 舊版 (v1) 預設的三邊框改為手稿式
      boxStyle: raw.version !== 2 && s.boxStyle !== 'four' ? 'lines' : one(s.boxStyle, ['lines', 'three', 'four']),
      rowsPerPage: one(+s.rowsPerPage || 0, [0, 2, 3, 4]),
      accidental: one(s.accidental, ['sharp', 'flat']), showNumbers: s.showNumbers !== false, showJianpu: s.showJianpu !== false,
    },
    bars: raw.bars.slice(0, 1000).map((b = {}) => newBar({
      chords: [0,1,2,3].map((i) => str(b.chords?.[i])), section: str(b.section), sectionColor: one(b.sectionColor, ['red', 'ink', 'plain']),
      note: str(b.note), count: int(b.count, 1, 999, 1), mode: one(b.mode, ['loop', 'rest']), span: int(b.span, 1, 6, 1),
      newRow: !!b.newRow, blank: !!b.blank, rowCols: one(+b.rowCols || 0, [0, 2, 3, 4, 5, 6, 8]), rowSlots: one(+b.rowSlots || 1, [1, 2, 3, 4]), repeatStart: !!b.repeatStart, repeatEnd: !!b.repeatEnd,
      volta: b.volta ? { label: str(b.volta.label, '1.'), length: int(b.volta.length, 1, 64, 1), closed: !!b.volta.closed } : null,
      jianpu: str(b.jianpu), lyric: str(b.lyric),
    })),
  };
}

export const defaultSettings = { perRow: 4, boxStyle: 'lines', rowsPerPage: 0, accidental: 'sharp', showNumbers: true, showJianpu: true };

export function blankProject() {
  return { version: 2, meta: { title: '未命名歌曲', key: 'C', timeSig: '4/4', bpm: 90, firstPage: 1 }, settings: { ...defaultSettings },
    bars: Array.from({ length: 8 }, (_, i) => newBar(i === 0 ? { section: 'Intro' } : {})) };
}
