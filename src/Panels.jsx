import { useState } from 'react';
import { diatonic, splitChord, noteName, voltaOwner } from './model.js';

export const cx = (...a) => a.filter(Boolean).join(' ');
export function Btn({ on, className, ...p }) {
  return <button type="button" aria-pressed={on} {...p}
    className={cx('touch-manipulation rounded-md border px-2 py-1.5 text-sm max-lg:min-h-11 max-lg:rounded-xl leading-tight transition disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-blue-500',
      on ? 'border-blue-600 bg-blue-600 text-white' : 'border-stone-300 bg-white text-stone-800 hover:bg-stone-100', className)} />;
}
const input = 'w-full rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm max-lg:min-h-11 max-lg:text-base text-stone-900 focus:border-blue-500 focus:outline-none';
function Field({ title, children, hint }) {
  return (
    <section className="space-y-1.5">
      <h3 className="text-xs font-bold tracking-wide text-stone-500">{title}</h3>
      {children}
      {hint && <p className="text-xs leading-relaxed text-stone-500">{hint}</p>}
    </section>
  );
}
const Check = ({ label, checked, onChange }) => (
  <label className="flex items-center gap-2 text-sm text-stone-800 max-lg:min-h-11">
    <input type="checkbox" className="size-4 accent-blue-600 max-lg:size-6" checked={checked} onChange={(e) => onChange(e.target.checked)} />{label}
  </label>
);

const SUFFIX = ['', 'm', '7', 'm7', 'maj7', 'sus4', 'sus2', 'dim', 'add9', '6', 'aug', 'm7b5'];
const SECTIONS = ['Intro', 'V1', 'V2', 'Pre', 'C1', 'C2', 'Inter', 'Bridge', 'Solo', 'Outro'];
const NOTES = ['漸慢', '鼓進', '停一拍', '漸強', '清唱', '(2二次少一個E7)'];

export function SectionFields({ bar, patch, patchAll }) {
  return (
    <div className="space-y-4">
      <Field title="段落標記">
        <input aria-label="段落標記" className={input} value={bar.section} placeholder="自訂，例如 V3" onChange={(e) => patch({ section: e.target.value }, 'section')} />
        <div className="grid grid-cols-5 gap-1">
          {SECTIONS.map((s) => <Btn key={s} className="!px-0 !text-xs" on={bar.section === s} onClick={() => patch({ section: bar.section === s ? '' : s })}>{s}</Btn>)}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Btn on={bar.sectionColor === 'red'} onClick={() => patch({ sectionColor: 'red' })}>紅色</Btn>
          <Btn on={bar.sectionColor === 'ink'} onClick={() => patch({ sectionColor: 'ink' })}>黑框</Btn>
          <Btn on={bar.sectionColor === 'plain'} onClick={() => patch({ sectionColor: 'plain' })}>無框黑字</Btn>
          <Btn onClick={() => patchAll({ sectionColor: bar.sectionColor })}>顏色套用全譜</Btn>
        </div>
      </Field>
      <Field title="小節內文字備註">
        <textarea aria-label="備註" rows={2} className={cx(input, 'resize-y')} value={bar.note} placeholder="例如：漸慢（可按 Enter 換行）" onChange={(e) => patch({ note: e.target.value }, 'note')} />
        <div className="flex flex-wrap gap-1">{NOTES.map((n) => <Btn key={n} className="!text-xs" onClick={() => patch({ note: n })}>{n}</Btn>)}</div>
      </Field>
      <Check label="此格從新的一行開始" checked={bar.newRow} onChange={(v) => patch({ newRow: v })} />
    </div>
  );
}

