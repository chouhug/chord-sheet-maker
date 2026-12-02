import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { blankProject, sanitize, newBar, insertBar, removeBar, transposeProject, totalMeasures, voltaOwner } from './model.js';
import { layoutSheet, drawPage, fontString, PAGE_W, PAGE_H } from './layout.js';
import SheetPage from './Sheet.jsx';
import InlineEditor from './Inline.jsx';
import CellMenu from './Context.jsx';
import { buildPdf } from './pdf.js';
import { QuickChord, Key } from './Mobile.jsx';
import { Btn, cx, SectionFields, ChordPanel, MultiPanel, JianpuPanel, RepeatPanel } from './Panels.jsx';

const STORE = 'chord-sheet-maker:v1';
const inArtifact = typeof window.claude?.use === 'function';
const downloadsReady = inArtifact ? window.claude.use('downloads').catch(() => null) : null;

function load() {
  try {
    const s = localStorage.getItem(STORE);
    if (s) {
      const saved = sanitize(JSON.parse(s));
      if (saved.meta.title !== '鹿港小鎮風・示範譜') return saved; // 舊版自動暫存的示範譜不再載入
    }
  } catch { /* 無法讀取時開空白譜 */ }
  return blankProject();
}

// 復原/重做；相同 key 的連續輸入合併為一步
function history(state, a) {
  if (a.type === 'undo') return state.past.length ? { past: state.past.slice(0, -1), now: state.past.at(-1), next: [state.now, ...state.next], key: null } : state;
  if (a.type === 'redo') return state.next.length ? { past: [...state.past, state.now], now: state.next[0], next: state.next.slice(1), key: null } : state;
  const now = a.fn(state.now);
  if (now === state.now) return state;
  const merge = a.key && a.key === state.key && a.at - state.at < 1200;
  return { past: merge ? state.past : [...state.past.slice(-99), state.now], now, next: [], key: a.key, at: a.at };
}

const TABS = ['和弦與段落', '多小節格', '簡譜與歌詞', '反覆與房子'];
const MTABS = ['和弦鍵盤', '段落', '多小節', '簡譜', '反覆', '操作'];

