// 殴り込みの味方の通しの試し（v0.10.2。ヘッドレス。lib.mjs の偽の時計）: ?debug&raidopen&store=1&points=40000 で開き（IP1 の値段＝第 2 隊 7,500・第 3 隊と駆逐艦 1 番艦 12,500）、Title の「殴り込み」→ 編成の画面（手持ち 1 隊・駆逐艦 0・
// 「味方を足す」）→ ストアの「殴り込み」のタブ（左上。右上「← 編成」）で第 2 隊・第 3 隊・駆逐艦 1 番艦を交換（2 回押し）→ 艇の装備のタブへ切り替えて戻る →「← 編成」→ 手持ち 3 隊・駆逐艦 1
// （初めての出撃は手持ちの全部）→ 出撃 → 決着 → 結果の板のストアの行「ストア +N（計 T 点）」（N は命中・撃沈した護衛・勝ちから。「試し（保存しない）」は面の進みの行に 1 回）→「編成へ」の財布 →
// 「← タイトルへ」→ Title の「ストア」は艇の装備のタブ・右上「← 任務一覧」で開く（来る所が {} を渡す）。財布と面の進みは写し（localStorage は書かない）。
// v0.10.3: 点は 50,000 で開き、駆逐艦 1 番艦の後に補強「駆逐艦の遠い雷撃」（10,000）も交換 → 編成の見出しに「補強: 遠い雷撃」・夜の味方の駆逐艦の撃つ距離 4,500 m（船体は 300 のまま）。
// v0.10.3 IP1: 補強の名は「駆逐艦の遠距離雷撃」（照らされた時だけ 3,800 m）・味方のタブの札は種類ごとに次の品 1 枚（第 2 隊 → 第 3 隊 → 第 4 隊と同じ所で替わる・隊は第 8 隊まで）。
//   艇の装備のタブで機関の整備（6,000）を交換して装着 → 編成の画面の左下「装備: カスタム」・夜の艇は 41 kt・HUD の左上「［カスタム］」。
// v0.13.1 IP4-1（ユーザーの要望「特定のドッグを選択中に左側の駆逐艦〜水上機母艦までのボタンのうち、購入済みの艦種を選んだ場合はその艦種にチェンジできるように」）: 別のページで
//   ドックの艦の入れ替え（docksFlow。点は localStorage に置く＝本当の保存。日本語と英語）: 第 1 ドックを配備 → 軽巡 → 重巡へ改装 → 第 1 ドックを選んで駆逐艦のタブ＝主ボタン「駆逐艦にする」
//   → 押すと第 1 ドックは駆逐艦（読み直しても）→ 編成の画面の第 1 ドックは駆逐艦・出撃の段は 0 → 重巡のタブで戻す → 戦艦のタブ（まだ）は強化の行を選ぶ。PART=docks で docksFlow だけ
//   （前の通しの試しはドックの前の画面の文を見る＝S1 から合わない）。
// 実行: SITE=<VITE_BASE=/ww2-torpedo-boat/ でビルドした site> [SHOTDIR=<dir>] [W=1560|1280] [SEED=17] [PART=docks] node scripts/headless/raid-store-flow.mjs（終了コード 1 は失敗あり）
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

/** ページの中の道具（raid-flow と同じ）: 文字のボタンを押す・回す・文を読む */
function tools() {
  window.__flow = {
    texts(key) {
      const sc = window.__game.scene.getScene(key);
      return sc ? sc.children.list.filter((o) => o.type === 'Text' && o.visible).map((o) => o.text) : [];
    },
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
    /** scene の物の道（'docks.0.btn' など）の MenuButton を押す（en-sweep の tapField と同じ） */
    tapf(key, field) {
      let b = window.__game.scene.getScene(key);
      for (const p of field.split('.')) b = b ? b[/^\d+$/.test(p) ? Number(p) : p] : undefined;
      const rect = b && b.rect;
      if (!rect || b.armed === false) return false;
      const ptr = { id: 92, wasCanceled: false };
      rect.emit('pointerdown', ptr);
      rect.emit('pointerup', ptr);
      return true;
    },
    /** 名の付いた Text の字 */
    named(key, name) {
      const o = window.__game.scene.getScene(key)?.children.getByName(name);
      return o ? o.text : null;
    },
    /** 品の札を選んで主ボタンを 2 回押す（交換）。押す間にボタンが押せるようになるまで回す */
    buy(name, ms) {
      const picked = this.tap('Store', name);
      this.run(2, ms);
      const first = this.tap('Store', '交換する');
      this.run(2, ms);
      const second = this.tap('Store', '本当に交換');
      this.run(30, ms);
      return picked && first && second;
    },
  };
}

