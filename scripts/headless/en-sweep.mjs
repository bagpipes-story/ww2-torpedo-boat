// 英語の画面の網（v0.11.0 S1。CLAUDE.md §2「言語（英語版）」の Done「英語を選ぶと全部の画面の文が英語で画面に収まる」）: 英語で画面を開き、動いている全部のシーンの
// Text に漢字・かなが無い（言語のボタンの「日本語」だけは良い）・画面の左右の内・ボタンの四角に中心のある字は四角の内・縮めた字は 16 px 以上を見る。
// ?debug の時に Boot が出す window.__langEarly（Boot が言語を決める前に isEn・pick を呼んだ数）が 0 かも見る（Node で読めない Phaser の module の import の時の呼び出し）。
// 切り替えの道: 日本語で開いて言語のボタンを押す → 英語の Title（同じ網）→ もう一度押す → 日本語の Title が初めの日本語の Title と同じ（言語を替えても日本語に英語が残らない・
// 日本語の間に覚えた物に英語が混ざらない）。段ごとに件を足す（S1 は Title）。
// 選び（環境変数）: SITE=<site>・W=1280,1560・JOBS=3・ONLY=<件の名の一部>・SHOTS=<dir>（件ごとに画面写し）。終了コード 1 は違反・ページのエラーのどれか。
// 実行: SITE=<site> [W=1280,1560] [JOBS=3] [ONLY=title] [SHOTS=<dir>] node scripts/headless/en-sweep.mjs
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, envNum, openGame, pool, serve } from './lib.mjs';

const SITE = process.env.SITE;
if (!SITE) throw new Error('SITE=<site> が要る');
const WIDTHS = (process.env.W ?? '1280,1560').split(',').map(Number);
const ONLY = (process.env.ONLY ?? '').split(',').filter((s) => s !== '');
const SHOTS = process.env.SHOTS ?? '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const FRAME = 1000 / 60;
/** 英語の画面に出てよい日本語の字（言語のボタンの題） */
const ALLOWED_JA = ['日本語'];
const SCENES = ['Title', 'Briefing', 'Store', 'RaidMenu', 'Pause', 'Result', 'Mission', 'Hud', 'Raid', 'RaidHud'];

/** ページの中で: 動いている全部のシーンの Text と Rectangle を読み、違反を返す */
function auditPage(o) {
  const CJK = /[　-〿぀-ヿ㐀-䶿一-鿿＀-￯]/;
  const g = window.__game;
  const gw = g.scale.gameSize.width;
  const out = [];
  let texts = 0;
  for (const key of o.scenes) {
    const s = g.scene.getScene(key);
    if (!s || !g.scene.isActive(key)) continue;
    const rects = s.children.list.filter((x) => x.type === 'Rectangle' && x.visible && x.input);
    for (const t of s.children.list) {
      if (t.type !== 'Text' || !t.visible || t.alpha === 0 || t.text === '') continue;
      texts++;
      const label = `${key}: ${JSON.stringify(t.text.slice(0, 60))}`;
      if (CJK.test(t.text) && !o.allowed.includes(t.text)) out.push(`漢字・かな ${label}`);
      const w = t.width * t.scaleX;
      const h = t.height * t.scaleY;
      const left = t.x - t.originX * w;
      const top = t.y - t.originY * h;
      if (left < -0.5 || left + w > gw + 0.5) out.push(`画面の左右の外 ${label}（${left.toFixed(0)}〜${(left + w).toFixed(0)}・幅 ${gw}）`);
      if (t.scaleX < 1) {
        const px = parseFloat(t.style.fontSize);
        if (px * t.scaleX < 16 - 1e-6) out.push(`縮めて 16 px 未満 ${label}（${px} × ${t.scaleX.toFixed(3)}）`);
      }
      const cx = left + w / 2;
      const cy = top + h / 2;
      const r = rects.find((b) => Math.abs(b.x - cx) <= b.width / 2 && Math.abs(b.y - cy) <= b.height / 2);
      if (r && (left < r.x - r.width / 2 - 0.5 || left + w > r.x + r.width / 2 + 0.5)) out.push(`ボタンの外へはみ出す ${label}（${left.toFixed(0)}〜${(left + w).toFixed(0)}・四角 ${(r.x - r.width / 2).toFixed(0)}〜${(r.x + r.width / 2).toFixed(0)}）`);
    }
  }
  if (typeof window.__langEarly === 'number' && window.__langEarly !== 0) out.push(`Boot が言語を決める前に isEn・pick を ${window.__langEarly} 回呼んだ`);
  return { out, texts };
}

/** 名で四角を探して押す（MenuButton の四角に pointerdown・pointerup） */
function tapNamed(o) {
  const s = window.__game.scene.getScene(o.key);
  const rect = s && s.children.list.find((x) => x.type === 'Rectangle' && x.name === o.name);
  if (!rect) return false;
  const ptr = { id: 93, wasCanceled: false };
  rect.emit('pointerdown', ptr);
  rect.emit('pointerup', ptr);
  return true;
}

/** Title の物の写し（言語のボタンも含む。切り替えの往復の比べ） */
function titleSnap() {
  return JSON.stringify(window.__hl.objects('Title', { shapes: true }));
}

