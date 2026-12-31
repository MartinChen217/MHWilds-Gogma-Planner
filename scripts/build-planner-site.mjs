// Builds the public 抽選規劃 from the same files as 獵裝筆記 uses: node scripts/build-planner-site.mjs [folder] [folder of the second] -> dist/planner-site/
//   index.html      the whole page in one file, for GitHub Pages
//   MHWilds-Gogma-Planner.html   the same file under a name to pass on, for a Release: it also works opened from a disk. GitHub changes names with other letters.
// No tool is needed for it: the modules are put one after the other, each in a function of its own (bundle). Only import { … } from '…' at the start
// of a line and export before a declaration (or export { … } from '…') are known; anything else stops the build.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = file => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const inRoot = file => path.relative(root, file).replaceAll('\\', '/');

export const TITLE = '巨戟武器抽選規劃｜魔物獵人 荒野';
export const DESCRIPTION = '填入種子和計數，替多把巨戟武器排出製作、復原強化和技能重抽各該抽到第幾次。非官方工具，設定只存在你的瀏覽器。';

// The Chinese names of the 21 series and 14 group skills: all that is taken from MHDB's table.
export async function skillNames() {
  const { SERIES_ORDER, GROUPS } = await import(pathToFileURL(path.join(root, 'lib/planner/tables.mjs')));
  const { rows } = JSON.parse(read(path.join(root, 'public/mhdb-names.json')));
  return Object.fromEntries([...SERIES_ORDER, ...GROUPS].map(en => { const zh = rows.find(r => r[0] === en)?.[1]; if (!zh) throw new Error(`沒有中文名稱：${en}`); return [en, zh]; }));
}

// given: modules that are no files, {name: code}
export function bundle(entry, given = {}) {
  const done = new Map(), order = [], open = new Set(); // done: file -> {name, exports}
  // The page finds the shared files of lib/planner beside itself (/planner/next.mjs, see server.mjs)
  const find = (from, to) => { const beside = path.resolve(path.dirname(from), to), shared = path.join(root, 'lib', to); return given[to] !== undefined ? to : existsSync(beside) ? beside : shared; };
  const add = file => {
    if (done.has(file)) return done.get(file);
    if (open.has(file)) throw new Error(`${file} 繞一圈又用到自己`);
    open.add(file);
    const name = given[file] !== undefined ? file : inRoot(file), exports = [], names = list => list.split(',').map(x => x.trim().split(/\s+as\s+/)).filter(([x]) => x);
    const from = (list, to) => { const m = add(find(file, to)); for (const [x] of names(list)) if (!m.exports.includes(x)) throw new Error(`${name}：${to} 沒有 ${x}`); return m; };
    const code = (given[file] ?? read(file))
      .replace(/^import \{([^}]*)\} from '([^']+)';/gm, (_, list, to) => `const { ${names(list).map(([x, as]) => as ? `${x}: ${as}` : x).join(', ')} } = ${from(list, to).id};`)
      .replace(/^export \{([^}]*)\} from '([^']+)';/gm, (_, list, to) => { const m = from(list, to); exports.push(...names(list).map(([x, as]) => as ?? x)); return `const { ${names(list).map(([x, as]) => as ? `${x}: ${as}` : x).join(', ')} } = ${m.id};`; })
      .replace(/^export ((?:async )?function|const) (\w+)/gm, (_, kind, x) => { exports.push(x); return `${kind} ${x}`; })
      .replace(/^export const \w+ = [^;\n]*, (\w+) = /gm, () => { throw new Error(name); })
      .replace(/^[ \t]*\/\/.*\n/gm, '');
    const left = code.match(/^(import|export)\b.*$/m) ?? code.match(/\bimport\(|\bfrom 'node:|<\/script|<!--/i); if (left) throw new Error(`${name}：不會處理「${left[0]}」`);
    open.delete(file);
    const module = { id: `m${order.length + 1}`, name, exports };
    order.push(`// ${name}\nconst ${module.id} = (() => {\n${code.trim()}\nreturn { ${exports.join(', ')} };\n})();`); done.set(file, module);
    return module;
  };
  add(entry);
  return { code: order.join('\n'), files: [...done.values()].map(m => m.name) };
}

const hash = text => `'sha256-${createHash('sha256').update(text).digest('base64')}'`;
const attr = text => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
export async function build() {
  const { code, files } = bundle(path.join(root, 'site/main.js'), { 'skill-names': `export const SKILL_NAMES = ${JSON.stringify(await skillNames())};` });
  const styles = ['public/styles.css', 'public/planner.css', 'site/site.css'];
  const style = styles.map(f => read(path.join(root, f)).replace(/@charset [^;]*;\n?/, '').replace(/\/\*[^]*?\*\//g, '')).join('\n').replace(/\n[ \t]*(?=\n)/g, ''), script = `\n${code}\n`;
  const put = { title: attr(TITLE), description: attr(DESCRIPTION), icon: `data:image/svg+xml,${encodeURIComponent(read(path.join(root, 'public/favicon.svg')).trim())}`, style, script,
    // Nothing is loaded from anywhere and nothing is sent: the browser itself sees to that.
    policy: `default-src 'none'; script-src ${hash(script)}; style-src ${hash(style)}; img-src data:; base-uri 'none'; form-action 'none'` };
  return { html: read(path.join(root, 'site/index.html')).replace(/\{\{(\w+)\}\}/g, (_, k) => put[k]), files: [...files, ...styles, 'site/index.html'] };
}

export const SINGLE = 'MHWilds-Gogma-Planner.html';
export async function writePage(...pages) {
  const { html, files } = await build();
  for (const page of pages) { mkdirSync(path.dirname(page), { recursive: true }); writeFileSync(page, html); }
  return { html, files };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = path.resolve(root, process.argv[2] ?? 'dist/planner-site'), single = path.resolve(root, process.argv[3] ?? out, SINGLE), { html, files } = await writePage(path.join(out, 'index.html'), single);
  console.log(`${path.join(out, 'index.html')}：${Math.round(Buffer.byteLength(html) / 1024)} KB，用了 ${files.length} 個檔案`);
}
