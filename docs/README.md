# 文件索引

> 規則：一個主題一個檔案；新增檔案時順手更新本索引。

```
docs/
├── README.md                     ← 你在這裡（索引＋放置規則）
├── research/                     研究：外部工具、資料來源、技術調查（事實＋來源）
│   ├── 01-existing-apps.md         現用 4 個 App 功能拆解與取捨
│   ├── 02-invoice-data-sources.md  電子發票資料怎麼進來
│   ├── 03-tech-stack.md            網頁 → iOS 技術路線
│   ├── 04-invoice-csv-format.md    發票 CSV 實際格式（財政部 M/D、一行一品項）
│   ├── 05-current-car-app-screens.md 現用汽車 App 畫面分析
│   ├── 06-fuel-price-source.md     中油牌價來源與自動更新
│   └── 07-etag.md                  eTag 通行費取得方式
├── product/                      產品：要做什麼（會隨開發更新）
│   ├── requirements.md             需求與 MVP 範圍
│   ├── data-model.md               資料結構與計算公式
│   ├── roadmap.md                  版本規劃
│   └── ideas.md                    操作便利性與畫面優化提案
├── usage/                        習慣用法：我實際怎麼記、怎麼看
│   └── habits.md                   記錄流程、分類慣例、月結檢查
└── decisions/                    決策紀錄（ADR）：為什麼這樣選
    ├── 0001-web-first-pwa.md
    ├── 0002-invoice-vehicle-separate.md
    ├── 0003-ios-capacitor.md
    └── 0004-own-visual-style.md
```

## 放置規則

| 類型 | 放哪 | 寫法 |
|---|---|---|
| 查到的外部資訊 | `research/` | 附來源連結與查詢日期；標「待驗證」的要回頭確認 |
| 功能、欄位、畫面 | `product/` | 寫「要做什麼」，不寫「為什麼選這技術」 |
| 個人習慣、分類、流程 | `usage/` | 用第一人稱、條列；改習慣就直接改檔 |
| 不可輕易反悔的選擇 | `decisions/NNNN-標題.md` | 背景 / 決定 / 理由 / 後果，四段即可 |
