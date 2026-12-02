import { PAGE_W, PAGE_H } from './layout.js';

// 長按（觸控）也能打開選單
let pressTimer = 0;
const longPress = (fn) => ({
  onPointerDown: (e) => { if (e.pointerType !== 'mouse') { const { clientX: x, clientY: y } = e; clearTimeout(pressTimer); pressTimer = setTimeout(() => fn(x, y), 500); } },
  onPointerUp: () => clearTimeout(pressTimer), onPointerCancel: () => clearTimeout(pressTimer), onPointerLeave: () => clearTimeout(pressTimer),
});

export default function SheetPage({ page, theme, index, selected, onSelect, editor, onMenu }) {
  const sel = editor && page.cells.find((c) => c.i === selected);
  const pct = (v, total) => `${(v / total) * 100}%`;
  const right = sel && sel.x / PAGE_W > 0.55; // 靠右的格子往左展開，避免超出紙張
  return (
    <div className="sheet-page relative shadow-xl">
      <svg className="block h-auto w-full" viewBox={`0 0 ${PAGE_W} ${PAGE_H}`} role="img" aria-label={`樂譜第 ${index + 1} 頁`}>
        <rect width={PAGE_W} height={PAGE_H} fill={theme.paper} />
        {page.ops.map((o, k) => {
          if (o.t === 'path') return <path key={k} d={o.d} fill="none" stroke={o.color} strokeWidth={o.width} strokeLinecap="round" />;
          if (o.t === 'dot') return <circle key={k} cx={o.x} cy={o.y} r={o.r} fill={o.color} />;
          if (o.t === 'rect') return <rect key={k} x={o.x} y={o.y} width={o.w} height={o.h} rx={o.r} fill={o.fill || 'none'} stroke={o.stroke || 'none'} strokeWidth="1.5" />;
          return <text key={k} x={o.x} y={o.y} fontSize={o.size} fontFamily={o.font} fontWeight={o.weight} fill={o.color} textAnchor={o.anchor} style={{ whiteSpace: 'pre' }}>{o.s}</text>;
        })}
        <g className="no-print">
          {page.cells.map((c) => (
            <rect key={c.id} data-cell={c.i} x={c.x} y={c.y} width={c.w} height={c.h} rx="5"
              className="cursor-pointer" onClick={() => onSelect(c.i)} style={{ WebkitTouchCallout: 'none' }}
              onContextMenu={(e) => { e.preventDefault(); clearTimeout(pressTimer); onMenu(c.i, e.clientX, e.clientY); }}
              {...longPress((x, y) => onMenu(c.i, x, y))}
              fill={selected === c.i ? 'rgba(37,99,235,.10)' : 'transparent'}
              stroke={selected === c.i ? '#2563eb' : 'none'} strokeWidth="2.5" />
          ))}
        </g>
      </svg>
      {sel && (
        <div className="no-print absolute z-10" onContextMenu={(e) => { e.preventDefault(); onMenu(sel.i, e.clientX, e.clientY); }} style={{
          top: pct(sel.y + 30, PAGE_H), width: pct(sel.w, PAGE_W), minWidth: 110, maxWidth: '100%',
          ...(right ? { right: pct(PAGE_W - sel.x - sel.w, PAGE_W) } : { left: pct(sel.x, PAGE_W) }),
        }}>{editor}</div>
      )}
    </div>
  );
}
