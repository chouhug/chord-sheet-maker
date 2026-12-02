// 直接在譜面上打字的編輯框
import { useEffect, useRef, useState } from 'react';

const split = (s) => {
  const parts = s.trim().split(/\s+/).filter(Boolean);
  if (parts.length > 4) parts.splice(3, parts.length - 3, parts.slice(3).join(' '));
  return [0, 1, 2, 3].map((i) => parts[i] || '');
};
const join = (chords) => chords.filter((c) => c.trim()).join(' ');

export default function InlineEditor({ bar, patch, onEnter, wantFocus }) {
  const [raw, setRaw] = useState(() => join(bar.chords));
  const ref = useRef(null);
  // 外部（按鍵盤、移調、復原）改了和弦時同步；自己打字時保留尾端空格
  useEffect(() => { if (join(split(raw)) !== join(bar.chords)) setRaw(join(bar.chords)); }, [bar.chords]);
  // 按 Enter 跳過來時自動選取，直接打字就會取代原內容
  useEffect(() => { if (wantFocus.current) { ref.current?.focus(); ref.current?.select(); wantFocus.current = false; } }, []);
  return (
    <div className="flex flex-col gap-1 rounded-lg border-2 border-blue-600 bg-white/95 p-1 shadow-lg" onClick={(e) => e.stopPropagation()}>
      <input ref={ref} aria-label="格內和弦或文字" value={raw} placeholder="和弦或文字" autoCapitalize="off" autoComplete="off" spellCheck={false} enterKeyHint="next"
        className="w-full min-w-0 rounded border border-stone-300 px-1.5 py-1 text-base font-bold text-stone-900 focus:border-blue-500 focus:outline-none"
        onChange={(e) => { setRaw(e.target.value); patch({ chords: split(e.target.value) }, 'inlineChord'); }}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); onEnter(); } }} />
      <textarea aria-label="格內下方文字" rows={1} value={bar.note} placeholder="下方文字"
        className="field-sizing-content max-h-28 w-full min-w-0 resize-none rounded border border-stone-300 px-1.5 py-1 text-base text-stone-800 focus:border-blue-500 focus:outline-none"
        onChange={(e) => patch({ note: e.target.value }, 'note')} />
    </div>
  );
}
