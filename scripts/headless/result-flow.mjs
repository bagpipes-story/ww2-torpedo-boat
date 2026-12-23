// 結果の画面（v0.13.6）の流れの試し: 本当の押しで、0.7 秒までの押し（任務の終わりの指）は受けない → その後はどこを押しても残りを飛ばして正しい合計 → 戦闘記録の開け閉め →
// 「任務一覧」→ Title・「もう一度」→ 同じ任務・同じ難易度と史実モードの Briefing（新しい seed）・?debug&mission の直行は Mission へ。現れる途中でもボタンはすぐ効く。出ると大きい絵を持たない。
// 何度も出入りしても絵と字のテクスチャが増えない。
// 画面は iPhone 15 横（852 × 393・3 倍。W=1280 は SE）と同じ大きさ。夜は tests/fixtures/result-nights.json。
// 実行: SITE=<site> [W=1560] node scripts/headless/result-flow.mjs（落ちた項目があれば 1 で終わる）
import { readFileSync } from 'node:fs';
import { chromium, openGame, serve, VIEWPORTS } from './lib.mjs';

const W = Number(process.env.W ?? 1560);
const NIGHTS = JSON.parse(readFileSync(new URL('../../tests/fixtures/result-nights.json', import.meta.url), 'utf8'));
const sv = await serve(process.env.SITE);
const browser = await chromium.launch();
const bad = [];
let n = 0;
const check = (ok, what) => { n++; if (!ok) bad.push(what); };
const F = 1000 / 60;

const run = (page, k) => page.evaluate(({ k, f }) => { for (let i = 0; i < k; i++) window.__hl.frame(f); }, { k, f: F });
/** 写した夜で Result を開く（今のシーンから本当の遷移と同じに）。mod は材料の書き換え */
const openResult = (page, id, mode, mod = {}) => page.evaluate(({ r, mod }) => {
  const SP = { NaN, Inf: Infinity, '-Inf': -Infinity, undef: undefined };
  const dec = (x) => (x === null || typeof x !== 'object' ? x : Array.isArray(x) ? x.map(dec) : typeof x.$ === 'string' ? (x.$ in SP ? SP[x.$] : new globalThis[x.t](x.v.map(dec))) : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, dec(v)])));
  const g = window.__game;
  const p = dec(r);
  for (const [k, v] of Object.entries(mod)) { if (v && typeof v === 'object') Object.assign(p[k], v); else p[k] = v; }
  g.scene.getScenes(true)[0].scene.start('Result', p);
  window.__hl.frame(0);
}, { r: NIGHTS[id][mode], mod });
const state = (page) => page.evaluate(() => {
  const g = window.__game;
  const on = (k) => g.scene.isActive(k);
  const s = g.scene.getScene('Result');
  const v = on('Result') ? s.view : null;
  const sortie = g.registry.get('pendingSortie');
  return {
    result: on('Result'), title: on('Title'), briefing: on('Briefing'), mission: on('Mission'),
    t: v ? (v.time === Infinity ? 'end' : v.time) : null, log: v ? v.logOpen : null, total: v ? v.strip.total.text : null, want: v ? String(v.doc.total) : null, alpha: v ? s.buttons.map((b) => b.rect.alpha) : null,
    logTitle: v ? s.logButton.titleText.text : null, sortie: on('Briefing') ? sortie : null,
    hero: g.textures.getTextureKeys().filter((k) => k.startsWith('tex-poster-hero-')), textures: g.textures.getTextureKeys().length,
  };
});
/** 論理の座標を本当に押す（論理 → CSS px） */
const press = async (page, x, y, frames = 2) => {
  const c = await page.evaluate(({ x, y }) => { const g = window.__game; const r = g.canvas.getBoundingClientRect(); const cam = g.scene.getScenes(true)[0].cameras.main; const k = r.width / (g.scale.gameSize.width / cam.zoom); return { x: r.left + x * k, y: r.top + y * k }; }, { x, y });
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await run(page, 1);
  await page.mouse.up();
  await run(page, frames);
};
const Y = 652; // ボタンの中央
const AT = { list: 24 + 160, log: W / 2, retry: W - 24 - 160, sea: W * 0.72 };

