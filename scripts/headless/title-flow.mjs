// 任務の選択画面（v0.13.3）の流れの試し: 本当のマウスの押しと払いで、札を選ぶ → もう一度押すと出撃準備・「出撃準備」・戻ると同じ任務・払うと前後の任務・端では動かない・
// 鍵のかかったタブは押せない・難易度で達成の条件の文が替わる・達成すると次の任務へ進む・Title を出る時は選んだ任務の大きい絵だけを出撃準備へ渡す（v0.13.5。brief-flow.mjs がその先を見る）。最後に重さ（開く・選ぶ・1 コマ）。
// 画面は iPhone 15 横（852 × 393・3 倍。W=1280 は SE）と同じ大きさ＝論理の座標と CSS の座標が違う所も通す。
// 実行: SITE=<site> [W=1560] node scripts/headless/title-flow.mjs（落ちた項目があれば 1 で終わる）
import { chromium, openGame, serve, VIEWPORTS } from './lib.mjs';

const W = Number(process.env.W ?? 1560);
const sv = await serve(process.env.SITE);
const browser = await chromium.launch();
const bad = [];
let n = 0;
const check = (ok, what) => { n++; if (!ok) bad.push(what); };
const VP = VIEWPORTS[W];
const open = (q) => openGame(browser, sv.base, q, { title: true, viewport: VP, deviceScaleFactor: 2 });
/** 論理の座標 → CSS px */
const css = (page, x, y) => page.evaluate(({ x, y }) => { const g = window.__game; const r = g.canvas.getBoundingClientRect(); const k = r.width / (g.scale.gameSize.width / g.scene.getScene('Title').cameras.main.zoom); return { x: r.left + x * k, y: r.top + y * k }; }, { x, y });
const run = (page, k = 30) => page.evaluate((c) => { for (let i = 0; i < c; i++) window.__hl.frame(1000 / 60); window.__hl.render(); }, k);
const state = (page) => page.evaluate(() => {
  const g = window.__game; const t = g.scene.getScene('Title'); const on = (k) => g.scene.isActive(k);
  return {
    title: on('Title'), briefing: on('Briefing'), index: t.index, camp: t.campaignId, hero: t.hero ? t.hero.layers[t.hero.front].id : null, brief: on('Briefing') ? (g.registry.get('pendingSortie') || {}).missionId : null,
    cond: t.info ? t.info.cond.text : '', heroTex: g.textures.getTextureKeys().filter((k) => k.startsWith('tex-poster-hero-')).length, cardTex: g.textures.getTextureKeys().filter((k) => k.startsWith('tex-poster-card-')).length,
  };
});
/** field（this.rows.2 など）のボタンの中心を本当に押す */
const click = async (page, field) => {
  const p = await page.evaluate((f) => { let b = window.__game.scene.getScene('Title'); for (const k of f.split('.')) b = b?.[k]; const r = b?.rect; return r ? { x: r.x, y: r.y } : null; }, field);
  if (!p) { bad.push(`ボタンが無い ${field}`); return; }
  const c = await css(page, p.x, p.y);
  await page.mouse.click(c.x, c.y);
  await run(page, 40);
};
const swipe = async (page, x0, x1) => { const a = await css(page, x0, 300); const b = await css(page, x1, 306); await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 4 }); await page.mouse.up(); await run(page, 30); };
const back = async (page) => { await page.evaluate(() => window.__game.scene.getScene('Briefing').scene.start('Title')); await run(page, 40); };