const PART = process.env.PART ?? '';
const sv = await serve(site);
const browser = await chromium.launch();
const out = {};
const shots = [];
async function shot(page, name) {
  if (!shotDir) return;
  await page.evaluate(() => window.__hl.render());
  const file = `${shotDir}/store-flow-${name}-w${VIEW.width}.png`;
  await page.screenshot({ path: file });
  shots.push(file);
}
if (shotDir) mkdirSync(shotDir, { recursive: true });
try {
  if (PART !== 'docks') await mainFlow();
  for (const lang of ['ja', 'en']) await docksFlow(lang);
} finally {
  await browser.close();
  await sv.close();
}

async function mainFlow() {
  const { page, ctx, errors } = await openGame(browser, sv.base, `raidopen&store=1&points=50000&seed=${Number(process.env.SEED ?? 17)}`, { title: true, viewport: VIEW, init: tools });
  const F = FRAME_MS;

  // 1) Title → 編成の画面: 手持ち 1 隊・駆逐艦 0・「味方を足す」（2 行目は財布）
  const m1 = await page.evaluate((f) => {
    for (let i = 0; i < 60 && !window.__hl.active('Title'); i++) window.__hl.frame(0);
    window.__flow.run(40, f);
    const title = window.__flow.texts('Title');
    const tapped = window.__flow.tap('Title', '殴り込み');
    window.__flow.run(40, f);
    return { title, tapped, menu: window.__hl.active('RaidMenu'), texts: window.__flow.texts('RaidMenu') };
  }, F);
  check(m1.title.includes('ストア') && m1.title.includes('殴り込み'), 'Title: 左上に「ストア」と「殴り込み」');
  check(m1.tapped && m1.menu && ['編成（手持ち: 隊 1・駆逐艦 0 隻）', '1 隊（3 隻）', '駆逐艦 0 隻', '味方を足す', '所持 50,000 点'].every((s) => m1.texts.includes(s)) && !m1.texts.includes('装備: カスタム'), '編成の画面: 手持ち 1 隊・駆逐艦 0・「味方を足す」（所持 50,000 点）・装備の品が無いので「装備」は無い（v0.10.3）');
  await shot(page, 'menu-before');

  // 2) 「味方を足す」→ ストアの味方のタブ（右上「← 編成」）→ 第 2 隊・第 3 隊・駆逐艦 1 番艦・補強「駆逐艦の遠距離雷撃」を交換（隊の札は交換ごとに次の隊へ替わる）
  const s1 = await page.evaluate((f) => {
    const tapped = window.__flow.tap('RaidMenu', '味方を足す');
    window.__flow.run(40, f);
    const store = window.__hl.active('Store');
    const before = window.__flow.texts('Store');
    const sc = window.__game.scene.getScene('Store');
    const lockedFirst = window.__flow.tap('Store', '駆逐艦の遠距離雷撃');
    window.__flow.run(2, f);
    const lockedAction = window.__flow.texts('Store').filter((s) => s.startsWith('先に'));
    const b2 = window.__flow.buy('第 2 隊', f);
    const mid = window.__flow.texts('Store');
    const b3 = window.__flow.buy('第 3 隊', f);
    const d1 = window.__flow.buy('駆逐艦 1 番艦', f);
    const far = window.__flow.buy('駆逐艦の遠距離雷撃', f);
    return { tapped, store, before, lockedFirst, lockedAction, b2, mid, b3, d1, far, after: window.__flow.texts('Store'), tab: window.__game.scene.getScene('Store').tab, back: sc.backKey };
  }, F);
  check(s1.tapped && s1.store && s1.tab === 'ally' && s1.back === 'RaidMenu', `「味方を足す」→ ストアの味方のタブ（戻り先は編成の画面）（${s1.tab} ${s1.back}）`);
  check(['殴り込み', '艇の装備', '選択中', 'タップで切替', '← 編成', '第 2 隊', '駆逐艦 1 番艦', '駆逐艦の遠距離雷撃', '駆逐艦の応急修理', '照らされたら 3,800 m から雷撃', '船体 ×1.5（300 → 450）', 'ストア ・ 殴り込みの味方（隊・駆逐艦・補強）を点と交換する'].every((s) => s1.before.includes(s)) && s1.before.filter((s) => s === '駆逐艦 1 番艦の後').length === 2 && !['第 3 隊', '第 4 隊', '駆逐艦 2 番艦', 'ストア'].some((s) => s1.before.includes(s)), `味方のタブ: 札は種類ごとに次の品 4 枚（第 2 隊・駆逐艦 1 番艦・補強 2 つ）・補強は駆逐艦 1 番艦の後・左上のタブ 2 つ・一言（題は一言の頭）（${s1.before.filter((s) => /隊|駆逐艦/.test(s)).join(' / ')}）`);
  check(s1.lockedFirst && s1.lockedAction.includes('先に駆逐艦 1 番艦を交換'), '補強は駆逐艦 1 番艦の前には交換できない（「先に駆逐艦 1 番艦を交換」）');
  check(s1.b2 && s1.mid.includes('第 3 隊') && !s1.mid.includes('第 2 隊'), '第 2 隊を交換すると、隊の札は第 3 隊に替わる（同じ所）');
  check(s1.b2 && s1.b3 && s1.d1 && s1.far, '第 2 隊・第 3 隊・駆逐艦 1 番艦・駆逐艦の遠距離雷撃を 2 回押しで交換');
  check(s1.tab === 'ally' && s1.after.includes('所持 7,500 点') && ['第 4 隊', '駆逐艦 2 番艦', '駆逐艦の遠距離雷撃', '駆逐艦の応急修理'].every((s) => s1.after.includes(s)) && s1.after.filter((s) => s === '持っている').length === 1 && s1.after.includes('持っていればいつも効く'), `交換の後: 所持 7,500 点・札は第 4 隊・駆逐艦 2 番艦・補強 2 つ（遠距離雷撃は「持っている」・主ボタンは「持っていればいつも効く」）（${s1.after.filter((s) => /所持|持って|隊|駆逐艦/.test(s)).join(' / ')}）`);
  await shot(page, 'store-ally');

  // 3) タブを艇の装備へ（v0.10.3: 機関の整備を交換＝殴り込みでも効く品）・味方へ戻す（戻り先は保つ）
  const t1 = await page.evaluate((f) => {
    const toGear = window.__flow.tap('Store', '艇の装備');
    window.__flow.run(40, f);
    const sc = window.__game.scene.getScene('Store');
    const gear = { tab: sc.tab, back: sc.backKey, texts: window.__flow.texts('Store') };
    const engine = window.__flow.buy('機関の整備（高オクタン）', f);
    return { toGear, gear, engine, after: window.__flow.texts('Store') };
  }, F);
  check(t1.toGear && t1.gear.tab === 'gear' && t1.gear.back === 'RaidMenu' && ['増設燃料タンク', 'SO レーダー', '歴戦の乗員', 'ストア ・ 任務と殴り込みの得点が点として貯まり、装備と味方に交換できる', '← 編成'].every((s) => t1.gear.texts.includes(s)), '艇の装備のタブ: 9 品・一言・右上は「← 編成」のまま');
  check(t1.engine && t1.after.includes('所持 1,500 点') && t1.after.includes('装着中'), `機関の整備を交換して装着（所持 1,500 点）（${t1.after.filter((s) => /所持|装着/.test(s)).join(' / ')}）`);
  await shot(page, 'store-gear');
  const t2 = await page.evaluate((f) => {
    const toAlly = window.__flow.tap('Store', '殴り込み');
    window.__flow.run(40, f);
    const back = window.__flow.tap('Store', '← 編成');
    window.__flow.run(40, f);
    return { toAlly, back, menu: window.__hl.active('RaidMenu'), texts: window.__flow.texts('RaidMenu') };
  }, F);
  check(t2.toAlly && t2.back && t2.menu && ['編成（手持ち: 隊 3・駆逐艦 1 隻 ・ 補強: 遠距離雷撃）', '3 隊（9 隻）', '駆逐艦 1 隻', '所持 1,500 点'].every((s) => t2.texts.includes(s)), `「← 編成」: 手持ち 3 隊・駆逐艦 1・補強（初めての出撃は全部）（${t2.texts.filter((s) => /隊|駆逐艦|所持/.test(s)).join(' / ')}）`);
  check(['装備: カスタム', '機関'].every((s) => t2.texts.includes(s)), '編成の画面の左下に「装備: カスタム」（2 行目は効く品「機関」。初めはカスタム）');
  await shot(page, 'menu-after-buy');

  // 4) 出撃 → 決着 → 結果の板のストアの行（命中・撃沈した護衛・勝ちから）
  const e1 = await page.evaluate((f) => {
    const tapped = window.__flow.tap('RaidMenu', '出撃');
    for (let i = 0; i < 60 && !(window.__hl.battle() && window.__hl.active('RaidHud')); i++) window.__hl.frame(0);
    const b = window.__hl.battle();
    const force = { squads: b.w.squads.length, allies: b.w.allies.length };
    const kt = b.w.setup.boat.speedMaxMps / 0.514444; // 機関の整備で 39 → 41 kt
    const ally = { rangeM: b.w.setup.rules.allies.torpedoRangeM, litRangeM: b.w.setup.rules.allies.litTorpedoRangeM, hullHp: b.w.setup.ally.hullHp }; // 遠距離雷撃で照らされた時だけ 3,300 → 3,800 m・応急修理は買っていない
    const badge = window.__flow.texts('RaidHud').includes('［カスタム］');
    for (let i = 0; i < 60 * 60 * 12 && b.w.end === 0; i++) window.__hl.frame(f);
    window.__flow.run(60 * 3, f);
    return { tapped, force, kt, ally, badge, end: b.w.end, hits: b.w.torpedoHits, escorts: b.w.escortsSunk, store: b.storeNote, texts: window.__flow.texts('RaidHud') };
  }, F);
  check(Math.abs(e1.kt - 41) < 0.01 && e1.badge, `装備が効く: 艇の最大速力 ${e1.kt.toFixed(2)} kt（機関の整備）・HUD の左上に「［カスタム］」`);
  check(e1.ally.litRangeM === 3800 && e1.ally.rangeM === 3300 && e1.ally.hullHp === 300, `補強が効く: 味方の駆逐艦の撃つ距離は照らされた時 ${e1.ally.litRangeM} m・ほかは ${e1.ally.rangeM} m（遠距離雷撃）・船体 ${e1.ally.hullHp}（応急修理は無し）`);
  const want = e1.hits * 100 + e1.escorts * 300 + (e1.end === 1 ? 1000 : 0);
  check(e1.tapped && e1.force.squads === 3 && e1.force.allies === 1, `出撃: 3 隊・駆逐艦 1（${JSON.stringify(e1.force)}）`);
  check(e1.end !== 0 && e1.store !== null && e1.store.credited === want && e1.store.total === 1500 + want && e1.store.memory === true, `夜の点: 命中 ${e1.hits}・護衛 ${e1.escorts}・${e1.end === 1 ? '勝ち' : `end ${e1.end}`} → +${want}（${JSON.stringify(e1.store)}）`);
  const line = `ストア +${want.toLocaleString('en-US')}（計 ${(1500 + want).toLocaleString('en-US')} 点）`; // 「試し（保存しない）」は上の面の進みの行に 1 回
  check(e1.texts.includes(line), `結果の板: 「${line}」`);
  await shot(page, 'result');

  // 5) 「編成へ」の財布・「← タイトルへ」→ Title の「ストア」は艇の装備のタブ・「← 任務一覧」
  const q1 = await page.evaluate((f) => {
    const tapped = window.__flow.tap('RaidHud', '編成へ');
    window.__flow.run(40, f);
    const menu = window.__flow.texts('RaidMenu');
    const toTitle = window.__flow.tap('RaidMenu', '← タイトルへ');
    window.__flow.run(40, f);
    const toStore = window.__flow.tap('Title', 'ストア');
    window.__flow.run(40, f);
    const sc = window.__game.scene.getScene('Store');
    const stored = (() => {
      try {
        return [window.localStorage.getItem('night-hunters.store'), window.localStorage.getItem('night-hunters.raid')];
      } catch {
        return ['x', 'x'];
      }
    })();
    return { tapped, menu, toTitle, toStore, tab: sc.tab, back: sc.backKey, texts: window.__flow.texts('Store'), stored };
  }, F);
  check(q1.tapped && q1.menu.includes(`所持 ${(1500 + want).toLocaleString('en-US')} 点`) && q1.menu.includes('3 隊（9 隻）'), '「編成へ」: 財布に夜の点・編成は 3 隊のまま');
  check(q1.toTitle && q1.toStore && q1.tab === 'gear' && q1.back === 'Title' && q1.texts.includes('← 任務一覧'), `Title の「ストア」: 艇の装備のタブ・「← 任務一覧」（${q1.tab} ${q1.back}）`);
  check(q1.stored[0] === null && q1.stored[1] === null, 'localStorage は書かない（財布と面の進みは ?debug の写し）');
  check(errors.length === 0, `ページのエラー 0（${errors.length}）${errors.slice(0, 3).join(' | ')}`);
  out.flow = { m1, s1, t1, t2, e1, q1, errors };
  await ctx.close();
}

