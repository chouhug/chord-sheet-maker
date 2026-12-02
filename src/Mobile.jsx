// 手機版專用元件：精簡和弦按鍵盤
import { useState } from 'react';
import { diatonic, splitChord, noteName } from './model.js';
import { cx } from './Panels.jsx';

export function Key({ on, className, ...p }) {
  return <button type="button" aria-pressed={on} {...p}
    className={cx('flex min-h-[42px] touch-manipulation items-center justify-center rounded-xl text-base font-bold select-none active:scale-95 disabled:opacity-30',
      on ? 'bg-blue-600 text-white' : 'bg-stone-100 text-stone-900 active:bg-stone-300', className)} />;
}

const QUALITY = [['', '大三'], ['m', 'm'], ['7', '7'], ['m7', 'm7'], ['maj7', 'maj7'], ['sus4', 'sus4'], ['add9', 'add9'], ['dim', 'dim']];
const MORE = [['sus2', 'sus2'], ['6', '6'], ['aug', 'aug'], ['m7b5', 'm7b5']];

export function QuickChord({ project, bar, patch, slot, setSlot, onPrevCopy, canCopy }) {
  const [mode, setMode] = useState('key'); // key: 調內和弦, all: 全部根音, bass: 低音
  const acc = project.settings.accidental;
  const cur = bar.chords[slot] || '';
  const parsed = splitChord(cur);
  const set = (v) => patch({ chords: bar.chords.map((c, i) => (i === slot ? v : c)) });
  const build = (root, quality, bass) => root + quality + (bass ? '/' + bass : '');
  const notes = Array.from({ length: 12 }, (_, i) => noteName(i, acc));
  const k = '!min-h-9 !text-sm';
  return (
    <div className="space-y-1.5">
      <div className="flex gap-1">
        {bar.chords.map((c, i) => (
          <button key={i} type="button" data-slot={i} aria-label={`和弦位置 ${i + 1}`} onClick={() => setSlot(i)}
            className={cx('h-9 min-w-0 flex-1 truncate rounded-lg border-2 text-sm font-bold', slot === i ? 'border-blue-600 bg-blue-50 text-blue-900' : 'border-stone-300 bg-white text-stone-900')}>
            {c || <span className="text-stone-300">{i + 1}</span>}
          </button>
        ))}
        <Key aria-label="清除這個和弦" className={cx(k, 'w-10 shrink-0')} disabled={!cur} onClick={() => set('')}>⌫</Key>
        <Key className={cx(k, 'shrink-0 px-2 !text-xs')} disabled={!canCopy} onClick={onPrevCopy}>同上格</Key>
      </div>
      <div className="flex gap-1 rounded-lg bg-stone-200 p-0.5">
        {[['key', '調內'], ['all', '全部'], ['bass', '轉位']].map(([v, t]) => (
          <button key={v} type="button" onClick={() => setMode(v)} className={cx('h-8 flex-1 rounded-md text-xs font-bold', mode === v ? 'bg-white shadow' : 'text-stone-500')}>{t}</button>
        ))}
      </div>
      {mode === 'key' && (
        <div className="grid grid-cols-4 gap-1">
          {diatonic(project.meta.key, acc, false).map((d) => <Key key={d.deg} className={k} on={cur === d.chord} onClick={() => set(d.chord)}>{d.chord}</Key>)}
        </div>
      )}
      {mode === 'all' && (
        <div className="grid grid-cols-6 gap-1">
          {notes.map((n) => <Key key={n} className={k} on={parsed?.root === n} onClick={() => set(build(n, parsed?.quality || '', ''))}>{n}</Key>)}
        </div>
      )}
      {mode === 'bass' ? (
        <div className="grid grid-cols-7 gap-1">
          <Key className={k} disabled={!parsed} onClick={() => set(build(parsed.root, parsed.quality, ''))}>無</Key>
          {notes.map((n) => <Key key={n} className={cx(k, '!px-0')} disabled={!parsed} on={parsed?.bass === n} onClick={() => set(build(parsed.root, parsed.quality, n))}>/{n}</Key>)}
        </div>
      ) : (
        <div className="grid grid-cols-6 gap-1">
          {[...QUALITY, ...MORE].slice(0, mode === 'all' ? 12 : 6).map(([q, label]) => (
            <Key key={label} className={cx(k, '!bg-amber-50 aria-pressed:!bg-blue-600 aria-pressed:!text-white')} disabled={!parsed} on={!!parsed && parsed.quality === q}
              onClick={() => set(build(parsed.root, q, parsed.bass))}>{label}</Key>
          ))}
        </div>
      )}
    </div>
  );
}
