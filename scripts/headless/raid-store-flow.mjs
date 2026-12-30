// 殴り込みの味方の通しの試し（v0.10.2。ヘッドレス。lib.mjs の偽の時計。v0.13.7 で今の画面〔ストアの作り直し・ドックの入り切り・今の値段〕に合わせて書き直した＝札の字でなく物の道 cards.0・docks.N.btn・
// raid.rows.N.btn・action.main を押す。前の版の「札 4 枚」「先に駆逐艦 1 番艦を交換」「持っている」の確かめは画面に無くなったので消した）:
//   ?debug&raidopen&store=1&points=50000 で開き、Title の「殴り込み」→ 編成の画面（手持ち 1 隊・ドック 4 つとも未配備・「味方を足す」）→ ストアの「殴り込み」のタブ（右上「← 編成」）で 第 2 隊 7,500・第 3 隊 10,500・
//   第 1 ドックへ駆逐艦 12,500・駆逐艦の遠距離雷撃 10,000（強化の札の 1 枚目）を交換（2 回押し）→ 艇の装備のタブで機関の整備 6,000 を交換（付いた品は装着中）→「← 編成」→ 手持ち 3 隊・駆逐艦 1・補強・「装備: カスタム」→ 出撃
//   （艇は 41 kt・HUD の左上「［カスタム］」・照らされた駆逐艦の撃つ距離 3,800 m）→ 決着 → 結果の板のストアの行「ストア +N（計 T 点）」→「編成へ」の財布 →「← タイトルへ」→ Title の「ストア」は艇の装備のタブ・
//   「← 任務一覧」。財布と面の進みは写し（localStorage は書かない）。
// v0.13.1 IP4-1（ユーザーの要望「特定のドッグを選択中に左側の駆逐艦〜水上機母艦までのボタンのうち、購入済みの艦種を選んだ場合はその艦種にチェンジできるように」）: 別のページで
//   ドックの艦の入れ替え（docksFlow。点は localStorage に置く＝本当の保存。日本語と英語）: 第 1 ドックを配備 → 軽巡 → 重巡へ改装 → 第 1 ドックを選んで駆逐艦のタブ＝主ボタン「駆逐艦にする」
//   → 追加装備（v0.13.9。強化の札 5 枚）: 駆逐艦の水中聴音・CIC と大型弾頭を交換（2 回押し・札の段と財布・3 秒で戻る・読み直しても残る）
//   → 押すと第 1 ドックは駆逐艦（読み直しても）→ 編成の画面の第 1 ドックは駆逐艦・出撃の段は 0 → 重巡のタブで戻す → 戦艦の札は戦艦への改装に → 水上機母艦の強化から「第 1 ドックへ」で主ボタンが水上機母艦への改装に（v0.13.7）。PART=docks で docksFlow だけ。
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
    /** 物の道の札を選んで主ボタンを 2 回押す（交換）。1 回目の後の主ボタンの字も返す */
    buy(field, ms) {
      const picked = this.tapf('Store', field);
      this.run(4, ms);
      const first = this.tapf('Store', 'action.main');
      this.run(4, ms);
      const words = this.texts('Store');
      const second = this.tapf('Store', 'action.main');
      this.run(60, ms);
      return { ok: picked && first && second, words };
    },
    /** 今の選びと財布 */
    store() {
      const sc = window.__game.scene.getScene('Store');
      return { id: sc.entries[sc.selected].id, points: sc.state.points, owned: sc.state.owned.slice(), tab: sc.tab, back: sc.backKey, words: this.texts('Store') };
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
  check(m1.tapped && m1.menu && ['友軍艦 まだ配備していない', '魚雷艇 1 隊（3 隻）', '味方を足す', '所持 50,000 点'].every((s) => m1.texts.includes(s)) && m1.texts.filter((s) => s === '未配備').length === 4 && !m1.texts.includes('装備: カスタム'), '編成の画面: 手持ち 1 隊・ドック 4 つとも未配備・「味方を足す」（所持 50,000 点）・装備の品が無いので「装備」は無い（v0.10.3）');
  await shot(page, 'menu-before');

  // 2) 「味方を足す」→ ストアの殴り込みのタブ（右上「← 編成」）→ 第 2 隊・第 3 隊・第 1 ドックへ配備・駆逐艦の遠距離雷撃を交換（桟橋は同じ所のまま次の隊へ）
  const s1 = await page.evaluate((f) => {
    const tapped = window.__flow.tap('RaidMenu', '味方を足す');
    window.__flow.run(60, f);
    const active = window.__hl.active('Store');
    const before = window.__flow.store();
    window.__flow.tapf('Store', 'raid.rows.0.btn'); // 駆逐艦の遠距離雷撃はまだ＝主ボタンは「第 1 ドックへ」
    window.__flow.run(4, f);
    const locked = window.__flow.store();
    window.__flow.tapf('Store', 'action.main');
    window.__flow.run(4, f);
    const went = window.__flow.store();
    const b2 = window.__flow.buy('cards.0', f);
    const mid = window.__flow.store();
    const b3 = window.__flow.buy('cards.0', f);
    const d1 = window.__flow.buy('docks.0.btn', f);
    const far = window.__flow.buy('raid.rows.0.btn', f);
    return { tapped, active, before, locked, went, b2, mid, b3, d1, far, after: window.__flow.store() };
  }, F);
  check(s1.tapped && s1.active && s1.before.tab === 'ally' && s1.before.back === 'RaidMenu' && s1.before.words.includes('← 編成'), `「味方を足す」→ ストアの殴り込みのタブ（戻り先は編成の画面）（${s1.before.tab} ${s1.before.back}）`);
  check(s1.locked.id === 'raid_dd_far' && s1.locked.words.includes('第 1 ドックへ') && s1.went.id === 'raid_destroyer_1' && s1.went.words.includes('配備する'), `駆逐艦の強化は配備の前には交換できず、主ボタンが第 1 ドックへ案内する（${s1.locked.id} → ${s1.went.id}）`);
  check(s1.b2.ok && s1.b2.words.includes('本当に交換') && s1.b2.words.includes('→ 42,500 点') && s1.mid.id === 'raid_squad_3' && s1.mid.points === 42_500, `第 2 隊を 2 回押しで交換（1 回目は「本当に交換」と財布の「→ 42,500 点」）・同じ所が第 3 隊に替わる（${s1.mid.id} ${s1.mid.points}）`);
  check(s1.b3.ok && s1.d1.ok && s1.d1.words.includes('本当に配備') && s1.far.ok && ['raid_squad_2', 'raid_squad_3', 'raid_destroyer_1', 'raid_dd_far'].every((id) => s1.after.owned.includes(id)) && s1.after.points === 9500, `第 3 隊・第 1 ドックへ配備・駆逐艦の遠距離雷撃を交換（残り ${s1.after.points} 点・${s1.after.owned.join(',')}）`);
  await shot(page, 'store-ally');

  // 3) タブを艇の装備へ（機関の整備を交換＝殴り込みでも効く品。交換した品は装着中）・殴り込みへ戻す（戻り先は保つ）
  const t1 = await page.evaluate((f) => {
    window.__flow.tapf('Store', 'tabs.0');
    window.__flow.run(60, f);
    const gear = window.__flow.store();
    const cards = window.__game.scene.getScene('Store').cards.length;
    const i = window.__game.scene.getScene('Store').entries.findIndex((e) => e.id === 'engine_tuned');
    const engine = window.__flow.buy(`cards.${i}`, f);
    return { gear, cards, items: window.__game.scene.getScene('Store').entries.length, engine, after: window.__flow.store() };
  }, F);
  check(t1.gear.tab === 'gear' && t1.gear.back === 'RaidMenu' && t1.gear.words.includes('← 編成') && t1.cards === t1.items, `艇の装備のタブ: 札は品の数だけ（${t1.cards}）・右上は「← 編成」のまま`);
  check(t1.engine.ok && t1.after.points === 3500 && t1.after.owned.includes('engine_tuned') && t1.after.words.includes('装着中') && t1.after.words.includes('外す'), `機関の整備を交換して装着（残り ${t1.after.points} 点・主ボタンは「外す」）`);
  await shot(page, 'store-gear');
  const t2 = await page.evaluate((f) => {
    const toAlly = window.__flow.tapf('Store', 'tabs.1');
    window.__flow.run(40, f);
    const back = window.__flow.tapf('Store', 'back');
    window.__flow.run(40, f);
    return { toAlly, back, menu: window.__hl.active('RaidMenu'), texts: window.__flow.texts('RaidMenu') };
  }, F);
  check(t2.toAlly && t2.back && t2.menu && ['友軍艦 1 隻 ・ 遠距離雷撃', '魚雷艇 3 隊（9 隻）', '駆逐艦', '所持 3,500 点'].every((s) => t2.texts.includes(s)), `「← 編成」: 手持ち 3 隊・駆逐艦 1・補強（初めての出撃は全部）（${t2.texts.filter((s) => /隊|駆逐艦|所持/.test(s)).join(' / ')}）`);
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
    const badge = window.__game.scene.getScene('RaidHud').hud.card.badge !== 0; // 札の下の小さい札（図の版に焼いた字なので文では読めない）
    for (let i = 0; i < 60 * 60 * 12 && b.w.end === 0; i++) window.__hl.frame(f);
    window.__flow.run(60 * 3.5, f); // 結果の画面は決着の 2.5 秒後・ボタンはその 0.7 秒後から効く（v0.13.20）
    return { tapped, force, kt, ally, badge, end: b.w.end, hits: b.w.torpedoHits, escorts: b.w.escortsSunk, store: b.storeNote, tile: window.__game.scene.getScene('RaidHud').endPanel.doc.store };
  }, F);
  check(Math.abs(e1.kt - 41) < 0.01 && e1.badge, `装備が効く: 艇の最大速力 ${e1.kt.toFixed(2)} kt（機関の整備）・左上の札の下に「カスタム」`);
  check(e1.ally.litRangeM === 3800 && e1.ally.rangeM === 3300 && e1.ally.hullHp === 300, `補強が効く: 味方の駆逐艦の撃つ距離は照らされた時 ${e1.ally.litRangeM} m・ほかは ${e1.ally.rangeM} m（遠距離雷撃）・船体 ${e1.ally.hullHp}（応急修理は無し）`);
  const want = e1.hits * 100 + e1.escorts * 300 + (e1.end === 1 ? 1000 : 0);
  check(e1.tapped && e1.force.squads === 3 && e1.force.allies === 1, `出撃: 3 隊・駆逐艦 1（${JSON.stringify(e1.force)}）`);
  check(e1.end !== 0 && e1.store !== null && e1.store.credited === want && e1.store.total === 3500 + want && e1.store.memory === true, `夜の点: 命中 ${e1.hits}・護衛 ${e1.escorts}・${e1.end === 1 ? '勝ち' : `end ${e1.end}`} → +${want}（${JSON.stringify(e1.store)}）`);
  const line = `ストア +${want.toLocaleString('en-US')}（計 ${(3500 + want).toLocaleString('en-US')} 点）`; // 「試し（保存しない）」は上の面の進みの行に 1 回
  check(e1.tile !== null && `${e1.tile.label} ${e1.tile.value}${e1.tile.note}` === line, `結果の板: 「${line}」の升`);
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
  check(q1.tapped && q1.menu.includes(`所持 ${(3500 + want).toLocaleString('en-US')} 点`) && q1.menu.includes('魚雷艇 3 隊（9 隻）'), '「編成へ」: 財布に夜の点・編成は 3 隊のまま');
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
  // 1b) v0.13.9: 追加装備。重巡のドックのまま駆逐艦の強化の札（道の札 → その強化は「替える先」になるので、番号で選ぶ）→ 5 枚の札の 3〜5 枚目を 1 段ずつ交換
  const fit = await page.evaluate((f) => {
    const sc = () => window.__game.scene.getScene('Store');
    const at = (id) => sc().entries.findIndex((e) => e.id === id);
    const state = () => JSON.parse(localStorage.getItem('night-hunters.store'));
    const before = state().points;
    const seen = [];
    for (const [k, id] of [[2, 'raid_dd_sonar'], [3, 'raid_dd_cic'], [4, 'raid_dd_warhead']]) {
      sc().select(at('raid_dd_repair'));
      window.__flow.run(4, f);
      const picked = window.__flow.tapf('Store', `raid.rows.${k}.btn`);
      window.__flow.run(4, f);
      const on = sc().entries[sc().selected].id;
      const row = () => sc().raid.rows[k];
      const line = row().value.t.text;
      window.__flow.tapf('Store', 'action.main');
      window.__flow.run(4, f);
      const blink = row().blinkJ;
      window.__flow.run(220, f); // 3 秒で取り消し
      const lapsed = [row().blinkJ, state().owned.includes(id)];
      window.__flow.tapf('Store', 'action.main');
      window.__flow.run(2, f);
      window.__flow.tapf('Store', 'action.main');
      window.__flow.run(40, f);
      seen.push({ id, picked, on, line, blink, lapsed, owned: state().owned.includes(id), next: sc().entries[sc().selected].id, level: sc().raid.rows[k].view.level });
    }
    return { seen, spent: before - state().points, cards: sc().raid.rows.length };
  }, F);
  check(fit.cards === 5 && fit.seen.every((x) => x.picked && x.on === x.id && x.blink === 0 && x.lapsed[0] === -1 && x.lapsed[1] === false && x.owned && x.next === `${x.id}_2` && x.level === 1), `${tag}追加装備 3 つ: 押した札を選ぶ・1 回目は次の段の印が点滅し 3 秒で戻る（交換しない）・2 回で交換・同じ札が次の段に（${fit.seen.map((x) => `${x.id} ${x.line}`).join(' / ')}）`);
  check(fit.spent === 24000, `${tag}引いた点は 7,000 + 8,000 + 9,000（${fit.spent}）`);
  b1.stored = await page.evaluate(() => JSON.parse(localStorage.getItem('night-hunters.store')));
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
  check(a1.tab && a1.swap === 'dd' && a1.sel === 1 && armedJa.every((t) => a1.texts.includes(t)) && a1.ghost === true, `${tag}駆逐艦のタブ: 主ボタン「${armedJa.join('」「')}」・第 1 ドックを選んだまま・ドックに替わる艦が見える（${a1.swap} ${a1.sel} ${a1.ghost}）`);
  check(a1.texts.filter((t) => t === (en ? 'Swap (free)' : '無料で替える')).length === 2, `${tag}改装の道の札: 持っている駆逐艦と軽巡に「${en ? 'Swap (free)' : '無料で替える'}」`); // v0.13.8: 説明の 2 行目だった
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
  await page.waitForFunction(() => window.__game && window.__game.isBooted, null, { timeout: 60000, polling: 50 });
  const r1 = await page.evaluate(({ f, toStore, en }) => {
    for (let i = 0; i < 60 && !window.__hl.active('Title'); i++) window.__hl.frame(0);
    const go = new Function(`return (${toStore})`)();
    go(f);
    const cls = window.__flow.named('Store', 'dock-1-class');
    window.__game.scene.getScene('Store').scene.start('RaidMenu', {});
    window.__flow.run(40, f);
    const menu = window.__game.scene.getScene('RaidMenu');
    const dock = window.__flow.named('RaidMenu', 'raid-dock-1-class');
    const tiers = menu.dockTiers.slice();
    const tapped = window.__flow.tap('RaidMenu', en ? 'Sortie' : '出撃');
    for (let i = 0; i < 80 && !(window.__hl.battle() && window.__hl.active('RaidHud')); i++) window.__hl.frame(0);
    const raid = window.__game.scene.getScene('Raid');
    const ups = JSON.parse(localStorage.getItem('night-hunters.store')).owned.filter((id) => /^raid_dd_(?:sonar|cic|warhead)$/.test(id)).length;
    const b = window.__hl.battle();
    const night = b ? { hear: b.w.setup.rules.allies.fittings.sonarHearM, head: b.w.setup.rules.allies.fittings.warheadFactor, fan: b.w.setup.rules.allies.torpedoSpreadDeg } : null;
    return { cls, dock, tiers, tapped, ups, night, start: raid && raid.raidStart ? { tiers: raid.raidStart.tiers, docks: raid.raidStart.docks } : null };
  }, { f: F, toStore: toStore.toString(), en });
  check(r1.cls === (en ? 'Destroyer' : '駆逐艦') && r1.tiers[0] === 0 && r1.dock === (en ? 'DD' : '駆逐艦'), `${tag}読み直しても駆逐艦・編成の画面の第 1 ドック「${r1.dock}」・段 ${JSON.stringify(r1.tiers)}`);
  check(r1.tapped && r1.start !== null && r1.start.tiers[0] === 0, `${tag}出撃の段（RaidStart.tiers）の 1 隻目は 0＝駆逐艦（${JSON.stringify(r1.start)}）`);
  check(r1.ups === 3 && r1.night !== null && r1.night.hear === 800 && r1.night.head === 1.5 && r1.night.fan === 2.8, `${tag}読み直しても追加装備 3 つを持ち、出撃の夜に効いている（${JSON.stringify(r1.night)}）`);
  // 5) ストアへ戻って重巡のタブで重巡へ戻す・戦艦の札（次の改装）は主ボタンを戦艦への改装に（v0.13.8）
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
    return { swap, cls, off: JSON.parse(localStorage.getItem('night-hunters.store')).off, bb: { dock: e.dock, swap: sc().swapTier, branch: sc().branchK, texts: window.__flow.texts('Store') } };
  }, { f: F, toStore: toStore.toString() });
  check(c1.swap === 'ca' && c1.cls === (en ? 'Heavy cruiser' : '重巡') && c1.off.length === 0, `${tag}重巡のタブで重巡へ戻す（off=${JSON.stringify(c1.off)}）`);
  check(c1.bb.dock === 1 && c1.bb.swap === null && c1.bb.branch === 0 && c1.bb.texts.includes(en ? '→ Battleship' : '戦艦へ改装'), `${tag}戦艦の札（第 1 ドックの次の改装）は第 1 ドックを選んだまま主ボタンが「${en ? '→ Battleship' : '戦艦へ改装'}」（dock ${c1.bb.dock} branch ${c1.bb.branch}）`); // v0.13.8: 前は強化の行
  // 6) 水上機母艦の強化（まだ届いていない）の主ボタン「第 1 ドックへ」→ 重巡のドックは水上機母艦への改装を選んだ形で開く（戦艦を出さない＝最終段は替えられない）
  const g1 = await page.evaluate((f) => {
    const sc = window.__game.scene.getScene('Store');
    sc.select(sc.entries.findIndex((e) => e.id === 'raid_av_cats'));
    window.__flow.run(4, f);
    const before = window.__flow.texts('Store');
    window.__flow.tapf('Store', 'action.main');
    window.__flow.run(4, f);
    return { before, dock: sc.entries[sc.selected].dock, branch: sc.branchK, words: window.__flow.texts('Store') };
  }, F);
  check(g1.before.includes(en ? 'Go to Dock 1' : '第 1 ドックへ') && g1.dock === 1 && g1.branch === 1 && g1.words.includes(en ? '→ Seaplane tender' : '水上機母艦へ改装'), `${tag}水上機母艦の強化から第 1 ドックへ＝主ボタンは「${en ? '→ Seaplane tender' : '水上機母艦へ改装'}」（dock ${g1.dock} branch ${g1.branch}）`);
  check(errors.length === 0, `${tag}ページのエラー 0（${errors.length}）${errors.slice(0, 3).join(' | ')}`);
  out[`docks-${lang}`] = { b1: { ...b1, stored: undefined }, a1: { ...a1, texts: undefined }, s2: { ...s2, texts: undefined }, r1, c1: { ...c1, bb: { ...c1.bb, texts: undefined } }, errors };
  await ctx.close();
}
if (shotDir) writeFileSync(`${shotDir}/raid-store-flow.json`, JSON.stringify({ ...out, shots }, null, 1));
console.log(failed === 0 ? 'raid-store-flow: すべて ✓' : `raid-store-flow: ✗ ${failed} 件`);
if (failed > 0) process.exitCode = 1;
