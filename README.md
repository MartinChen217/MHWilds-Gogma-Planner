# 巨戟武器抽選規劃（MHWilds Gogma Planner）

《魔物獵人 荒野》的**非官方**工具。填入種子和計數，替多把巨戟武器一起排出製作、復原強化、技能重抽各該抽到第幾次。

An unofficial tool for Monster Hunter Wilds, in Traditional Chinese: it schedules the rolls of many Gogma Artian weapons at once. The prediction rules come from [Gogma Seed Finder](https://github.com/apeshinzo78/GogmaSeedFinder).

**直接使用：<https://martinchen217.github.io/MHWilds-Gogma-Planner/>**

## 可以做什麼

- 一次排多把武器。同一個計數位置只能給一把，網頁會分配誰拿哪一次，並列出每條序列下一個該抽哪一把。
- 14 種武器、10 種屬性（含無屬性）、21 種系列技能和 14 種團體技能。
- 每把武器可以指定加成至少要幾格，以及要哪個系列和團體技能。
- 抽到後按「抽到了」，計數和路線會跟著改，按錯可以復原。
- 電腦和手機都能用。

## 怎麼開始

1. 用 [Gogma Seed Finder](https://apeshinzo78.github.io/GogmaSeedFinder/) 找出自己的種子和計數，複製它的代碼（`GSF2-B種子-G復原強化計數-S技能計數`）。網頁的第一步裡有詳細做法。
2. 把代碼貼進這個網頁，再選要排的武器。
3. 填製作計數。不知道可以先空著，復原強化和技能照樣會排。

設定只存在你的瀏覽器，不會傳出去。清掉瀏覽資料就會不見，要留著或換裝置請用「存備份」和「讀備份」。

不想上網也可以到 [Releases](https://github.com/MartinChen217/MHWilds-Gogma-Planner/releases/latest) 下載 [`MHWilds-Gogma-Planner.html`](https://github.com/MartinChen217/MHWilds-Gogma-Planner/releases/latest/download/MHWilds-Gogma-Planner.html)，用電腦的瀏覽器打開，功能相同。

## 限制

- 結果是照玩家研究出的規則推算，不保證和遊戲完全一致。遊戲改版後可能失準。
- 預測規則和 Gogma Seed Finder 逐筆比對過，結果相同。這表示算法一致，不代表每種武器都有實機資料。
- 有實機資料的：製作是大劍、長槍、弓、輕弩槍、重弩槍；復原強化（重置）是斬擊斧、弓、重弩槍。
- 「保留加成」還沒有實機驗證。
- 三條序列各自排，算的是計數位置，不是素材的花費。

## 自己建置

需要 Node.js 22 以上，不用安裝其他套件。

```
npm test
npm run build
```

`npm run build` 會產生兩個內容相同的檔案：`docs/index.html`（網站用的）和 `dist/MHWilds-Gogma-Planner.html`（放在 Release 給人下載的）。

| 位置 | 內容 |
|---|---|
| `lib/planner/` | 規則表、抽選序列、排程、設定的檢查 |
| `public/` | 抽選規劃的畫面和樣式，以及技能名稱 |
| `site/` | 這個網頁才有的：三步開始、備份、瀏覽器裡的儲存、來源聲明 |
| `scripts/build-planner-site.mjs` | 把以上全部合成一個 HTML 檔 |
| `tests/` | 測試，以及和 Gogma Seed Finder 比對用的資料 |

程式的註解裡提到的「獵裝筆記」（`server.mjs`）是作者自己用的本機工具，和這個網頁共用抽選規劃的程式，沒有放在這裡。

## 來源

- 抽選規則移植自 apeshinzo78 的 [Gogma Seed Finder](https://github.com/apeshinzo78/GogmaSeedFinder)。
- 它的依據是 WiseHorror 的 [Gogma Artian Roll Planner](https://www.nexusmods.com/monsterhunterwilds/mods/4705)。
- 系列和團體技能的中文名稱來自 [MHDB](https://github.com/LartTyler/mhdb-wilds-data)。

詳細說明見 [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)。

## 授權

作者自己寫的程式採 [MIT License](LICENSE)。第三方的規則、資料和名稱不在這個授權範圍內，各自的條件見 [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)。

本專案和 CAPCOM 沒有關係。《魔物獵人 荒野》和遊戲內名稱的權利屬於 CAPCOM。