export function ChordPanel({ project, bar, patch, patchAll, slot, setSlot }) {
  const [sev, setSev] = useState(false);
  const acc = project.settings.accidental;
  const setChord = (k, v, key) => patch({ chords: bar.chords.map((c, i) => (i === k ? v : c)) }, key);
  // 延伸/轉位套用目標：目前格；若為空則取前一個有和弦的格
  let target = slot;
  while (target > 0 && !bar.chords[target]) target--;
  const parsed = splitChord(bar.chords[target] || '');
  const fill = (ch) => { setChord(slot, ch); if (slot < 3) setSlot(slot + 1); };
  const suffix = (s) => parsed && setChord(target, parsed.root + s + (parsed.bass ? '/' + parsed.bass : ''));
  const bass = (n) => parsed && setChord(target, parsed.root + parsed.quality + (n ? '/' + n : ''));
  return (
    <div className="space-y-4">
      <Field title="本格和弦（最多 4 個，空格自動略過）">
        <div className="grid grid-cols-4 gap-1.5">
          {bar.chords.map((c, k) => (
            <input key={k} aria-label={`和弦 ${k + 1}`} data-chord={k} value={c} placeholder={`${k + 1}`} autoCapitalize="off" autoComplete="off" spellCheck={false}
              className={cx(input, 'text-center font-bold', slot === k && 'border-blue-600 ring-2 ring-blue-300')}
              onFocus={() => setSlot(k)} onChange={(e) => setChord(k, e.target.value, `chord${k}`)} />
          ))}
        </div>
        <Btn className="w-full" onClick={() => { patch({ chords: ['', '', '', ''] }); setSlot(0); }}>清空本格和弦</Btn>
      </Field>
      <Field title={`順階和弦快打盤（${project.meta.key}）→ 填入第 ${slot + 1} 格`}>
        <div className="grid grid-cols-4 gap-1.5">
          {diatonic(project.meta.key, acc, sev).map((d) => (
            <Btn key={d.deg} onClick={() => fill(d.chord)}><span className="block font-bold">{d.chord}</span><span className="block text-[10px] opacity-60">{d.deg}</span></Btn>
          ))}
        </div>
        <Check label="顯示七和弦" checked={sev} onChange={setSev} />
      </Field>
      <Field title={parsed ? `延伸和弦（套用到「${bar.chords[target]}」）` : '延伸和弦（先填入一個和弦）'}>
        <div className="grid grid-cols-4 gap-1.5">
          {SUFFIX.map((s) => <Btn key={s || 'maj'} disabled={!parsed} on={!!parsed && parsed.quality === s} onClick={() => suffix(s)}>{s || '大三'}</Btn>)}
        </div>
      </Field>
      <Field title="斜線轉位（低音）">
        <div className="grid grid-cols-7 gap-1">
          <Btn disabled={!parsed} onClick={() => bass('')}>無</Btn>
          {Array.from({ length: 12 }, (_, i) => noteName(i, acc)).map((n) => <Btn key={n} className="!px-0" disabled={!parsed} on={parsed?.bass === n} onClick={() => bass(n)}>/{n}</Btn>)}
        </div>
      </Field>
      <SectionFields {...{ bar, patch, patchAll }} />
    </div>
  );
}

