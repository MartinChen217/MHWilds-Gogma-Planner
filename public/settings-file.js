// The settings of 抽選規劃 as a file: 匯出 saves one with all of them, 匯入 puts one in the place of all there are. 獵裝筆記 (app.js) and the public
// page (site/main.js) write and read the same file, so it also takes the settings from one to the other.
import { normalizePlanner } from './planner/settings.mjs';
import { esc } from './frame.js';
import { isEmpty, redraw, refreshPlanner, replaceAll, settings } from './planner.js';

// Today where the user is (toISOString gives the day in Greenwich: in Taiwan yesterday's until 8 in the morning).
export const today = (now = new Date()) => [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
function download(name, type, text) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
// Asks for a JSON file and hands it to read(file). The field for it is made the first time.
function pickFile(read, failed) {
  let input = document.getElementById('settings-file');
  if (!input) {
    input = document.createElement('input');
    input.type = 'file'; input.id = 'settings-file'; input.accept = 'application/json,.json'; input.hidden = true;
    input.addEventListener('change', () => { const file = input.files[0]; input.value = ''; if (file) read(file).catch(failed); });
    document.body.append(input);
  }
  input.click();
}

const KIND = 'mhws-gogma-planner', VERSION = 1;
export const settingsText = (planner, saved) => JSON.stringify({ kind: KIND, version: VERSION, saved, planner }, null, 1);
const parsed = text => { try { return JSON.parse(text.replace(/^\ufeff/, '')); } catch { return null; } };
// json: what the file holds. -> {saved, planner}, checked the way everything that is stored is; throws what is to be said
export function readSettings(json, others = '') {
  if (json?.kind !== KIND || !json.planner || typeof json.planner !== 'object') throw new Error(`這個檔案不是抽選規劃的設定檔。要選的是按「匯出」存下來的檔案${others}。`);
  if (!(json.version <= VERSION)) throw new Error('這個檔案是比較新的版本匯出的。請重新整理這一頁，再匯入一次。');
  try { return { saved: /^\d{4}-\d\d-\d\d$/.test(json.saved) ? json.saved : null, planner: normalizePlanner(json.planner) }; } catch (error) { throw new Error(`這個檔案讀不出來：${error.message}`); }
}
const says = p => `${p.targets.length} 把武器${p.seed === null ? '，沒有種子' : `，基準種子 ${p.seed}`}${p.parked.length ? `，另外 ${p.parked.length} 個種子的計數` : ''}`;

// The buttons (fileButtons of planner.js). after: done once other settings are in place. old(name, json): reads the JSON of the old standalone
// planner, which only 獵裝筆記 can.
export function fileActions({ toast, openDialog, error, after = () => {}, old = null }) {
  let waiting = null; // the settings the dialog asks about
  async function put() {
    const planner = waiting; waiting = null; if (!planner) return;
    await replaceAll(planner, `已匯入 ${says(planner)}`);
    after(); redraw();
  }
  async function read(file) {
    if (file.size > 5000000) throw new Error('檔案太大，不像是抽選規劃的設定檔。');
    const json = parsed(await file.text());
    if (old && Array.isArray(json?.priorities ?? json?.rows)) return old(file.name, json);
    const { saved, planner } = readSettings(json, old ? '，或舊版規劃器的 JSON' : '');
    if (await refreshPlanner()) redraw(); // what it would replace, also when that came from another tab
    waiting = planner;
    if (isEmpty(settings())) return put();
    openDialog('匯入設定', `<p>「${esc(file.name)}」${saved ? `是 ${saved} 匯出的，` : ''}有 ${says(planner)}。</p><p class="notebar warn">匯入會整份取代現在的設定（${says(settings())}），不會合併。</p>`, '<button class="ghost" data-action="close">取消</button><button class="primary" data-action="file-put">取代並匯入</button>');
  }
  return {
    async 'file-export'() { download(`抽選規劃設定_${today()}.json`, 'application/json', settingsText(settings(), today())); toast('已匯出設定檔。要放回來，或搬到別的裝置，按「匯入」選這個檔案。'); },
    async 'file-import'() { pickFile(read, error); },
    'file-put': put,
  };
}
