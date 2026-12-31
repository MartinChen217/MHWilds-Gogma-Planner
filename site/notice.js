// What the public page says about itself: its heading, where the rules and the names come from, and their licence.
import { isEmpty } from './backup.js';
import { link } from './start.js';

export function headView(p) {
  const button = (action, text) => `<button class="ghost" data-action="${action}">${text}</button>`;
  return `<header class="page-head"><div><h1>巨戟武器抽選規劃<span class="site-tag">非官方工具</span></h1><p class="page-meta">魔物獵人 荒野 · 替多把武器排出製作、復原強化、技能重抽各該抽到第幾次</p></div>
    <div class="page-actions">${isEmpty(p) ? '' : button('backup-save', '存備份')}${button('backup-read', '讀備份')}${p.targets.length ? button('pl-export', '匯出路線') : ''}</div></header>`;
}
export const SOURCE = 'https://github.com/MartinChen217/MHWilds-Gogma-Planner';
// upstream: the version of Gogma Seed Finder the rules were compared with, {committed: day}
export const footView = upstream => `<section class="panel site-notice"><h2>關於這個網頁</h2><ul>
  <li><b>非官方工具</b>，和 CAPCOM 沒有關係。《魔物獵人 荒野》和遊戲內名稱的權利屬於 CAPCOM。結果是照玩家研究出的規則推算，不保證和遊戲完全一致。</li>
  <li>抽選規則來自 ${link('https://github.com/apeshinzo78/GogmaSeedFinder', 'Gogma Seed Finder')}（© 2026 apeshinzo78，MIT 授權${upstream ? `，已對照 ${upstream.committed} 的版本` : ''}），它的依據是 WiseHorror 的 ${link('https://www.nexusmods.com/monsterhunterwilds/mods/4705', 'Gogma Artian Roll Planner')}。<button class="link-button" data-action="site-licence">授權全文</button></li>
  <li>35 個系列和團體技能的中文名稱來自 ${link('https://github.com/LartTyler/mhdb-wilds-data', 'MHDB')}（資料採 GPL-3.0 授權）。</li>
  <li>這個網頁的${link(SOURCE, '原始碼')}在 GitHub，作者自己寫的部分採 MIT 授權。</li>
  <li>所有計算都在你的瀏覽器裡完成，種子和設定不會傳出去。設定只存在這個瀏覽器，清掉瀏覽資料就會不見；要留著或換裝置，用最上面的「存備份」和「讀備份」。</li></ul></section>`;

const MIT = `MIT License

Copyright (c) 2026 apeshinzo78

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;
export const licence = `<p class="hint dialog-sub">這個網頁計算抽選結果的部分，是照 Gogma Seed Finder 的程式和說明寫的。以下是它的授權。</p>
  <div class="site-licence">${MIT.split('\n\n').map(p => `<p>${p}</p>`).join('')}</div>
  <p class="hint">Gogma Seed Finder 的依據是 WiseHorror 在 Nexus Mods 發表的 Gogma Artian Roll Planner；使用條件是標示原作者（依 Gogma Seed Finder 在 2026-08-24 的紀錄）。</p>
  <p class="hint">這個網頁作者自己寫的程式也採 MIT 授權，Copyright (c) 2026 MartinChen217。技能的中文名稱來自 MHDB，採 GPL-3.0 授權。全部的授權文字都在${link(SOURCE, '原始碼')}裡。</p>`;
