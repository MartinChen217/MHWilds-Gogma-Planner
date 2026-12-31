# 第三方聲明（Third-party notices）

除了這份檔案列出的第三方內容，本 repo 作者自己寫的程式採 `LICENSE` 的 MIT License。MIT License 不會取代第三方內容原本的權利、授權條件、署名要求或商標。

Except for the third-party material described in this file, the original code in this repository is available under the MIT License in `LICENSE`.

## Gogma Seed Finder

- 作者：apeshinzo78
- 網址：<https://github.com/apeshinzo78/GogmaSeedFinder>
- 授權：MIT License，Copyright (c) 2026 apeshinzo78。全文在 `licenses/GogmaSeedFinder-MIT.txt`，網頁裡也有。
- 對照的版本：commit `123b7675ad61eb13e70826329609e64299cb8836`（2026-12-30）

用到的地方：

- `lib/planner/rng.mjs` 和 `lib/planner/tables.mjs`：抽選的算法、編號、順序和權重，移植成 JavaScript。
- `tests/fixtures/planner-upstream.json`：取自它的測試資料。
- `tests/fixtures/planner-upstream-all.json`：用它公開的網頁算出的結果，只留指紋。
- `lib/planner/seeds.mjs` 能讀它的 `GSF2-…` 代碼。

## Gogma Artian Roll Planner

- 作者：WiseHorror
- 網址：<https://www.nexusmods.com/monsterhunterwilds/mods/4705>
- 版本：0.9.3（Gogma Seed Finder 參考的版本）

Gogma Seed Finder 的算法以它為依據，所以這裡也間接用到。本 repo 沒有放它的檔案或素材。

使用條件是依 Gogma Seed Finder 的 `THIRD_PARTY_NOTICES.md` 在 2026-08-24 的紀錄，本 repo 沒有另外查證：標示原作者，就可以修改、改良、再散布、轉換和使用素材；用到作者素材的專案不能領取 Nexus Mods Donation Points。要做差異較大的再散布之前，請重新確認來源頁面。

## MHDB（mhdb-wilds-data）

- 作者：LartTyler 和貢獻者
- 網址：<https://github.com/LartTyler/mhdb-wilds-data>
- 授權：GPL-3.0，全文在 `licenses/GPL-3.0.txt`

用到的地方：`public/mhdb-names.json`，只從它的資料挑出 21 種系列技能和 14 種團體技能的英文與繁體中文名稱，另外整理成這個檔案的格式。這些名稱也包含在 `docs/` 的網頁裡。這個檔案不適用 `LICENSE` 的 MIT License。

## CAPCOM

《魔物獵人 荒野》（Monster Hunter Wilds）、遊戲內的武器和技能名稱，權利屬於 CAPCOM。本專案是玩家自製，和 CAPCOM 沒有關係，也沒有得到它的認可。repo 裡沒有遊戲的圖片或檔案。
