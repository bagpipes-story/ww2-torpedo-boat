// 殴り込みモード（v0.10.1 S1b）の通しの試し（ヘッドレス。lib.mjs の偽の時計）: ?debug&raidopen&raidown=4,2&seed=1 で開き、Title の「殴り込み」→ 編成の画面（方針と隊の数をボタンで替える）
// → 出撃 → 一時停止で全体方針を替える → 再開 → 決着 → 結果の板（面の進みの行・3 つのボタン）→ 勝てば「次の面へ」（2 面）・負ければ「編成へ」→ 編成の画面の面の札 → 一時停止の「出撃をやめる」の行き先。
// ボタンは MenuButton の四角に pointerdown・pointerup を送って押す（押せるようになるまで少し回してから）。面の進みは ?debug の写し（保存しない）。
// 実行: SITE=<VITE_BASE=/ww2-torpedo-boat/ でビルドした site> [SHOTDIR=<dir>] [W=1560|1280] [SEED=1] node scripts/headless/raid-flow.mjs（終了コード 1 は失敗あり。SEED=1 は負ける夜・SEED=28 は勝つ夜＝両方の道（v0.13.1 IP7-2c まではここに 19 と書いていた）。v0.10.3 の装備込みの較正の後は装備なしの 3 隊の 1 面が厳しく、SEED 1〜18 はみな負け。v0.10.2 までの勝つ夜は 3・17。v0.10.3 IP1 の較正の後も SEED 1〜30 の勝つ夜は 19・21・28・v0.10.3 IP3〔駆逐艦は主砲 2〜3 発で沈み・砲は護衛を撃つ〕の後は 19・28＝模擬の見積もり。v0.13.1 IP7-2c に本当のヘッドレスで SEED 1〜40 を回した: 勝つ夜は 7・14・21・22・28・32 で、19 は負け＝IP7-2 の前のビルド 0cf6cbe でも同じ並び。勝つ道は SEED=28）
import { mkdirSync, writeFileSync } from 'node:fs';
import { FRAME_MS, chromium, openGame, serve } from './lib.mjs';

const site = process.env.SITE;
if (!site) throw new Error('SITE=<site> が要る');
const shotDir = process.env.SHOTDIR ?? '';
const VIEW = { width: Number(process.env.W ?? 1560), height: 720 };
let failed = 0;
const check = (ok, msg) => {
  console.log(`${ok ? '✓' : '✗'} ${msg}`);
  if (!ok) failed++;
};

/** ページの中の道具: 文字のボタンを押す・回す・文を読む */
function tools() {
  window.__flow = {
    /** シーンの文（見えている Text） */
    texts(key) {
      const sc = window.__game.scene.getScene(key);
      return sc ? sc.children.list.filter((o) => o.type === 'Text' && o.visible).map((o) => o.text) : [];
    },
    /** シーン key の、題が text のボタン（MenuButton の四角）を押す。yMin・yMax で同じ字（◀ など）を見分ける。押せたら true */
    tap(key, text, yMin = -1e9, yMax = 1e9) {
      const sc = window.__game.scene.getScene(key);
      if (!sc) return false;
      const t = sc.children.list.find((o) => o.type === 'Text' && o.text === text && o.y >= yMin && o.y <= yMax);
      if (!t) return false;
      const r = sc.children.list.find((o) => o.type === 'Rectangle' && o.input && o.input.enabled && Math.abs(o.x - t.x) <= o.width / 2 + 1 && Math.abs(o.y - t.y) <= o.height / 2 + 1);
      if (!r) return false;
      const ptr = { id: 91, wasCanceled: false };
      r.emit('pointerdown', ptr);
      r.emit('pointerup', ptr);
      return true;
    },
    run(n, ms) {
      for (let i = 0; i < n; i++) window.__hl.frame(ms);
    },
  };
}

