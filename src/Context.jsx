// 格子的右鍵／長按選單
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { voltaOwner } from './model.js';
import { cx } from './Panels.jsx';

const Chip = ({ on, className, ...p }) => (
  <button type="button" aria-pressed={on} {...p}
    className={cx('min-h-8 touch-manipulation rounded-md px-2 text-sm font-bold disabled:opacity-30', on ? 'bg-blue-600 text-white' : 'bg-stone-100 text-stone-800 hover:bg-stone-200', className)} />
);
const Row = ({ title, children }) => (
  <div className="flex items-center gap-1.5 py-1">
    <span className="w-11 shrink-0 text-xs font-bold text-stone-500">{title}</span>
    <div className="flex min-w-0 flex-1 flex-wrap gap-1">{children}</div>
  </div>
);

export default function CellMenu({ at, project, bar, index, patch, actions, onClose }) {
  const ref = useRef(null);
  const [pos, setPos] = useState({ left: at.x, top: at.y });
  const [custom, setCustom] = useState(String(bar.count));
  useLayoutEffect(() => {
    // 不超出畫面
    const r = ref.current.getBoundingClientRect();
    setPos({ left: Math.max(6, Math.min(at.x, innerWidth - r.width - 6)), top: Math.max(6, Math.min(at.y, innerHeight - r.height - 6)) });
  }, [at.x, at.y]);
  useEffect(() => {
    const down = (e) => { if (!ref.current?.contains(e.target)) onClose(); };
    const key = (e) => { if (e.key === 'Escape') onClose(); };
    addEventListener('pointerdown', down, true); addEventListener('keydown', key); addEventListener('resize', onClose);
    return () => { removeEventListener('pointerdown', down, true); removeEventListener('keydown', key); removeEventListener('resize', onClose); };
  }, [onClose]);
  useEffect(() => setCustom(String(bar.count)), [bar.count]);

  const owner = voltaOwner(project.bars, index);
  const inOther = owner >= 0 && owner !== index;
  const setVolta = (label) => patch({ volta: label ? { label, length: bar.volta?.length || 1, closed: bar.volta ? bar.volta.closed : label === '1.' } : null });
  const maxSpan = Math.min(6, project.settings.perRow);
  const act = (fn) => () => { fn(); onClose(); };

  return (
    <div ref={ref} role="menu" aria-label={`第 ${index + 1} 格設定`} onContextMenu={(e) => e.preventDefault()}
      className="no-print fixed z-50 w-[300px] max-w-[calc(100vw-12px)] rounded-xl border border-stone-300 bg-white p-2 shadow-2xl" style={pos}>
      <div className="flex items-center justify-between pb-1">
        <b className="text-sm">第 {index + 1} 格</b>
        <button type="button" aria-label="關閉選單" onClick={onClose} className="size-8 rounded-md text-stone-500 hover:bg-stone-100">✕</button>
      </div>
      <Row title="重複">
        {[1, 2, 4, 8, 12, 16].map((n) => (
          <Chip key={n} data-menu-count={n} on={bar.count === n} onClick={() => patch(n === 1 ? { count: 1, mode: 'loop' } : { count: n })}>{n === 1 ? '1' : `×${n}`}</Chip>
        ))}
        <input aria-label="自訂重複次數" type="number" min="1" max="999" inputMode="numeric" value={custom}
          className="h-8 w-16 rounded-md border border-stone-300 px-1.5 text-base"
          onChange={(e) => { setCustom(e.target.value); const n = Math.round(+e.target.value); if (n >= 1 && n <= 999) patch({ count: n }, 'count'); }} />
      </Row>
      <Row title="顯示">
        <Chip on={bar.mode === 'loop'} onClick={() => patch({ mode: 'loop' })}>和弦／%</Chip>
        <Chip on={bar.mode === 'rest'} onClick={() => patch({ mode: 'rest' })}>休止 ┣━┫</Chip>
        <Chip on={!!bar.blank} onClick={() => patch({ blank: !bar.blank })}>空白格</Chip>
      </Row>
      <Row title="反覆">
        <Chip className="font-mono" on={bar.repeatStart} onClick={() => patch({ repeatStart: !bar.repeatStart })}>|:</Chip>
        <Chip className="font-mono" on={bar.repeatEnd} onClick={() => patch({ repeatEnd: !bar.repeatEnd })}>:|</Chip>
        <span className="mx-1 w-px self-stretch bg-stone-200" />
        <Chip disabled={inOther} on={!bar.volta && !inOther} onClick={() => setVolta(null)}>無房</Chip>
        {['1.', '2.'].map((l) => <Chip key={l} disabled={inOther} on={bar.volta?.label === l} onClick={() => setVolta(l)}>{l}房</Chip>)}
      </Row>
      <Row title="段落">
        <input aria-label="段落標記" value={bar.section} placeholder="例如 V1" className="h-8 min-w-0 flex-1 rounded-md border border-stone-300 px-1.5 text-base"
          onChange={(e) => patch({ section: e.target.value }, 'section')} />
        {['Intro', 'V1', 'C1', 'Solo'].map((s) => <Chip key={s} className="!px-1.5 !text-xs" on={bar.section === s} onClick={() => patch({ section: bar.section === s ? '' : s })}>{s}</Chip>)}
      </Row>
      <Row title="欄寬">
        {[1, 2, 3, 4].map((n) => <Chip key={n} disabled={n > maxSpan} on={Math.min(bar.span, maxSpan) === n} onClick={() => patch({ span: n })}>{n}</Chip>)}
        <Chip on={bar.newRow} onClick={() => patch({ newRow: !bar.newRow })}>換行起點</Chip>
      </Row>
      <div className="mt-1 grid grid-cols-4 gap-1 border-t border-stone-200 pt-2">
        <Chip onClick={act(actions.before)}>＋前插</Chip>
        <Chip onClick={act(actions.after)}>＋新增</Chip>
        <Chip onClick={act(actions.duplicate)}>複製</Chip>
        <Chip className="!text-red-700" onClick={act(actions.remove)}>刪除</Chip>
      </div>
    </div>
  );
}