/**
 * v0.13.1 IP4-1: ドックの艦を買った艦級へ替える（日本語と英語。点 200,000 を localStorage に置いて本当の保存で＝読み直しても残るか）。
 * 置くのは最初の読み込みだけ（sessionStorage の印。読み直しでは置き直さない）
 */
async function docksFlow(lang) {
  const en = lang === 'en';
  // 殴り込みとストアは保存の達成で開く（&raidopen・&points は写し＝読み直しで消えるので使わない）: 13 任務の達成と点 200,000
  const ids = ['us_01', 'us_02', 'us_03', 'us_04', 'us_05', 'us_06', 'us_07', 'jp_01', 'jp_02', 'jp_03', 'jp_04', 'jp_05', 'jp_06'];
  const seeds = {
    'night-hunters.store': JSON.stringify({ v: 1, points: 200000, owned: [], off: [], mode: 'default', granted: true }),
    'night-hunters.achieved': JSON.stringify({ v: 2, m: Object.fromEntries(ids.map((id) => [id, 1])) }),
    'night-hunters.raid': JSON.stringify({ v: 1, reached: 1, stage: 1 }),
  };
  const init = `(() => { try { if (!sessionStorage.getItem('ip4-seeded')) { const s = ${JSON.stringify(seeds)}; for (const k of Object.keys(s)) localStorage.setItem(k, s[k]); sessionStorage.setItem('ip4-seeded', '1'); } } catch {} })(); (${tools.toString()})();`;
  const { page, ctx, errors } = await openGame(browser, sv.base, `title&seed=${Number(process.env.SEED ?? 17)}${en ? '&lang=en' : ''}`, { title: true, viewport: VIEW, init });
  const F = FRAME_MS;
  const tag = `[${lang}] `;
  const toStore = (f) => {
    window.__flow.run(30, f);
    const from = window.__game.scene.getScenes(true)[0];
    from.scene.start('Store', { tab: 'ally' });
    window.__flow.run(30, f);
    return window.__hl.active('Store');
  };
  // 1) ストアの殴り込みのタブ: 第 1 ドックを配備 → 軽巡へ改装 → 重巡へ改装（ドックを選んで主ボタンを 2 回）
  const b1 = await page.evaluate(({ f, toStore }) => {
    const go = new Function(`return (${toStore})`)();
    const opened = go(f);
    const steps = [];
    for (let k = 0; k < 3; k++) {
      const a = window.__flow.tapf('Store', 'docks.0.btn');
      window.__flow.run(30, f);
      const b = window.__flow.tapf('Store', 'action.main');
      window.__flow.run(2, f);
      const c = window.__flow.tapf('Store', 'action.main');
      window.__flow.run(40, f);
      steps.push(a && b && c);
    }
    return { opened, steps, cls: window.__flow.named('Store', 'dock-1-class'), stored: JSON.parse(localStorage.getItem('night-hunters.store')) };
  }, { f: F, toStore: toStore.toString() });
  check(b1.opened && b1.steps.every(Boolean) && b1.cls === (en ? 'Heavy cruiser' : '重巡') && ['raid_destroyer_1', 'raid_dock_1_cl', 'raid_dock_1_ca'].every((id) => b1.stored.owned.includes(id)), `${tag}第 1 ドックを配備 → 軽巡 → 重巡（${b1.cls}・${b1.stored.owned.join(',')}）`);
  // 2) 第 1 ドックを選んで駆逐艦のタブ: ドックは選んだまま・主ボタンは「駆逐艦にする」「第 1 ドック ・ 無料」
  const a1 = await page.evaluate((f) => {
    const sc = window.__game.scene.getScene('Store');
    window.__flow.tapf('Store', 'docks.0.btn');
    window.__flow.run(30, f);
    const tab = window.__flow.tapf('Store', 'raid.chips.0');
    window.__flow.run(30, f);
    return { tab, swap: sc.swapTier, sel: sc.entries[sc.selected].dock, texts: window.__flow.texts('Store'), ghost: sc.docks[0].ghost ? sc.docks[0].ghost.visible : null };
  }, F);
  const armedJa = en ? ['Use Destroyer', 'Dock 1 · free'] : ['駆逐艦にする', '第 1 ドック ・ 無料'];
  check(a1.tab && a1.swap === 'dd' && a1.sel === 1 && armedJa.every((t) => a1.texts.includes(t)) && a1.ghost === false, `${tag}駆逐艦のタブ: 主ボタン「${armedJa.join('」「')}」・第 1 ドックを選んだまま・影は隠す（${a1.swap} ${a1.sel} ${a1.ghost}）`);
  check(a1.texts.some((t) => t.startsWith(en ? 'Swap via class tabs (free): DD · CL · CA' : '左の艦級のタブで替える（無料）: 駆逐艦 ・ 軽巡 ・ 重巡')), `${tag}説明の 2 行目に替えられる艦`);
  await shot(page, `docks-armed-${lang}`);
  // 3) 主ボタンを 1 回押す: 第 1 ドックは駆逐艦（保存の off に軽巡と重巡）・点は同じ
  const s2 = await page.evaluate((f) => {
    const ok = window.__flow.tapf('Store', 'action.main');
    window.__flow.run(40, f);
    const sc = window.__game.scene.getScene('Store');
    return { ok, cls: window.__flow.named('Store', 'dock-1-class'), sel: sc.entries[sc.selected].dock, stored: JSON.parse(localStorage.getItem('night-hunters.store')), texts: window.__flow.texts('Store') };
  }, F);
  check(s2.ok && s2.cls === (en ? 'Destroyer' : '駆逐艦') && s2.sel === 1 && s2.stored.off.sort().join() === 'raid_dock_1_ca,raid_dock_1_cl' && s2.stored.points === b1.stored.points && !s2.texts.some((t) => /−|−/.test(t) && /点|pts/.test(t)), `${tag}押すと第 1 ドックは駆逐艦・点は同じ（${s2.cls} off=${s2.stored.off} ${s2.stored.points}）・「−N 点」なし`);
  await page.evaluate((f) => window.__flow.run(60, f), F);
  await shot(page, `docks-switched-${lang}`);
  // 4) 読み直しても駆逐艦（保存）→ 編成の画面の第 1 ドックは駆逐艦 → 出撃の段は 0
  await page.reload();
  await page.waitForFunction(() => window.__game && window.__game.isBooted, null, { timeout: 60000 });
  const r1 = await page.evaluate(({ f, toStore, en }) => {
    for (let i = 0; i < 60 && !window.__hl.active('Title'); i++) window.__hl.frame(0);
    const go = new Function(`return (${toStore})`)();
    go(f);
    const cls = window.__flow.named('Store', 'dock-1-class');
    window.__game.scene.getScene('Store').scene.start('RaidMenu', {});
    window.__flow.run(40, f);
    const menu = window.__game.scene.getScene('RaidMenu');
    const dock = menu.dockBtns[0].titleText ? menu.dockBtns[0].titleText.text : null;
    const tiers = menu.dockTiers.slice();
    const tapped = window.__flow.tap('RaidMenu', en ? 'Sortie' : '出撃');
    for (let i = 0; i < 80 && !(window.__hl.battle() && window.__hl.active('RaidHud')); i++) window.__hl.frame(0);
    const raid = window.__game.scene.getScene('Raid');
    return { cls, dock, tiers, tapped, start: raid && raid.raidStart ? { tiers: raid.raidStart.tiers, docks: raid.raidStart.docks } : null };
  }, { f: F, toStore: toStore.toString(), en });
  check(r1.cls === (en ? 'Destroyer' : '駆逐艦') && r1.tiers[0] === 0 && r1.dock === (en ? 'DD' : '駆逐艦'), `${tag}読み直しても駆逐艦・編成の画面の第 1 ドック「${r1.dock}」・段 ${JSON.stringify(r1.tiers)}`);
  check(r1.tapped && r1.start !== null && r1.start.tiers[0] === 0, `${tag}出撃の段（RaidStart.tiers）の 1 隻目は 0＝駆逐艦（${JSON.stringify(r1.start)}）`);
  // 5) ストアへ戻って重巡のタブで重巡へ戻す・戦艦のタブ（まだ）は強化の行を選ぶ
  const c1 = await page.evaluate(({ f, toStore }) => {
    const go = new Function(`return (${toStore})`)();
    go(f);
    const sc = () => window.__game.scene.getScene('Store');
    window.__flow.tapf('Store', 'docks.0.btn');
    window.__flow.run(30, f);
    window.__flow.tapf('Store', 'raid.chips.2');
    window.__flow.run(30, f);
    const swap = sc().swapTier;
    window.__flow.tapf('Store', 'action.main');
    window.__flow.run(40, f);
    const cls = window.__flow.named('Store', 'dock-1-class');
    window.__flow.tapf('Store', 'docks.0.btn');
    window.__flow.run(30, f);
    window.__flow.tapf('Store', 'raid.chips.3');
    window.__flow.run(30, f);
    const e = sc().entries[sc().selected];
    return { swap, cls, off: JSON.parse(localStorage.getItem('night-hunters.store')).off, bb: { track: e.track ? e.track.tier : null, swap: sc().swapTier } };
  }, { f: F, toStore: toStore.toString() });
  check(c1.swap === 'ca' && c1.cls === (en ? 'Heavy cruiser' : '重巡') && c1.off.length === 0, `${tag}重巡のタブで重巡へ戻す（off=${JSON.stringify(c1.off)}）`);
  check(c1.bb.track === 'bb' && c1.bb.swap === null, `${tag}戦艦のタブ（第 1 ドックはまだ）は強化の行を選ぶ（${JSON.stringify(c1.bb)}）`);
  check(errors.length === 0, `${tag}ページのエラー 0（${errors.length}）${errors.slice(0, 3).join(' | ')}`);
  out[`docks-${lang}`] = { b1: { ...b1, stored: undefined }, a1: { ...a1, texts: undefined }, s2: { ...s2, texts: undefined }, r1, c1, errors };
  await ctx.close();
}
if (shotDir) writeFileSync(`${shotDir}/raid-store-flow.json`, JSON.stringify({ ...out, shots }, null, 1));
console.log(failed === 0 ? 'raid-store-flow: すべて ✓' : `raid-store-flow: ✗ ${failed} 件`);
if (failed > 0) process.exitCode = 1;
