// The backup of the public page: a file with all settings, and the way back from it.
import { normalizePlanner } from '../lib/planner/index.mjs';
import { esc } from '../public/frame.js';
import { pickFile, redraw, refreshPlanner, replaceAll, settings } from '../public/planner.js';
import { forgetStart } from './start.js';

// Today where the visitor is (toISOString gives the day in Greenwich: in Taiwan yesterday's until 8 in the morning).
export const today = (now = new Date()) => [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
function download(name, type, text) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

const KIND = 'mhws-gogma-planner', VERSION = 1;
export const backupText = (planner, saved) => JSON.stringify({ kind: KIND, version: VERSION, saved, planner }, null, 1);
// -> {saved, planner}, checked the way everything that is stored is; throws what is to be said
export function readBackup(text) {
  let file = null;
  try { file = JSON.parse(text.replace(/^\ufeff/, '')); } catch {}
  if (file?.kind !== KIND || !file.planner || typeof file.planner !== 'object') throw new Error('這個檔案不是抽選規劃的備份。要選的是「存備份」下載的那個檔案。');
  if (!(file.version <= VERSION)) throw new Error('這個備份是比較新的網頁存的。請重新整理這一頁，再讀一次。');
  try { return { saved: /^\d{4}-\d\d-\d\d$/.test(file.saved) ? file.saved : null, planner: normalizePlanner(file.planner) }; } catch (error) { throw new Error(`這個備份讀不出來：${error.message}`); }
}
export const isEmpty = p => p.seed === null && ![p.targets, p.parked, Object.keys(p.usual)].some(list => list.length) && [...Object.values(p.counters.forge), p.counters.reset, p.counters.skill].every(n => n === null);

let waiting = null; // the backup the dialog asks about
const says = p => `${p.targets.length} 把武器${p.seed === null ? '，沒有種子' : `，基準種子 ${p.seed}`}${p.parked.length ? `，另外 ${p.parked.length} 個種子的計數` : ''}`;
async function putBack() {
  const planner = waiting; waiting = null; if (!planner) return;
  await replaceAll(planner, `已讀回備份：${says(planner)}`);
  forgetStart(); redraw();
}
async function readFile(file, openDialog) {
  if (file.size > 5000000) throw new Error('檔案太大，不像是抽選規劃的備份。');
  const { saved, planner } = readBackup(await file.text());
  if (await refreshPlanner()) redraw(); // what it would replace, also when that came from another tab
  waiting = planner;
  if (isEmpty(settings())) return putBack();
  openDialog('讀回備份', `<p>「${esc(file.name)}」${saved ? `是 ${saved} 存的，` : ''}有 ${says(planner)}。</p><p class="notebar warn">讀回會整份取代現在的設定（${says(settings())}），不會合併。</p>`, '<button class="ghost" data-action="close">取消</button><button class="primary" data-action="backup-put">取代並讀回</button>');
}

export const backupActions = ({ toast, openDialog }) => ({
  async 'backup-save'() { download(`抽選規劃備份_${today()}.json`, 'application/json', backupText(settings(), today())); toast('已下載備份檔。換裝置或清掉瀏覽資料之後，按「讀備份」選它就會回來。'); },
  async 'backup-read'() { pickFile('backup-file', file => readFile(file, openDialog)); },
  'backup-put': putBack,
});