export function MultiPanel({ project, bar, patch }) {
  const maxSpan = Math.min(6, project.settings.perRow);
  return (
    <div className="space-y-4">
      <Field title="此格代表幾小節">
        <div className="grid grid-cols-6 gap-1.5">
          {[1, 2, 4, 8, 12, 16].map((n) => <Btn key={n} data-count={n} on={bar.count === n} onClick={() => patch(n === 1 ? { count: 1, mode: 'loop' } : { count: n })}>{n}</Btn>)}
        </div>
        <label className="flex items-center gap-2 text-sm text-stone-700">自訂
          <input type="number" min="1" max="999" aria-label="自訂小節數" className={cx(input, '!w-24')} value={bar.count}
            onChange={(e) => patch({ count: Math.min(999, Math.max(1, Math.round(+e.target.value) || 1)) }, 'count')} />小節
        </label>
      </Field>
      <Field title="這一行的欄數（從此格開始新的一行）" hint="可讓每行格數不同，例如上半 4 格、下半 6 格。">
        <div className="grid grid-cols-7 gap-1">
          {[0, 2, 3, 4, 5, 6, 8].map((n) => <Btn key={n} className="!px-0" on={(bar.rowCols || 0) === n} onClick={() => patch(n ? { rowCols: n, newRow: true } : { rowCols: 0 })}>{n || '預設'}</Btn>)}
        </div>
      </Field>
      <Field title="這一行的高度（佔幾等分）" hint={project.settings.rowsPerPage ? `頁面目前分成 ${project.settings.rowsPerPage} 等分。設在一行的第一格。` : '先到「選單 → 每頁行數」選 2、3 或 4 行才會生效。'}>
        <div className="grid grid-cols-4 gap-1">
          {[1, 2, 3, 4].map((n) => <Btn key={n} on={(bar.rowSlots || 1) === n} onClick={() => patch({ rowSlots: n })}>{n}</Btn>)}
        </div>
      </Field>
      <Check label="空白格（不計入小節編號，×n 照樣顯示）" checked={!!bar.blank} onChange={(v) => patch({ blank: v })} />
      <Field title="顯示模式" hint={bar.mode === 'loop' ? '有和弦就顯示和弦；和弦全空且超過 1 小節時顯示 %。超過 1 小節會在格子上方標示 ×n。' : '畫出粗橫線多小節休止符；原本輸入的和弦會保留，切回循環模式即可看到。'}>
        <div className="grid grid-cols-2 gap-1.5">
          <Btn on={bar.mode === 'loop'} onClick={() => patch({ mode: 'loop' })}>循環／持續 ×N</Btn>
          <Btn on={bar.mode === 'rest'} onClick={() => patch({ mode: 'rest' })}>多小節休止 ┣━┫</Btn>
        </div>
      </Field>
      <Field title="橫向跨欄合併（可與上面兩種模式併用）" hint={`目前每行 ${project.settings.perRow} 小節，最多可跨 ${maxSpan} 欄。放不下時會自動換行。`}>
        <div className="grid grid-cols-6 gap-1.5">
          {[1, 2, 3, 4, 5, 6].map((n) => <Btn key={n} data-span={n} disabled={n > maxSpan} on={Math.min(bar.span, maxSpan) === n} onClick={() => patch({ span: n })}>{n} 欄</Btn>)}
        </div>
      </Field>
    </div>
  );
}

