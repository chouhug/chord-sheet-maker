// 極簡 PDF 產生器：每張 JPEG 圖片放成一頁 A4（不需外部套件）
const A4 = [595.28, 841.89]; // 單位 pt

export async function buildPdf(jpegs, title = '') {
  const enc = new TextEncoder();
  const parts = []; let size = 0; const offsets = [];
  const push = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); size += b.length; };
  const obj = (n, body) => { offsets[n] = size; push(`${n} 0 obj\n`); body(); push('\nendobj\n'); };
  // 物件編號：1 目錄、2 頁面樹、3 資訊，之後每頁三個（頁、內容、圖片）
  const n = jpegs.length, page = (i) => 4 + i * 3;
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => push(`<< /Type /Pages /Count ${n} /Kids [${jpegs.map((_, i) => `${page(i)} 0 R`).join(' ')}] >>`));
  // 標題用 UTF-16BE 十六進位，中文日文都能顯示
  const hex = [...title].map((ch) => { const c = ch.codePointAt(0); const u = c > 0xffff ? String.fromCharCode(0xd800 + ((c - 0x10000) >> 10), 0xdc00 + ((c - 0x10000) & 0x3ff)) : ch; return [...u].map((x) => x.charCodeAt(0).toString(16).padStart(4, '0')).join(''); }).join('');
  obj(3, () => push(`<< /Title <FEFF${hex}> /Producer (Chord Sheet Maker) >>`));
  for (let i = 0; i < n; i++) {
    const { data, w, h } = jpegs[i];
    const p = page(i);
    const draw = `q ${A4[0]} 0 0 ${A4[1]} 0 0 cm /Im0 Do Q`;
    obj(p, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4[0]} ${A4[1]}] /Resources << /XObject << /Im0 ${p + 2} 0 R >> >> /Contents ${p + 1} 0 R >>`));
    obj(p + 1, () => push(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`));
    obj(p + 2, () => { push(`<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${data.length} >>\nstream\n`); push(data); push('\nendstream'); });
  }
  const total = 4 + n * 3, xref = size;
  push(`xref\n0 ${total}\n0000000000 65535 f \n`);
  for (let i = 1; i < total; i++) push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  push(`trailer\n<< /Size ${total} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