const run = (page, n) => page.evaluate(({ n, f }) => { for (let i = 0; i < n; i++) window.__hl.frame(f); }, { n, f: FRAME });

/** 件: name・query・steps（'audit'・'tap:<名>'・'run:<n>'・'snap:<名>'・'same:<名>,<名>'） */
const CASES = [
  { name: 'title/us', query: 'title&lang=en&seed=1', steps: ['run:30', 'audit'] },
  { name: 'title/jp', query: 'title&lang=en&unlock&seed=1', steps: ['run:30', 'tap-field:tabs.1', 'run:30', 'audit'] },
  { name: 'title/shop', query: 'title&lang=en&unlock&store=1&points=1234567&raidopen&achieved=all:hardhist&seed=1', storage: { 'night-hunters.raid': JSON.stringify({ v: 1, reached: 18, stage: 1 }) }, steps: ['run:30', 'audit', 'tap-field:tabs.1', 'run:30', 'audit'] },
  { name: 'title/toggles', query: 'title&lang=en&unlock&sorties=6&seed=1', steps: ['run:30', 'tap-field:diff', 'tap-field:hist', 'tap-field:marker', 'tap-field:soundBtn', 'tap-field:musicBtn', 'run:4', 'audit', 'tap-field:tabs.1', 'run:30', 'tap-field:hist', 'run:4', 'audit'] },
  { name: 'title/locked', query: 'title&lang=en&seed=1', steps: ['run:30', 'tap-field:tabs.1', 'run:30', 'audit'] },
  // 切り替えの道（日本語で開く → 英語 → 日本語）
  { name: 'title/switch', query: 'title&seed=1', steps: ['run:30', 'snap:ja0', 'tap:lang-toggle', 'run:30', 'audit', 'tap:lang-toggle', 'run:30', 'snap:ja1', 'same:ja0,ja1'] },
];

function tapField(o) {
  const s = window.__game.scene.getScene(o.key);
  let b = s;
  for (const p of o.field.split('.')) b = b ? b[/^\d+$/.test(p) ? Number(p) : p] : undefined;
  const rect = b && b.rect;
  if (!rect) return false;
  const ptr = { id: 94, wasCanceled: false };
  rect.emit('pointerdown', ptr);
  rect.emit('pointerup', ptr);
  return true;
}

async function runCase(browser, base, c, width) {
  const init = c.storage ? `(() => { try { const s = ${JSON.stringify(c.storage)}; for (const k of Object.keys(s)) localStorage.setItem(k, s[k]); } catch {} })();` : undefined;
  const { page, ctx, errors } = await openGame(browser, base, c.query, { width, title: true, ...(init ? { init } : {}) });
  const bad = [];
  const snaps = {};
  let texts = 0;
  try {
    for (const st of c.steps) {
      const [op, arg] = st.split(':');
      if (op === 'run') await run(page, Number(arg));
      else if (op === 'audit') {
        const r = await page.evaluate(auditPage, { scenes: SCENES, allowed: ALLOWED_JA });
        bad.push(...r.out);
        texts += r.texts;
        if (r.texts === 0) bad.push('Text が 1 つも無い（画面に届いていない）');
      } else if (op === 'tap') { if (!(await page.evaluate(tapNamed, { key: 'Title', name: arg }))) bad.push(`押せない ${arg}`); }
      else if (op === 'tap-field') { if (!(await page.evaluate(tapField, { key: 'Title', field: arg }))) bad.push(`押せない ${arg}`); }
      else if (op === 'snap') snaps[arg] = await page.evaluate(titleSnap);
      else if (op === 'same') { const [a, b] = arg.split(','); if (snaps[a] !== snaps[b]) bad.push(`往復で Title が変わった（${a} と ${b}）`); }
    }
    if (SHOTS) { await page.evaluate(() => window.__hl.render()); await page.screenshot({ path: join(SHOTS, `${c.name.replace(/\//g, '-')}-w${width}.png`) }); }
  } catch (e) {
    bad.push(`例外 ${String(e && e.message ? e.message : e)}`);
  } finally {
    await ctx.close();
  }
  return { name: `${c.name}/w${width}`, bad: [...new Set(bad)], errors, texts };
}

const sv = await serve(SITE);
const browser = await chromium.launch();
const jobs = [];
for (const width of WIDTHS) for (const c of CASES) if (ONLY.length === 0 || ONLY.some((q) => c.name.includes(q))) jobs.push({ c, width });
const t0 = Date.now();
const res = await pool(jobs, envNum('JOBS', 3), (j) => runCase(browser, sv.base, j.c, j.width));
let fail = 0;
for (const r of res) {
  const ok = r.bad.length === 0 && r.errors.length === 0;
  if (!ok) fail++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${r.name}（字 ${r.texts}）${ok ? '' : `\n  ${[...r.bad, ...r.errors.map((e) => `page error ${e}`)].join('\n  ')}`}`);
}
console.log(`cases ${res.length} ok ${res.length - fail} fail ${fail}（${((Date.now() - t0) / 1000).toFixed(1)} 秒）`);
await browser.close();
await sv.close();
process.exit(fail > 0 ? 1 : 0);