{
  const { page, ctx, errors } = await open('title&seed=3');
  await run(page, 40);
  let s = await state(page);
  check(s.index === 0 && s.hero === 'us_01', `新しい端末は先頭の任務: ${JSON.stringify(s)}`);
  await click(page, 'rows.2');
  s = await state(page);
  check(s.title && !s.briefing && s.index === 2 && s.hero === 'us_03', `札を 1 回押すと選ぶだけ: ${JSON.stringify(s)}`);
  await click(page, 'rows.2');
  s = await state(page);
  check(s.briefing && s.brief === 'us_03', `選んでいる札をもう一度で出撃準備: ${JSON.stringify(s)}`);
  check(s.heroTex === 2 && s.cardTex === 7, `出撃準備へは選んだ任務の大きい絵だけを渡し（v0.13.5。描き直さない）、札の絵は残す: ${s.heroTex}・${s.cardTex}`);
  await back(page);
  s = await state(page);
  check(s.title && s.index === 2, `戻ると同じ任務: ${JSON.stringify(s)}`);
  await swipe(page, W * 0.7, W * 0.55);
  s = await state(page);
  check(s.index === 3 && s.hero === 'us_04', `左へ払うと次: ${JSON.stringify(s)}`);
  await swipe(page, W * 0.55, W * 0.7);
  await swipe(page, W * 0.55, W * 0.7);
  await swipe(page, W * 0.55, W * 0.7);
  await swipe(page, W * 0.55, W * 0.7);
  s = await state(page);
  check(s.index === 0 && s.title, `右へ払うと前・端で止まる: ${JSON.stringify(s)}`);
  await swipe(page, W * 0.6, W * 0.6 - 30);
  check((await state(page)).index === 0, '短い払いでは替わらない');
  // 続けて素早く選んでも、下の絵は濃いまま（重なりの途中で透けない）
  const quick = await page.evaluate(() => { const t = window.__game.scene.getScene('Title'); const go = (n) => { for (let i = 0; i < n; i++) window.__hl.frame(1000 / 60); }; t.select(1); go(10); t.select(3); go(2); t.select(2); go(8); const h = t.hero; const back = h.layers[1 - h.front]; const a = back.base.alpha; for (let i = 0; i < 30; i++) window.__hl.frame(1000 / 60); const r = { back: a, front: h.layers[h.front].base.alpha, id: h.layers[h.front].id }; t.select(0); return r; });
  check(quick.back === 1 && quick.front === 1 && quick.id === 'us_03', `素早く選んだ時の重なり: ${JSON.stringify(quick)}`);
  await run(page, 30);
  await click(page, 'tabs.1');
  s = await state(page);
  check(s.camp === 'us_pt', `鍵のかかったタブは押せない: ${s.camp}`);
  await click(page, 'cta');
  s = await state(page);
  check(s.briefing && s.brief === 'us_01', `「出撃準備」で Briefing: ${JSON.stringify(s)}`);
  check(errors.length === 0, `誤り ${errors.join(' / ')}`);
  await ctx.close();
}
{
  const { page, ctx, errors } = await open('title&unlock&seed=3&achieved=us_01');
  await run(page, 40);
  let s = await state(page);
  check(s.index === 1, `達成済みの次のまだの任務から: ${s.index}`);
  // 出撃の前はまだ・戻った時は達成 → 次のまだの任務へ
  await page.evaluate(() => { const g = window.__game; g.registry.set('titlePick.us_pt', { id: 'us_01', achieved: false }); g.scene.getScene('Title').scene.restart(); });
  await run(page, 40);
  s = await state(page);
  check(s.index === 1, `新しく達成した任務から戻ると次へ: ${s.index}`);
  await page.evaluate(() => { const g = window.__game; g.registry.set('titlePick.us_pt', { id: 'us_01', achieved: true }); g.scene.getScene('Title').scene.restart(); });
  await run(page, 40);
  check((await state(page)).index === 0, '前から達成していた任務を選んでいたらそのまま');
  await click(page, 'tabs.1');
  s = await state(page);
  check(s.camp === 'jp_hard' && s.index === 0 && s.hero === 'jp_01', `日本のタブ: ${JSON.stringify(s)}`);
  const cond = s.cond;
  await click(page, 'diff');
  s = await state(page);
  check(s.cond !== cond && s.cond.length > 0, `難易度で達成の条件が替わる（jp_01）: ${cond} → ${s.cond}`);
  await click(page, 'diff');
  check((await state(page)).cond === cond, '難易度を戻すと条件も戻る');
  await click(page, 'tabs.1');
  check((await state(page)).camp === 'jp_hard', '選んでいるタブを押しても作り直さない');
  // 重さ: 開く・選ぶ（初めての絵）・ふだんの 1 コマ
  const cost = await page.evaluate(() => {
    const g = window.__game; const t = g.scene.getScene('Title'); const hl = window.__hl; const time = (f) => { const a = performance.now(); f(); return performance.now() - a; };
    const tap = []; const paint = [];
    for (const i of [1, 2, 3, 4, 5]) { tap.push(time(() => t.select(i))); let m = 0; for (let k = 0; k < 8; k++) m = Math.max(m, time(() => { hl.frame(1000 / 60); hl.render(); })); paint.push(m); for (let k = 0; k < 30; k++) hl.frame(1000 / 60); }
    const idle = []; for (let i = 0; i < 200; i++) idle.push(time(() => hl.frame(1000 / 60)));
    idle.sort((a, b) => a - b);
    return { 押した瞬間: tap.map((x) => Math.round(x)), 描くコマの最大: paint.map((x) => Math.round(x)), idleMedian: idle[100].toFixed(2), idleMax: idle[199].toFixed(2) };
  });
  console.log('重さ ms', JSON.stringify(cost));
  check(errors.length === 0, `誤り ${errors.join(' / ')}`);
  await ctx.close();
}
await browser.close();
await sv.close();
for (const b of bad) console.log('×', b);
console.log(`確かめ ${n}・落ちた ${bad.length}`);
process.exit(bad.length ? 1 : 0);