const MOBILE = '(max-width: 1023px)';
function useMobile() {
  const [m, set] = useState(() => window.matchMedia(MOBILE).matches);
  useEffect(() => {
    const q = window.matchMedia(MOBILE);
    const on = () => set(q.matches);
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);
  return m;
}

function App() {
  const [h, dispatch] = useReducer(history, null, () => ({ past: [], now: load(), next: [], key: null, at: 0 }));
  const project = h.now;
  const [sel, setSel] = useState(0);
  const [tab, setTab] = useState(0);
  const [slot, setSlot] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [toast, setToast] = useState('');
  const [menu, setMenu] = useState(false);
  const mobile = useMobile();
  const [sheet, setSheet] = useState(null); // 手機底部面板：null 為收合
  const [menuAt, setMenuAt] = useState(null); // 右鍵選單位置
  const closeMenu = useCallback(() => setMenuAt(null), []);
  const wantFocus = useRef(false); // 譜面上按 Enter 後讓下一格的輸入框取得焦點
  const [actions, setActions] = useState(false); // 手機：格子操作列
  const [fontTick, setFontTick] = useState(0);
  const canvasRef = useRef(null);
  const fileRef = useRef(null);

  const index = Math.min(sel, project.bars.length - 1);
  const bar = project.bars[index];
  const layout = useMemo(() => layoutSheet(project), [project, fontTick]);

  const update = useCallback((fn, key) => dispatch({ fn, key, at: Date.now() }), []);
  const patch = (p, key) => update((pr) => ({ ...pr, bars: pr.bars.map((b, i) => (i === index ? { ...b, ...p } : b)) }), key && `${bar.id}:${key}`);
  const patchAll = (p) => update((pr) => ({ ...pr, bars: pr.bars.map((b) => ({ ...b, ...p })) }));
  const setMeta = (p, key) => update((pr) => ({ ...pr, meta: { ...pr.meta, ...p } }), key);
  const setSetting = (p) => update((pr) => ({ ...pr, settings: { ...pr.settings, ...p } }));
  const select = (i) => { setSel(i); setSlot(0); };
  const say = (m) => setToast(m);

  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 5000); return () => clearTimeout(t); }, [toast]);
  useEffect(() => {
    const t = setTimeout(() => { try { localStorage.setItem(STORE, JSON.stringify(project)); } catch { /* 忽略 */ } }, 300);
    return () => clearTimeout(t);
  }, [project]);

  // 字型就緒後重新量測排版
  const loadFonts = useCallback(async (pages) => {
    if (!document.fonts) return;
    const need = new Map();
    for (const p of pages) for (const o of p.ops) if (o.t === 'text') {
      const f = fontString({ ...o, size: 20 });
      need.set(f, (need.get(f) || '') + o.s);
    }
    await Promise.all([...need].map(([f, s]) => document.fonts.load(f, s).catch(() => {})));
  }, []);
  useEffect(() => { loadFonts(layout.pages); }, [project]);
  useEffect(() => {
    const bump = () => setFontTick((n) => n + 1);
    document.fonts?.addEventListener('loadingdone', bump);
    document.fonts?.ready.then(bump);
    return () => document.fonts?.removeEventListener('loadingdone', bump);
  }, []);

  const addBar = (at) => { update((pr) => ({ ...pr, bars: insertBar(pr.bars, at, newBar()) })); select(at); };
  const duplicate = () => {
    update((pr) => ({ ...pr, bars: insertBar(pr.bars, index + 1, { ...pr.bars[index], id: newBar().id, section: '', newRow: false, volta: null }) }));
    select(index + 1);
  };
  const remove = () => {
    if (project.bars.length === 1) return say('至少要保留一格');
    update((pr) => ({ ...pr, bars: removeBar(pr.bars, index) }));
    select(Math.max(0, Math.min(index, project.bars.length - 2)));
  };
  const move = (d) => {
    const j = index + d;
    if (j < 0 || j >= project.bars.length) return;
    if (voltaOwner(project.bars, index) >= 0 || voltaOwner(project.bars, j) >= 0) return say('房子範圍內的小節請先移除房子再搬動');
    update((pr) => { const bars = [...pr.bars]; [bars[index], bars[j]] = [bars[j], bars[index]]; return { ...pr, bars }; });
    select(j);
  };
  const vertical = (d) => {
    const rows = layout.rows;
    const r = rows.findIndex((row) => row.some((c) => c.i === index));
    const target = rows[r + d];
    if (!target) return;
    const mid = (c) => c.col + c.units / 2;
    const me = mid(rows[r].find((c) => c.i === index));
    select(target.reduce((a, c) => (Math.abs(mid(c) - me) < Math.abs(mid(a) - me) ? c : a)).i);
  };

  useEffect(() => {
    const onKey = (e) => {
      const el = e.target;
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && el.type !== 'checkbox';
      if (menu) { if (e.key === 'Escape') setMenu(false); return; }
      if (menuAt) return; // 右鍵選單自行處理按鍵
      if (e.key === 'Escape') { el.blur?.(); canvasRef.current?.focus({ preventScroll: true }); return; }
      if (typing) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); dispatch({ type: e.shiftKey ? 'redo' : 'undo' }); return; }
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      // 只在畫布（或沒有任何焦點）時接管按鍵，保留側欄按鈕的鍵盤操作
      if (!(el === document.body || canvasRef.current?.contains(el))) return;
      const n = project.bars.length;
      const k = e.key;
      if (k === 'ArrowRight') select(Math.min(n - 1, index + 1));
      else if (k === 'ArrowLeft') select(Math.max(0, index - 1));
      else if (k === 'ArrowDown') vertical(1);
      else if (k === 'ArrowUp') vertical(-1);
      else if (k === 'Tab') {
        const j = index + (e.shiftKey ? -1 : 1);
        if (j < 0 || j >= n) return;
        select(j);
      } else if (k === 'Enter') addBar(index + 1);
      else if (k === 'Delete' || k === 'Backspace') remove();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // 讓選取中的格子保持在可見範圍（含手機面板開合後）
  useEffect(() => {
    canvasRef.current?.querySelector(`[data-cell="${index}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [index, sheet, actions, zoom, mobile, project.bars.length]);

  const nextBar = () => (index + 1 < project.bars.length ? select(index + 1) : addBar(index + 1));
  const copyPrev = () => patch({ chords: [...project.bars[index - 1].chords] });

  // ---- 匯出 / 匯入 ----
  const fileName = (ext) => `${(project.meta.title || 'lead-sheet').replace(/[\\/:*?"<>|]/g, '_')}.${ext}`;
  const save = async (filename, blob) => {
    if (inArtifact) {
      const d = await downloadsReady;
      if (!d) return say('此檢視畫面無法下載檔案，請改用單檔 HTML 版');
      try { await d.save({ filename, data: blob }); } catch { say('下載已取消或未成功'); }
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const exportJSON = () => save(fileName('json'), new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' }));
  const importJSON = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const next = sanitize(JSON.parse(await file.text()));
      update(() => next); select(0); say('已匯入專案（可按復原回到原譜）');
    } catch (err) { say(`匯入失敗：${err.message}`); }
  };
  const exportPNG = async () => {
    say('正在產生高清 PNG…');
    await loadFonts(layout.pages);
    const { pages, theme } = layoutSheet(project);
    const gap = 16, H = pages.length * PAGE_H + (pages.length - 1) * gap;
    const scale = Math.min(3, 15000 / H); // 避免超過瀏覽器畫布上限
    const c = document.createElement('canvas');
    c.width = Math.round(PAGE_W * scale); c.height = Math.round(H * scale);
    const ctx = c.getContext('2d');
    ctx.scale(scale, scale); ctx.fillStyle = '#a8a29e'; ctx.fillRect(0, 0, PAGE_W, H);
    pages.forEach((p, i) => drawPage(ctx, p, theme, i * (PAGE_H + gap)));
    c.toBlob((b) => (b ? (setToast(''), save(fileName('png'), b)) : say('PNG 產生失敗')), 'image/png');
  };
  // PDF：每頁樂譜一頁 A4，約 240dpi
  const exportPDF = async () => {
    say('正在產生 PDF…');
    await loadFonts(layout.pages);
    const { pages, theme } = layoutSheet(project);
    const scale = 2.5, c = document.createElement('canvas');
    c.width = Math.round(PAGE_W * scale); c.height = Math.round(PAGE_H * scale);
    const ctx = c.getContext('2d');
    const jpegs = [];
    for (const pg of pages) {
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      drawPage(ctx, pg, theme, 0);
      const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92));
      if (!blob) return say('PDF 產生失敗');
      jpegs.push({ data: new Uint8Array(await blob.arrayBuffer()), w: c.width, h: c.height });
    }
    setToast('');
    save(fileName('pdf'), await buildPdf(jpegs, project.meta.title));
  };
  const print = async () => {
    if (inArtifact) return say('線上預覽頁無法直接列印：請改按「下載 PDF」再列印。');
    await loadFonts(layout.pages);
    window.print();
  };

  const S = project.settings, M = project.meta;
  const seg = (label, value, options, onChange) => (
    <div role="group" aria-label={label} className="flex gap-1 rounded-xl bg-stone-200 p-1">
      {options.map(([v, t]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}
          className={cx('min-h-9 flex-1 touch-manipulation rounded-lg px-3 text-sm font-bold whitespace-nowrap max-lg:min-h-11', value === v ? 'bg-white text-stone-900 shadow' : 'text-stone-500')}>{t}</button>
      ))}
    </div>
  );
  const meta = (k, label, type = 'text', wide) => (
    <label className={cx('block text-xs font-bold text-stone-500', wide && 'col-span-2')}>{label}
      <input aria-label={label} type={type} inputMode={type === 'number' ? 'numeric' : undefined} value={M[k]}
        className="mt-1 block min-h-11 w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 text-base font-normal text-stone-900"
        onChange={(e) => setMeta({ [k]: type === 'number' ? Math.max(1, +e.target.value || 1) : e.target.value }, `meta:${k}`)} />
    </label>
  );
  const transposeBtns = (
    <div className="grid grid-cols-3 gap-1.5">
      <Btn onClick={() => update((p) => transposeProject(p, -1))}>移調 −1</Btn>
      <Btn onClick={() => update((p) => transposeProject(p, 1))}>移調 +1</Btn>
      <Btn aria-label="切換升降記號" onClick={() => update((p) => transposeProject(p, 0, p.settings.accidental === 'sharp' ? 'flat' : 'sharp'))}>{S.accidental === 'sharp' ? '♯ 記法' : '♭ 記法'}</Btn>
    </div>
  );
  const group = (title, children) => <section className="space-y-2"><h3 className="text-xs font-bold text-stone-500">{title}</h3>{children}</section>;
  const closeThen = (fn) => () => { setMenu(false); fn(); };

  const menuDrawer = menu && (
    <div className="no-print fixed inset-0 z-40 flex items-end bg-black/40 lg:items-stretch lg:justify-end" onClick={() => setMenu(false)}>
      <div role="dialog" aria-modal="true" aria-label="歌曲設定與檔案" onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full flex-col rounded-t-3xl bg-white lg:max-h-none lg:w-96 lg:rounded-none">
        <div className="flex items-center justify-between border-b border-stone-200 px-4 py-2">
          <h2 className="font-bold">歌曲設定與檔案</h2>
          <Key className="w-20 !text-sm" onClick={() => setMenu(false)}>完成</Key>
        </div>
        <div className="space-y-5 overflow-y-auto p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <div className="grid grid-cols-2 gap-2">
            {meta('title', '曲名', 'text', true)}{meta('key', '調性')}{meta('timeSig', '拍號')}{meta('bpm', 'BPM', 'number')}{meta('firstPage', '起始頁', 'number')}
          </div>
          {group('全譜移調', transposeBtns)}
          {group('譜面每行小節數', seg('每行小節數', S.perRow, [[4, '4/行'], [6, '6/行'], [8, '8/行']], (v) => setSetting({ perRow: v })))}
          {group('每頁行數（行高）', seg('每頁行數', S.rowsPerPage, [[0, '自動'], [2, '2 行'], [3, '3 行'], [4, '4 行']], (v) => setSetting({ rowsPerPage: v })))}
          {group('格線樣式', seg('格線樣式', S.boxStyle, [['lines', '手稿式'], ['three', '三邊框'], ['four', '四邊格']], (v) => setSetting({ boxStyle: v })))}
          <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" className="size-5" checked={S.showNumbers} onChange={(e) => setSetting({ showNumbers: e.target.checked })} />顯示小節編號</label>
          {group('匯出與儲存', (
            <div className="grid grid-cols-2 gap-1.5">
              <Btn onClick={closeThen(exportPDF)}>下載 PDF（分頁）</Btn>
              <Btn onClick={closeThen(exportPNG)}>下載 PNG 圖片</Btn>
              <Btn onClick={closeThen(print)}>列印 A4</Btn>
              <Btn onClick={closeThen(exportJSON)}>匯出 JSON</Btn>
              <Btn onClick={() => fileRef.current.click()}>匯入 JSON</Btn>
              <Btn className="col-span-2" onClick={closeThen(() => { update(blankProject); select(0); say('已開新譜（可按復原）'); })}>開新空白譜</Btn>
            </div>
          ))}
          <p className="text-sm text-stone-600" data-total>共 <b>{totalMeasures(project.bars)}</b> 小節／{project.bars.length} 格／{layout.pages.length} 頁</p>
        </div>
      </div>
    </div>
  );

  const iconBtn = 'flex size-11 shrink-0 touch-manipulation items-center justify-center rounded-xl text-lg text-white active:bg-stone-600 disabled:opacity-30';
  const history_ = (
    <>
      <button type="button" className={iconBtn} aria-label="復原" title="復原" disabled={!h.past.length} onClick={() => dispatch({ type: 'undo' })}>↶</button>
      <button type="button" className={iconBtn} aria-label="重做" title="重做" disabled={!h.next.length} onClick={() => dispatch({ type: 'redo' })}>↷</button>
    </>
  );

  const cellActions = [
    ['＋前插', () => addBar(index)], ['＋新增', () => addBar(index + 1)], ['複製', duplicate],
    ['左移', () => move(-1)], ['右移', () => move(1)], ['刪除', remove],
  ].map(([t, fn]) => <Btn key={t} className={cx('shrink-0 whitespace-nowrap max-lg:px-3.5', t === '刪除' && '!text-red-700')} onClick={fn}>{t}</Btn>);

  const sections = <SectionFields {...{ bar, patch, patchAll }} />;

  return (
    <div className="app-root flex h-dvh flex-col bg-stone-200 font-sans text-stone-900">
      <header className="no-print flex shrink-0 items-center gap-1 bg-stone-800 px-2 py-1.5 pt-[calc(0.375rem+env(safe-area-inset-top))] lg:gap-3 lg:px-4">
        <button type="button" aria-label="歌曲設定" onClick={() => setMenu(true)} className="min-w-0 flex-1 rounded-lg px-1 text-left lg:max-w-80">
          <span className="block truncate text-base font-bold text-white">{M.title || '未命名歌曲'} <span className="text-xs text-stone-400">✎</span></span>
          <span className="block truncate text-xs text-amber-200">Key {M.key}・{M.timeSig}・♩={M.bpm}・{totalMeasures(project.bars)} 小節</span>
        </button>
        {!mobile && (
          <div className="flex flex-1 flex-wrap items-center justify-center gap-2">
            {seg('每行小節數', S.perRow, [[4, '4/行'], [6, '6/行'], [8, '8/行']], (v) => setSetting({ perRow: v }))}
            {seg('格線樣式', S.boxStyle, [['lines', '手稿式'], ['three', '三邊框'], ['four', '四邊格']], (v) => setSetting({ boxStyle: v }))}
            <div className="w-64">{transposeBtns}</div>
          </div>
        )}
        {history_}
        {!mobile && <><Btn onClick={exportPDF}>下載 PDF</Btn><Btn onClick={exportPNG}>下載 PNG</Btn><Btn onClick={print}>列印 A4</Btn></>}
        <button type="button" onClick={() => setMenu(true)} className="min-h-11 shrink-0 rounded-xl bg-amber-300 px-3 text-sm font-bold text-stone-900 lg:min-h-9">選單</button>
        <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={(e) => { setMenu(false); importJSON(e); }} />
      </header>

      <main className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div ref={canvasRef} tabIndex={0} aria-label="樂譜畫布"
          className="canvas-area min-h-0 min-w-0 flex-1 overflow-auto p-1 outline-none lg:p-6">
          <div className="pages mx-auto space-y-4 lg:space-y-6" style={{ width: `${zoom * 100}%`, maxWidth: PAGE_W * zoom }}>
            {layout.pages.map((p, i) => (
              <SheetPage key={i} index={i} page={p} theme={layout.theme} selected={index}
                editor={<InlineEditor key={bar.id} bar={bar} patch={patch} wantFocus={wantFocus} onEnter={() => { wantFocus.current = true; nextBar(); }} />}
                onMenu={(j, x, y) => { select(j); setMenuAt({ x, y }); }}
                onSelect={(j) => { select(j); canvasRef.current.focus({ preventScroll: true }); }} />
            ))}
          </div>
          <div className="no-print sticky bottom-0 left-0 ml-auto flex w-max gap-1">
            <Key aria-label="縮小" className="w-11 !bg-white shadow-lg" onClick={() => setZoom((z) => Math.max(mobile ? 1 : 0.6, z - 0.2))}>−</Key>
            <Key aria-label="放大" className="w-11 !bg-white shadow-lg" onClick={() => setZoom((z) => Math.min(2.6, z + (mobile ? 0.4 : 0.2)))}>＋</Key>
          </div>
        </div>

        {mobile ? (
          <div className="no-print shrink-0 border-t border-stone-300 bg-white pb-[env(safe-area-inset-bottom)]">
            <div className="flex items-center gap-1 px-1.5 py-1">
              <Key aria-label="上一格" className="!min-h-10 w-9 shrink-0" disabled={index === 0} onClick={() => select(index - 1)}>◀</Key>
              <span className="w-12 shrink-0 text-center text-xs leading-tight font-bold" data-selected>第 {index + 1} 格</span>
              <Key aria-label="下一格" className="!min-h-10 w-9 shrink-0" disabled={index === project.bars.length - 1} onClick={() => select(index + 1)}>▶</Key>
              <div role="tablist" className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
                {MTABS.map((t, i) => (
                  <button key={t} type="button" role="tab" aria-selected={sheet === i} onClick={() => setSheet(sheet === i ? null : i)}
                    className={cx('h-10 shrink-0 touch-manipulation rounded-lg px-2.5 text-xs font-bold whitespace-nowrap', sheet === i ? 'bg-blue-600 text-white' : 'bg-stone-100 text-stone-700')}>{t}</button>
                ))}
              </div>
              {sheet !== null && <Key aria-label="收合面板" className="!min-h-10 w-9 shrink-0" onClick={() => setSheet(null)}>▼</Key>}
            </div>
            {sheet !== null && (
              <div className="max-h-[min(32dvh,270px)] overflow-y-auto overscroll-contain border-t border-stone-200 p-2.5" key={bar.id + sheet}>
                {sheet === 0 && <QuickChord {...{ project, bar, patch, slot, setSlot }} onPrevCopy={copyPrev} canCopy={index > 0} />}
                {sheet === 1 && sections}
                {sheet === 2 && <MultiPanel {...{ project, bar, patch }} />}
                {sheet === 3 && <JianpuPanel {...{ project, bar, patch, setSetting }} />}
                {sheet === 4 && <RepeatPanel {...{ project, bar, index, patch, select }} />}
                {sheet === 5 && <div className="grid grid-cols-3 gap-1.5">{cellActions}</div>}
              </div>
            )}
          </div>
        ) : (
          <aside className="no-print flex w-[368px] shrink-0 flex-col border-l border-stone-300 bg-stone-50">
            <div className="flex items-center gap-1 border-b border-stone-200 px-2 py-1.5">
              <Btn aria-label="上一格" onClick={() => select(Math.max(0, index - 1))}>◀</Btn>
              <span className="flex-1 text-center text-sm font-bold" data-selected>第 {index + 1} 格</span>
              <Btn aria-label="下一格" onClick={() => select(Math.min(project.bars.length - 1, index + 1))}>▶</Btn>
            </div>
            <div className="flex flex-wrap gap-1 border-b border-stone-200 px-2 py-1.5">{cellActions}</div>
            <div role="tablist" className="grid grid-cols-4 border-b border-stone-300">
              {TABS.map((t, i) => (
                <button key={t} role="tab" aria-selected={tab === i} onClick={() => setTab(i)}
                  className={cx('border-b-2 px-1 py-2 text-xs font-bold', tab === i ? 'border-blue-600 text-blue-700' : 'border-transparent text-stone-500 hover:text-stone-800')}>{t}</button>
              ))}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-3" key={bar.id + tab}>
              {tab === 0 && <ChordPanel {...{ project, bar, patch, patchAll, slot, setSlot }} />}
              {tab === 1 && <MultiPanel {...{ project, bar, patch }} />}
              {tab === 2 && <JianpuPanel {...{ project, bar, patch, setSetting }} />}
              {tab === 3 && <RepeatPanel {...{ project, bar, index, patch, select }} />}
              <p className="mt-5 border-t border-stone-200 pt-2 text-xs text-stone-500">
                在格子上按右鍵可直接改重複次數、反覆、房子、段落等。鍵盤：方向鍵移動、Tab／Shift+Tab 前後格、Enter 新增、Delete 刪除、Ctrl/⌘+Z 復原。輸入框中按 Esc 回到畫布。
              </p>
            </div>
          </aside>
        )}
      </main>
      {menuDrawer}
      {menuAt && <CellMenu key={bar.id} at={menuAt} project={project} bar={bar} index={index} patch={patch} onClose={closeMenu}
        actions={{ before: () => addBar(index), after: () => addBar(index + 1), duplicate, remove }} />}
      {toast && <div role="status" className="no-print fixed top-20 left-1/2 z-50 w-max max-w-[92vw] -translate-x-1/2 rounded-lg bg-stone-900 px-4 py-2 text-sm text-white shadow-2xl">{toast}</div>}
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
