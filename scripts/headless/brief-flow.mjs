// 出撃準備の画面（v0.13.5）の流れの試し: 本当のマウスの押しで、任務の選択画面 → 出撃準備（一枚絵を描き直さない・動きの時計が続く・1 コマに作るテクスチャは 1 枚・約 1 秒で動きが終わる）→ 戻る →
// 出撃（二重に進まない・この画面と一枚絵のテクスチャを残さない）、装備の切り替え（動かさずに組み直す・海図を描き直さない・出撃に印・Title からのゆっくりした 2 度押しでは替わらない）、札の 2 度押し（絵の切り替わりの続き）、港内空襲の 2 択（選ぶまで出撃できない・1 回だけ・戻れない）、
// Result から来た時（一枚絵は後のコマで描いて浮かべる）を見る。最後に重さ（1 コマずつの JS と Canvas2D）を出す。
// 画面は iPhone 15 横（852 × 393・3 倍。W=1280 は SE）と同じ大きさ＝論理の座標と CSS の座標が違う所も通す。
// 実行: SITE=<site> [W=1560] node scripts/headless/brief-flow.mjs（落ちた項目があれば 1 で終わる）
import { BRIEF_FRAMES, BRIEF_READ, briefBlocks } from './brief-read.mjs';
import { chromium, openGame, serve, VIEWPORTS } from './lib.mjs';

const W = Number(process.env.W ?? 1560);
const sv = await serve(process.env.SITE);
const browser = await chromium.launch();
const bad = [];
let n = 0;
const check = (ok, what) => { n++; if (!ok) bad.push(what); };
const GEAR = { v: 1, points: 0, owned: ['fuel_tank', 'smoke_large', 'torp_mk13', 'torp_rack6', 'gun_37mm', 'gun_40mm', 'engine_tuned', 'radar_so'], off: [], mode: 'default', granted: true };
const open = (q, store) => openGame(browser, sv.base, q, { title: true, viewport: VIEWPORTS[W], dpr: 3, ...(store ? { init: `try { localStorage.setItem('night-hunters.store', ${JSON.stringify(JSON.stringify(store))}); } catch {}` } : {}) });
const run = (page, k) => page.evaluate((c) => { for (let i = 0; i < c; i++) window.__hl.frame(1000 / 60); }, k);
/** シーンの field のボタンの中心（CSS の座標。無ければ null） */
const spot = (page, scene, field) => page.evaluate(({ scene, field }) => {
  const s = window.__game.scene.getScene(scene);
  let b = s;
  for (const k of field.split('.')) b = b?.[k];
  if (!b?.rect) return null;
  const g = window.__game;
  window.__hl.render(); // カメラの行列は描く時に決まる（描かないと押した所が世界の座標に直らない）
  const r = g.canvas.getBoundingClientRect();
  const k = r.width / (g.scale.gameSize.width / s.cameras.main.zoom);
  return { x: r.left + b.rect.x * k, y: r.top + b.rect.y * k };
}, { scene, field });
/** シーンの field のボタンの中心を本当に押す（times 回続けて。その後 frames コマ進める） */
const click = async (page, scene, field, frames = 0, times = 1) => {
  const p = await spot(page, scene, field);
  if (!p) { bad.push(`ボタンが無い ${scene}.${field}`); return; }
  for (let i = 0; i < times; i++) await page.mouse.click(p.x, p.y);
  if (frames > 0) await run(page, frames);
};
const state = (page) => page.evaluate(() => {
  const g = window.__game;
  const on = (k) => g.scene.isActive(k);
  const b = g.scene.getScene('Briefing');
  const keys = g.textures.getTextureKeys();
  const marks = (re) => keys.filter((k) => re.test(k)).map((k) => (g.textures.get(k).__mark ? 1 : 0));
  return {
    at: ['Title', 'Briefing', 'Mission', 'Result'].filter(on).join('+'), hero: marks(/^tex-poster-hero-/), brief: marks(/^tex-brief-/), clock: b && on('Briefing') ? b.view.hero.clock : null,
    sortie: b && b.sortie ? { choice: b.sortie.choice, custom: b.sortie.custom ? b.sortie.custom.items.length : 0, seed: b.sortie.seed } : null, go: b && b.go ? b.go.enabled : null,
  };
});
/** 今あるテクスチャに印を付ける（描き直したら新しい物で印が無い） */
const mark = (page) => page.evaluate(() => { const t = window.__game.textures; for (const k of t.getTextureKeys()) if (/^tex-(poster-hero|brief)-/.test(k)) t.get(k).__mark = true; });
/** 1 コマずつ進め、コマごとの作ったテクスチャの数・一番薄い字の濃さ・ms */
const frames = (page, k) => page.evaluate((c) => {
  const g = window.__game;
  const out = [];
  for (let i = 0; i < c; i++) {
    const before = new Set(g.textures.getTextureKeys());
    const t0 = performance.now();
    window.__hl.frame(1000 / 60);
    const ms = performance.now() - t0;
    const s = g.scene.getScene('Briefing');
    const texts = g.scene.isActive('Briefing') ? s.children.list.filter((x) => x.type === 'Text' && x.visible) : [];
    out.push({ made: g.textures.getTextureKeys().filter((x) => !before.has(x)), low: texts.length ? Math.min(...texts.map((x) => x.alpha)) : -1, ms });
  }
  return out;
}, k);
const noErrors = (errors) => check(errors.length === 0, `誤り ${errors.join(' / ')}`);