for (const lang of ['ja', 'en']) {
  const { page, ctx, errors } = await openGame(browser, sv.base, `title&lang=${lang}&seed=3`, { title: true, viewport: VIEWPORTS[W], dpr: 2 });
  await run(page, 30);
  // 1) 早い押しは受けない・ボタンは 0.7 秒に現れ終わる・その後の押しで飛ばす
  await openResult(page, 'us_02', 'lost');
  await run(page, 6);
  await press(page, AT.retry, Y);
  await press(page, AT.sea, 300);
  let s = await state(page);
  check(s.result && typeof s.t === 'number' && s.t < 700 && !s.briefing, `${lang}: 0.7 秒までの押しは受けない ${JSON.stringify(s)}`);
  await run(page, Math.ceil((705 - s.t) / F));
  s = await state(page);
  check(s.alpha.every((a) => a === 1) && s.t >= 700 && s.t < 760, `${lang}: 0.7 秒でボタンが現れ終わる ${JSON.stringify(s.alpha)} ${s.t}`);
  await run(page, 24); // 升が出始めた所で
  s = await state(page);
  check(typeof s.t === 'number' && s.total !== s.want, `${lang}: 数え上げの途中 ${s.total}/${s.want}`);
  await press(page, AT.sea, 300);
  s = await state(page);
  check(s.result && s.t === 'end' && s.total === s.want, `${lang}: 海を押すと残りを飛ばして合計が正しい ${JSON.stringify(s)}`);
  await press(page, AT.sea, 300);
  check((await state(page)).result, `${lang}: その後は何も起きない`);
  // 2) 戦闘記録
  await press(page, AT.log, Y);
  s = await state(page);
  check(s.log === true && s.result, `${lang}: 戦闘記録が開く`);
  const openTitle = s.logTitle;
  await press(page, AT.sea, 300);
  check((await state(page)).log === true, `${lang}: 記録の上を押しても閉じない`);
  await press(page, AT.log, Y);
  s = await state(page);
  check(s.log === false && s.logTitle !== openTitle, `${lang}: 閉じる・題が戻る`);
  check((await page.evaluate(() => window.__hl.resultFaults())).length === 0, `${lang}: 開け閉めの後も置き方に違反なし`);
  // 3) もう一度: 同じ任務・難易度・史実モードの Briefing へ新しい seed で
  await openResult(page, 'jp_01', 'lost', { sortie: { hard: true, historical: true } });
  await run(page, 50); // 現れる途中（0.83 秒）
  s = await state(page);
  check(typeof s.t === 'number', `${lang}: 現れる途中`);
  await press(page, AT.retry, Y, 3);
  s = await state(page);
  check(s.briefing && s.sortie.missionId === 'jp_01' && s.sortie.hard === true && s.sortie.historical === true && s.sortie.seed !== NIGHTS.jp_01.lost.seed, `${lang}: もう一度（途中でもすぐ効く） ${JSON.stringify(s)}`);
  check(s.hero.length === 0, `${lang}: 出ると大きい絵を消す ${s.hero}`);
  // 4) 任務一覧
  await openResult(page, 'us_07', 'ret');
  await run(page, 200);
  await press(page, AT.log, Y);
  await press(page, AT.list, Y, 3);
  s = await state(page);
  check(s.title && !s.result && !s.hero.some((k) => k.includes('result')), `${lang}: 記録を開いたままでも任務一覧 ${JSON.stringify(s)}`);
  // 5) 出入りを重ねてもテクスチャが増えない
  const count = [];
  for (let i = 0; i < 4; i++) {
    await openResult(page, 'us_02', 'ret');
    await run(page, i % 2 ? 5 : 200); // 絵の途中で出る回も
    await page.evaluate(() => window.__game.scene.getScene('Result').leave(null));
    await run(page, 60);
    count.push((await state(page)).textures);
  }
  check(count[1] === count[3] && count[2] === count[3], `${lang}: テクスチャの数 ${count}`);
  check(errors.length === 0, `${lang}: 誤り ${errors.join(' / ')}`);
  await ctx.close();
}
{
  // 6) ?debug の直行: 任務 → 本当の終わり → Result →「もう一度」→ Mission（Briefing を通らない）
  const { page, ctx, errors } = await openGame(browser, sv.base, 'mission=us_01&seed=1&hard', { viewport: VIEWPORTS[W], dpr: 2 });
  await run(page, 120);
  await page.evaluate(() => window.__hl.mission().endMission('returned'));
  await run(page, 5);
  let s = await state(page);
  check(s.result, `直行: Result ${JSON.stringify(s)}`);
  await run(page, 60);
  await press(page, AT.retry, Y, 5);
  s = await state(page);
  const again = await page.evaluate(() => { const m = window.__hl.mission(); return m && m.sortie ? { id: m.sortie.missionId, hard: m.sortie.hard } : null; });
  check(s.mission && !s.briefing && again && again.id === 'us_01' && again.hard === true, `直行: もう一度は Mission へ ${JSON.stringify(again)}`);
  check(errors.length === 0, `直行: 誤り ${errors.join(' / ')}`);
  await ctx.close();
}
await browser.close();
await sv.close();
for (const b of bad) console.log(`NG ${b}`);
console.log(`result-flow W ${W}: ${n - bad.length}/${n} ok`);
process.exit(bad.length > 0 ? 1 : 0);