const sv = await serve(site);
const browser = await chromium.launch();
const out = {};
const shots = [];
async function shot(page, name) {
  if (!shotDir) return;
  await page.evaluate(() => window.__hl.render());
  const file = `${shotDir}/flow-${name}-w${VIEW.width}.png`;
  await page.screenshot({ path: file });
  shots.push(file);
}
if (shotDir) mkdirSync(shotDir, { recursive: true });
try {
  const { page, ctx, errors } = await openGame(browser, sv.base, `raidopen&raidown=4,2&seed=${Number(process.env.SEED ?? 1)}`, { title: true, viewport: VIEW, init: tools });
  const F = FRAME_MS;

  // 1) Title: 左上に「殴り込み」（ストアが無い端末なのでストアの場所）・2 行目は届いた面
  const t1 = await page.evaluate((f) => {
    for (let i = 0; i < 60 && !window.__hl.active('Title'); i++) window.__hl.frame(0);
    window.__flow.run(40, f);
    return { title: window.__hl.active('Title'), texts: window.__flow.texts('Title') };
  }, F);
  check(t1.title && t1.texts.includes('殴り込み') && t1.texts.includes('届いた面 1 面'), 'Title: 左上に「殴り込み」・届いた面 1 面');
  await shot(page, 'title');

  // 2) 編成の画面: 初めは手持ちの全部（4 隊・駆逐艦 2）・自動。包囲連携を選び、隊を 1 つ減らす
  const m1 = await page.evaluate((f) => {
    const tapped = window.__flow.tap('Title', '殴り込み');
    window.__flow.run(40, f);
    const menu = window.__hl.active('RaidMenu');
    const before = window.__flow.texts('RaidMenu');
    const tapEnv = window.__flow.tap('RaidMenu', '包囲連携');
    const tapLess = window.__flow.tap('RaidMenu', '−');
    window.__flow.run(2, f);
    return { tapped, menu, before, tapEnv, tapLess, after: window.__flow.texts('RaidMenu') };
  }, F);
  check(m1.tapped && m1.menu, '「殴り込み」→ 編成の画面');
  // v0.13.1 S1 から駆逐艦の数の札「駆逐艦 2 隻」は無く、ドックの入り切り（題は艦の級「駆逐艦」）が手持ちの 2 つ（IP7-2c で直した。0cf6cbe でもこの ✗ が出ていた）
  check(['殴り込み 1 面', '前衛の艦隊', '未勝利', '魚雷艇 4 隊（12 隻）', '友軍艦 2 隻'].every((s) => m1.before.includes(s)) && m1.before.filter((s) => s === '駆逐艦').length === 2, `編成の画面の初め: 1 面・手持ちの全部（${m1.before.filter((s) => /面|隊|駆逐艦/.test(s)).join(' / ')}）`);
  check(m1.before.some((s) => s.startsWith('状況で選ぶ')), '初めの方針は自動（説明の文）');
  check(m1.tapEnv && m1.tapLess && m1.after.includes('魚雷艇 3 隊（9 隻） ・ 手持ち 4 隊') && m1.after.some((s) => s.startsWith('隊が左右へ分かれて旗艦の両側へ回り込み')), '包囲連携を選び隊を 3 つに（説明と札が替わる）');
  await shot(page, 'menu');

  // 3) 出撃: 選んだ値で戦闘（全体方針 包囲連携・3 隊・駆逐艦 2）
  const s1 = await page.evaluate((f) => {
    const tapped = window.__flow.tap('RaidMenu', '出撃');
    for (let i = 0; i < 60 && !(window.__hl.battle() && window.__hl.active('RaidHud')); i++) window.__hl.frame(0);
    const b = window.__hl.battle();
    window.__flow.run(60 * 5, f);
    return { tapped, raid: !!b, doctrine: b ? b.w.doctrine : -1, squads: b ? b.w.squads.length : 0, allies: b ? b.w.allies.length : 0, stage: b ? b.w.setup.stage.n : 0 };
  }, F);
  check(s1.tapped && s1.raid && s1.doctrine === 2 && s1.squads === 3 && s1.allies === 2 && s1.stage === 1, `出撃: 1 面・包囲連携・3 隊・駆逐艦 2（${JSON.stringify(s1)}）`);

  // 4) 一時停止で全体方針を替える（強襲）→ 再開 → 出来事の行と上の行
  const p1 = await page.evaluate((f) => {
    window.__game.scene.getScene('RaidHud').pause.open();
    window.__flow.run(40, f);
    const paused = window.__hl.active('Pause');
    const texts = window.__flow.texts('Pause');
    const tapped = window.__flow.tap('Pause', '強襲');
    const b = window.__hl.battle();
    const doctrine = b.w.doctrine;
    return { paused, texts, tapped, doctrine };
  }, F);
  check(p1.paused && p1.texts.includes('全体方針を替えると、まだ寄り始めていない隊から替わる') && ['強襲', '陽動＋奇襲', '包囲連携', '波状攻撃', '自動'].every((s) => p1.texts.includes(s)), '一時停止: 全体方針の段（5 つ）');
  check(p1.tapped && p1.doctrine === 0, '一時停止で「強襲」→ 全体方針が強襲に');
  check(p1.texts.includes('1 秒長押しで編成へ'), '一時停止の左下は「出撃をやめる」（1 秒長押しで編成へ）');
  await shot(page, 'pause');
  const r1 = await page.evaluate((f) => {
    window.__game.scene.getScene('Pause').leave(false);
    window.__flow.run(30, f);
    return { resumed: window.__hl.active('Raid') && !window.__hl.active('Pause'), hud: window.__flow.texts('RaidHud') };
  }, F);
  check(r1.resumed && r1.hud.includes('方針を強襲に替えた（寄る前の隊から）'), `再開: 上の行に出来事（${r1.hud.filter((s) => /方針/.test(s)).join(' / ')}）`);

  // 5) 決着まで → 結果の板（面の進みの行・3 つのボタン）
  const e1 = await page.evaluate((f) => {
    const b = window.__hl.battle();
    for (let i = 0; i < 60 * 60 * 12 && b.w.end === 0; i++) window.__hl.frame(f);
    window.__flow.run(60 * 3.5, f); // 結果の画面は決着の 2.5 秒後・ボタンはその 0.7 秒後から効く（v0.13.20）
    return { end: b.w.end, note: b.endNote, texts: [...window.__flow.texts('RaidHud'), ...window.__game.scene.getScene('RaidHud').endPanel.lines] };
  }, F);
  const won = e1.end === 1;
  check(e1.end !== 0 && e1.note !== null && e1.note.memory === true, `決着（end ${e1.end}）・面の進みを記録（写し）`);
  check(['編成へ', 'もう一度', '次の面へ'].every((s) => e1.texts.includes(s)), '結果の板: 編成へ・もう一度・次の面へ');
  check(e1.texts.includes(won ? '2 面が開いた ・ 試し（保存しない）' : '届いた面 1 面（もう一度挑める） ・ 試し（保存しない）'), `結果の板の面の進みの行（${won ? '勝ち' : '負け'}）`);
  await shot(page, 'result');

  // 6) 勝てば「次の面へ」（2 面・同じ方針と編成）・負ければ押せない
  const n1 = await page.evaluate((f) => {
    const first = window.__hl.battle();
    const tapped = window.__flow.tap('RaidHud', '次の面へ');
    for (let i = 0; i < 10; i++) window.__hl.frame(f);
    const b = window.__hl.battle();
    return { tapped, fresh: b !== first, stage: b.w.setup.stage.n, doctrine: b.w.doctrine, squads: b.w.squads.length, seedSame: b.w.seed === first.w.seed };
  }, F);
  if (won) check(n1.tapped && n1.fresh && n1.stage === 2 && n1.doctrine === 0 && n1.squads === 3, `次の面へ: 2 面・強襲・3 隊（${JSON.stringify(n1)}）`);
  else check(!n1.fresh, '負けた夜の「次の面へ」は押せない');

  // 6b) 負けた夜: 決着の後は一時停止が開かない（v0.13.20）→「もう一度」で新しい夜へ
  if (!won) {
    const g1 = await page.evaluate((f) => {
      window.__game.scene.getScene('RaidHud').pause.open();
      window.__flow.run(5, f);
      const opened = window.__hl.active('Pause');
      const first = window.__hl.battle();
      const tapped = window.__flow.tap('RaidHud', 'もう一度');
      for (let i = 0; i < 10; i++) window.__hl.frame(f);
      return { opened, tapped, fresh: window.__hl.battle() !== first };
    }, F);
    check(!g1.opened && g1.tapped && g1.fresh, `決着の後は一時停止が開かない・「もう一度」で新しい夜（${JSON.stringify(g1)}）`);
  }
  // 7) 一時停止の「出撃をやめる」→ 編成の画面（勝っていれば 1 面の札は「勝利」・▶ で 2 面へ）
  const q1 = await page.evaluate((f) => {
    window.__game.scene.getScene('RaidHud').pause.open();
    window.__flow.run(30, f);
    window.__game.scene.getScene('Pause').leave(true);
    window.__flow.run(40, f);
    const menu = window.__hl.active('RaidMenu') && !window.__hl.active('Raid') && !window.__hl.active('RaidHud');
    const before = window.__flow.texts('RaidMenu');
    const next = window.__flow.tap('RaidMenu', '▶');
    window.__flow.run(2, f);
    return { menu, before, next, after: window.__flow.texts('RaidMenu') };
  }, F);
  check(q1.menu, '一時停止の「出撃をやめる」→ 編成の画面（Raid と RaidHud は止まる）');
  if (won) {
    check(q1.before.includes('勝利'), `編成の画面: 勝った面は「勝利」（${q1.before.filter((s) => /面/.test(s)).join(' / ')}）`);
    check(q1.after.includes('殴り込み 2 面') && q1.after.includes('厚い護衛') && q1.after.includes('未勝利'), '▶ で 2 面（未勝利）へ');
  }
  await shot(page, 'menu-after');

  // 8) 編成の画面の「← タイトルへ」→ Title の「届いた面」
  const b1 = await page.evaluate((f) => {
    const tapped = window.__flow.tap('RaidMenu', '← タイトルへ');
    window.__flow.run(40, f);
    return { tapped, title: window.__hl.active('Title'), texts: window.__flow.texts('Title') };
  }, F);
  check(b1.tapped && b1.title && b1.texts.includes(won ? '届いた面 2 面' : '届いた面 1 面'), `← タイトルへ: Title（${b1.texts.find((s) => s.startsWith('届いた面'))}）`);
  check(errors.length === 0, `ページのエラー 0（${errors.length}）${errors.slice(0, 3).join(' | ')}`);
  out.flow = { t1, m1, s1, p1, r1, e1, n1, q1, b1, errors, won };
  await ctx.close();
} finally {
  await browser.close();
  await sv.close();
}
if (shotDir) writeFileSync(`${shotDir}/raid-flow.json`, JSON.stringify({ ...out, shots }, null, 1));
console.log(failed === 0 ? 'raid-flow: すべて ✓' : `raid-flow: ✗ ${failed} 件`);
if (failed > 0) process.exitCode = 1;