export function JianpuPanel({ project, bar, patch, setSetting }) {
  const tokens = bar.jianpu.trim() ? bar.jianpu.trim().split(/\s+/) : [];
  const set = (t) => patch({ jianpu: t.join(' ') });
  const add = (d) => set([...tokens, d]);
  // 修飾最後一個音
  const mod = (fn) => {
    const m = /^(.*?)([#b♮]?[0-7\-])([',._=]*)$/.exec(tokens[tokens.length - 1] || '');
    if (m) set([...tokens.slice(0, -1), m[1] + fn(m[2], m[3])]);
  };
  const toggle = (ch) => mod((n, s) => n + (s.includes(ch) ? s.replaceAll(ch, '') : s + ch));
  const beam = (b) => mod((n, s) => { const had = b === '=' ? s.includes('=') : s.includes('_'); return n + s.replace(/[_=]/g, '') + (had ? '' : b); });
  const accidental = (a) => mod((n, s) => (n[0] === a ? n.slice(1) : a + n.replace(/^[#b♮]/, '')) + s);
  const join = () => tokens.length > 1 && set([...tokens.slice(0, -2), tokens.at(-2) + tokens.at(-1)]);
  return (
    <div className="space-y-4">
      <Check label="在譜面顯示簡譜與歌詞" checked={project.settings.showJianpu} onChange={(v) => setSetting({ showJianpu: v })} />
      <Field title="本格簡譜旋律">
        <input aria-label="簡譜" className={cx(input, 'font-mono')} value={bar.jianpu} placeholder="例：6_ 6_ 1'_ 7_ 6 -" autoCapitalize="off" autoComplete="off" spellCheck={false}
          onChange={(e) => patch({ jianpu: e.target.value }, 'jianpu')} />
        <div className="grid grid-cols-5 gap-1.5">
          {['1', '2', '3', '4', '5', '6', '7', '0', '-'].map((d) => <Btn key={d} className="font-mono !text-lg" onClick={() => add(d)}>{d}</Btn>)}
          <Btn onClick={() => set(tokens.slice(0, -1))}>⌫</Btn>
        </div>
        <p className="pt-1 text-xs text-stone-500">以下按鈕修改「最後一組」的最後一個音：</p>
        <div className="grid grid-cols-3 gap-1.5">
          <Btn onClick={() => mod((n, s) => n + s.replace(/,/g, '') + (s.includes("''") ? '' : "'"))}>高音點 ˙</Btn>
          <Btn onClick={() => mod((n, s) => n + s.replace(/'/g, '') + (s.includes(',,') ? '' : ','))}>低音點 ．</Btn>
          <Btn onClick={() => toggle('.')}>附點</Btn>
          <Btn onClick={() => beam('_')}>八分 ▁</Btn>
          <Btn onClick={() => beam('=')}>十六分 ▁▁</Btn>
          <Btn onClick={join}>與前音連線</Btn>
          <Btn onClick={() => accidental('#')}>♯ 升</Btn>
          <Btn onClick={() => accidental('b')}>♭ 降</Btn>
          <Btn onClick={() => set([])}>清除</Btn>
        </div>
        <div className="rounded-md bg-stone-100 p-2 text-xs leading-relaxed text-stone-600">
          打字語法：<code>'</code> 高音點、<code>,</code> 低音點（打兩次為兩點）、<code>_</code> 八分、<code>=</code> 十六分、<code>.</code> 附點。
          空格分拍；不留空格的音（如 <code>5_6_</code>）減時線會相連。簡譜是首調記法，移調時數字不變。
        </div>
      </Field>
      <Field title="歌詞提示">
        <input aria-label="歌詞提示" className={input} value={bar.lyric} placeholder="簡短提示即可" onChange={(e) => patch({ lyric: e.target.value }, 'lyric')} />
      </Field>
    </div>
  );
}

export function RepeatPanel({ project, bar, index, patch, select }) {
  const owner = voltaOwner(project.bars, index);
  const v = bar.volta;
  const rest = project.bars.length - index;
  const setLabel = (label) => patch({ volta: { label, length: v?.length || 1, closed: v ? v.closed : label === '1.' } });
  return (
    <div className="space-y-4">
      <Field title="反覆記號">
        <div className="grid grid-cols-2 gap-1.5">
          <Btn className="font-mono !text-base" on={bar.repeatStart} onClick={() => patch({ repeatStart: !bar.repeatStart })}>|: 開始</Btn>
          <Btn className="font-mono !text-base" on={bar.repeatEnd} onClick={() => patch({ repeatEnd: !bar.repeatEnd })}>結束 :|</Btn>
        </div>
      </Field>
      {owner >= 0 && owner !== index ? (
        <Field title="房子括號">
          <p className="text-sm text-stone-700">此格位於「{project.bars[owner].volta.label}」房子範圍內。</p>
          <Btn onClick={() => select(owner)}>跳到房子起點編輯</Btn>
        </Field>
      ) : (
        <Field title="一房／二房括號（從本格開始）" hint="長度超過本行時，括號會自動延續到下一行，續行開頭標示 (1.)。">
          <div className="grid grid-cols-4 gap-1.5">
            <Btn on={!v} onClick={() => patch({ volta: null })}>無</Btn>
            {['1.', '2.', '3.'].map((l) => <Btn key={l} on={v?.label === l} onClick={() => setLabel(l)}>{l}</Btn>)}
          </div>
          {v && (
            <div className="space-y-2 pt-1">
              <input aria-label="房子文字" className={input} value={v.label} onChange={(e) => patch({ volta: { ...v, label: e.target.value } }, 'vlabel')} />
              <div className="flex items-center gap-2 text-sm text-stone-700">涵蓋
                <Btn aria-label="縮短房子" onClick={() => patch({ volta: { ...v, length: Math.max(1, v.length - 1) } })}>−</Btn>
                <b className="w-6 text-center" data-vlen>{Math.min(v.length, rest)}</b>
                <Btn aria-label="延長房子" disabled={v.length >= rest || !!project.bars[index + v.length]?.volta} onClick={() => patch({ volta: { ...v, length: v.length + 1 } })}>＋</Btn>格
              </div>
              <Check label="右端往下收尾" checked={v.closed} onChange={(c) => patch({ volta: { ...v, closed: c } })} />
            </div>
          )}
        </Field>
      )}
    </div>
  );
}
