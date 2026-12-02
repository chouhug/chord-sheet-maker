# 和弦簡譜製造器（Chord & Jianpu Lead Sheet Maker）

快速編寫台灣／華語樂團常用的格子和弦譜與數字簡譜，輸出 A4 列印或 PNG。

**線上使用：** https://chouhug.github.io/chord-sheet-maker/

## 功能
- 直接在譜上點格子打字；右鍵（手機長按）可改重複次數、反覆、房子、段落、欄寬
- 多小節格（×n）、多小節休止、跨欄、空白格
- 每行欄數與行高可各自設定（例如上半頁 4 格、下半頁兩行各 3 格）
- 手稿式／三邊框／四邊格格線
- 全譜移調、♯／♭ 切換、順階和弦快打盤、簡譜與歌詞
- JSON 匯入匯出、分頁 PDF 與 PNG 下載、A4 列印；手機版有精簡和弦按鍵盤

範例專案：`examples/Freeing.json`（選單 → 匯入 JSON）。

## 開發
    npm install
    npm run build      # 產生 index.html（GitHub Pages）與 dist/index.html

| 檔案 | 內容 |
|---|---|
| src/model.js | 資料結構、移調、順階和弦、房子範圍、匯入檢查 |
| src/layout.js | A4 排版引擎（螢幕、列印、PNG 共用） |
| src/Sheet.jsx | SVG 樂譜與點選框 |
| src/Inline.jsx | 直接在譜面上打字的編輯框 |
| src/Context.jsx | 右鍵／長按格子選單 |
| src/Panels.jsx | 屬性分頁 |
| src/Mobile.jsx | 手機和弦按鍵盤 |
| src/pdf.js | 分頁 PDF 產生器（每頁一張 A4） |
| src/App.jsx | 電腦與手機版面、鍵盤操作、復原、匯出入 |

小節編號按記譜小節累算，反覆不重複計算；簡譜為首調記法，移調時數字不變。編輯內容自動暫存在瀏覽器，重要的譜請匯出 JSON 備份。