{ // 任務の選択画面 → 出撃準備 → 戻る → 出撃
  const { page, ctx, errors } = await open('title&seed=3');
  await run(page, 40);
  await click(page, 'Title', 'rows.1', 60);
  await mark(page);
  const t0 = await page.evaluate(() => window.__game.scene.getScene('Title').hero.clock);
  await click(page, 'Title', 'cta');
  const f = await frames(page, BRIEF_FRAMES);
  let s = await state(page);
  check(s.at === 'Briefing' && s.hero.join('') === '11', `一枚絵を描き直さない: ${JSON.stringify(s)}`);
  check(Math.abs(s.clock - t0 - BRIEF_FRAMES / 60) < 0.1, `一枚絵の動きの時計が続く: ${t0.toFixed(2)} → ${s.clock.toFixed(2)}`);
  const made = f.map((x) => x.made.filter((k) => k.startsWith('tex-brief-')).length);
  check(Math.max(...made.slice(1)) <= 3 && made.reduce((a, b) => a + b, 0) >= 10, `テクスチャはコマに分けて作る: ${made.slice(0, 24).join(' ')}`);
  const done = f.findIndex((x, i) => x.low > 0.5 && f.slice(i).every((y) => y.low > 0.5));
  check(done > 20 && done <= 90, `動きは 1.5 秒の内に終わる: ${done} コマ`);
  check((await page.evaluate(briefBlocks, BRIEF_READ)).bad.length === 0, '入りの後の字の検査');
  await click(page, 'Briefing', 'back', 40);
  s = await state(page);
  check(s.at === 'Title' && s.hero.join('') === '11' && s.brief.length === 0, `戻ると同じ絵・この画面のテクスチャは残さない: ${JSON.stringify(s)}`);
  await click(page, 'Title', 'cta', 24); // 入りの途中（約 0.4 秒）で押せる
  await click(page, 'Briefing', 'go', 6, 2); // 2 度押し
  s = await state(page);
  check(s.at === 'Mission' && s.hero.length === 0 && s.brief.length === 0, `出撃で Mission・絵のテクスチャを残さない: ${JSON.stringify(s)}`);
  check((await page.evaluate(() => window.__game.registry.get('pendingSortie'))) === null, '保留の出撃を消す');
  noErrors(errors);
  await ctx.close();
}
{ // 装備の切り替え
  const { page, ctx, errors } = await open('title&seed=3&store=1&points=1000', GEAR);
  await run(page, 40);
  await click(page, 'Title', 'rows.1', 60);
  await click(page, 'Title', 'cta', BRIEF_FRAMES);
  await mark(page);
  const a = await state(page);
  await click(page, 'Briefing', 'loadoutBtn');
  const f = await frames(page, 3);
  let s = await state(page);
  check(s.at === 'Briefing' && a.sortie.custom === 0 && s.sortie.custom > 0 && s.sortie.seed === a.sortie.seed, `装備の切り替えで同じ夜のカスタム: ${JSON.stringify([a.sortie, s.sortie])}`);
  check(f[f.length - 1].low > 0.5, `切り替えでは入りの動きを繰り返さない: ${f.map((x) => x.low.toFixed(2)).join(' ')}`);
  check(s.hero.join('') === '11', `切り替えで一枚絵を描き直さない: ${s.hero.join('')}`);
  await run(page, 30);
  await click(page, 'Briefing', 'loadoutBtn', 30);
  s = await state(page);
  check(s.sortie.custom === 0, 'もう一度でデフォルト');
  // Title の「出撃準備」と「装備」は同じ所: ゆっくりした 2 度押し（間 1/3 秒・1/2 秒）でも装備は替わらず、保存も変わらない
  const mode = () => page.evaluate(() => JSON.parse(localStorage.getItem('night-hunters.store')).mode);
  for (const gap of [20, 30]) {
    await click(page, 'Briefing', 'back', 40);
    const at = await spot(page, 'Title', 'cta');
    await page.mouse.click(at.x, at.y);
    await run(page, gap);
    await page.mouse.click(at.x, at.y);
    await run(page, 30);
    s = await state(page);
    check(s.at === 'Briefing' && s.sortie.custom === 0 && (await mode()) === 'default', `${gap} コマ後の 2 度目の押しで装備が替わらない: ${JSON.stringify([s.at, s.sortie, await mode()])}`);
  }
  await run(page, 40);
  await click(page, 'Briefing', 'loadoutBtn', 30);
  check((await state(page)).sortie.custom > 0, 'その後は押せる');
  noErrors(errors);
  await ctx.close();
}
{ // 札の 2 度押し（絵が切り替わる途中・描いている途中）で出撃準備へ: 下の絵の上で切り替わりが続き、終われば下の絵を消す
  const { page, ctx, errors } = await open('title&seed=3&unlock');
  await run(page, 40);
  const hero = (scene, path) => page.evaluate(({ scene, path }) => {
    const h = path.split('.').reduce((o, k) => o[k], window.__game.scene.getScene(scene));
    const [f, b] = [h.layers[h.front], h.layers[1 - h.front]];
    const ids = [...new Set(window.__game.textures.getTextureKeys().filter((k) => /^tex-poster-hero-/.test(k)).map((k) => k.split('-')[3]))];
    return { front: f.id, a: f.a, back: b.base.visible ? b.id : '', ids };
  }, { scene, path });
  for (const [row, wait, what] of [[4, 13, '切り替わる途中'], [2, 3, '描いている途中']]) {
    await click(page, 'Title', `rows.${row}`, wait);
    const a = await hero('Title', 'hero');
    await click(page, 'Title', `rows.${row}`);
    await run(page, 1);
    const b = await hero('Briefing', 'view.hero');
    const under = what === '描いている途中' ? a.front : a.back;
    check(under !== '' && (b.front === under || b.back === under), `${what}: 下の絵が続く ${JSON.stringify([a, b])}`);
    check(what === '描いている途中' || (b.front === a.front && b.a >= a.a && b.a < a.a + 0.2), `${what}: 濃さが飛ばない ${a.a.toFixed(2)} → ${b.a.toFixed(2)}`);
    await run(page, BRIEF_FRAMES);
    const c = await hero('Briefing', 'view.hero');
    check(c.a === 1 && c.back === '' && c.ids.length === 1 && c.ids[0] === c.front && c.front !== under, `${what}: 終われば今の絵だけ ${JSON.stringify(c)}`);
    await click(page, 'Briefing', 'back', 40);
  }
  noErrors(errors);
  await ctx.close();
}
{ // 出撃前の港内空襲の 2 択（今の data ではどの任務にも無い。registry の写しに足す＝screens-ab の poke harbor と同じ）
  const { page, ctx, errors } = await open('title&seed=3&raid=hit');
  await run(page, 40);
  await page.evaluate(() => { for (const m of window.__game.registry.get('gameData').missionsSeed.missions) m.v0_1_prototype?.hazards?.push('harbor_fire_explosion'); });
  await click(page, 'Title', 'cta', 40);
  let s = await state(page);
  check(s.go === false && s.sortie.choice === 0, `選ぶまで出撃は押せない: ${JSON.stringify(s)}`);
  await click(page, 'Briefing', 'go', 4);
  check((await state(page)).at === 'Briefing', '押しても進まない');
  await click(page, 'Briefing', 'options.1', 4);
  s = await state(page);
  check(s.sortie.choice === 2 && s.go === true, `「残る」を選ぶと出撃できる: ${JSON.stringify(s)}`);
  await click(page, 'Briefing', 'options.0', 4);
  check((await state(page)).sortie.choice === 2, '選び直せない');
  await click(page, 'Briefing', 'back', 4);
  check((await state(page)).at === 'Briefing', '選んだ後は戻れない');
  check((await page.evaluate(briefBlocks, BRIEF_READ)).bad.length === 0, '選んだ後の字の検査');
  await click(page, 'Briefing', 'go', 6);
  check((await state(page)).at === 'Mission', '出撃');
  noErrors(errors);
  await ctx.close();
}
{ // 一枚絵が無い所（Result の「もう一度」など）から: 初めのコマで描かず、後のコマで描いて浮かべる
  const { page, ctx, errors } = await open('title&seed=3');
  await run(page, 40);
  await page.evaluate(() => { const g = window.__game; g.scene.getScene('Title').scene.start('Briefing', { missionId: 'us_04', seed: 1, hard: false, historical: false }); });
  const f = await frames(page, BRIEF_FRAMES);
  const first = f[0].made.filter((k) => k.startsWith('tex-poster-hero-')).length;
  const s = await state(page);
  check(first === 0 && s.hero.length === 2, `一枚絵は後のコマで描く: 初めのコマ ${first}・終わり ${s.hero.length}`);
  check(await page.evaluate(() => { const h = window.__game.scene.getScene('Briefing').view.hero; return !h.painting && h.layers[h.front].a === 1; }), '描けた一枚絵は濃くなる');
  noErrors(errors);
  await ctx.close();
}
{ // 重さ
  const { page, ctx } = await open('title&unlock&seed=3');
  await run(page, 40);
  const rows = [];
  for (const i of [0, 2, 4]) {
    await page.evaluate((k) => window.__game.scene.getScene('Title').select(k), i);
    await run(page, 120);
    await click(page, 'Title', 'cta');
    const f = await frames(page, 200);
    const ms = f.map((x) => x.ms);
    const idle = ms.slice(120).sort((x, y) => x - y);
    rows.push({ 初めのコマ: Math.round(ms[0]), 後のコマの最大: Math.round(Math.max(...ms.slice(1))), ふだん: idle[40].toFixed(2) });
    await click(page, 'Briefing', 'back', 40);
  }
  console.log('重さ ms', JSON.stringify(rows));
  await ctx.close();
}
await browser.close();
await sv.close();
for (const b of bad) console.log('×', b);
console.log(`確かめ ${n}・落ちた ${bad.length}`);
process.exit(bad.length ? 1 : 0);
