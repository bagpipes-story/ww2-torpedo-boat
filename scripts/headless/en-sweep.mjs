// 英語の画面の網（v0.11.0 S1。CLAUDE.md §2「言語（英語版）」の Done「英語を選ぶと全部の画面の文が英語で画面に収まる」）: 英語で画面を開き、動いている全部のシーンの
// Text に漢字・かなが無い（言語のボタンの「日本語」だけは良い）・画面の左右の内・ボタンの四角に中心のある字は四角の内・縮めた字は 16 px 以上を見る。
// ?debug の時に Boot が出す window.__langEarly（Boot が言語を決める前に isEn・pick を呼んだ数）が 0 かも見る（Node で読めない Phaser の module の import の時の呼び出し）。
// 切り替えの道: 日本語で開いて言語のボタンを押す → 英語の Title（同じ網）→ もう一度押す → 日本語の Title が初めの日本語の Title と同じ（言語を替えても日本語に英語が残らない・
// 日本語の間に覚えた物に英語が混ざらない）。段ごとに件を足す（S1 は Title。S2 は Briefing の 13 任務 × 難易度 × 史実モード・金の杯・装備の切り替えと一時停止）。
// S2: Briefing は塊の名で読み、字と字の重なり・画面の端（下端 706）・16 px 以上・右の柱へ入らない・ボタンの縁も見る（v0.13.5 の出撃準備の画面。brief-read.mjs。前は値の列の下端 ≤ 576）。
// S3a: 任務の共通の HUD（us_02 の夜と夜明けの帯・jp_06 の夜明けの空襲）。任務の固有の文（僚艇・大発・レーダー・救助・揚陸など）は S4・S5 で件を足す。
// S3b: Result（us_02 と jp_06 を本当の endMission で終える＋材料を書き換えて作り直す＝沈没と帰投地点まで・達成と杯・ストアの点とご褒美・乗員・暴風・味方機・水上機・夜明けの行）。
// S4a: jp_01（ノーマル・ハード）・jp_02・jp_05 の HUD と Result（輸送隊・隼艇・米PT・機関・夜の哨戒機の文と世界の札・端の印）。S4a の後: us_01 の僚艇。S4b: jp_03・jp_04（ノーマルとハード）の HUD と Result。S5: us_03〜us_07（ノーマルとハード）と史実モードの HUD と Result。
// S6: ストア（艇の装備と殴り込みのタブ・札を 1 枚ずつ・交換の 2 回押し・装着の入り切り・ご褒美・点が無い店・編成の画面から）と殴り込み（編成の画面の 1・10・18・25 面と全体方針と
//   装備・戦闘の HUD〔1 面・10 面の水上機 &airnow・18 面の旗艦の札〕と人の操縦と［切替］・一時停止・夜の終わりの板〔夜明け・勝利・弾薬庫・撃ち尽くし・全滅〕）。ストアは説明の列が下の帯（y 480）の上に収まるかも見る（v0.13.7）。
// 選び（環境変数）: SITE=<site>・W=1280,1560・JOBS=3・ONLY=<件の名の一部>・SHOTS=<dir>（件ごとに画面写し）。終了コード 1 は違反・ページのエラーのどれか。
// 実行: SITE=<site> [W=1280,1560] [JOBS=3] [ONLY=title] [SHOTS=<dir>] node scripts/headless/en-sweep.mjs
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BRIEF_FRAMES, BRIEF_READ, briefBlocks } from './brief-read.mjs';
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
/** カメラで世界を映すシーン（字の中身だけ見る。画面の左右とボタンは見ない） */
const WORLD_SCENES = ['Mission', 'Raid'];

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
    // ボタンの四角（入力を持つ Rectangle）。画面いっぱいの入力止め（一時停止の暗幕）はボタンではない
    const list = s.children.list.flatMap((x) => (x.type === 'Container' ? (x.visible ? x.list : []) : [x])); // 組の中の字も（v0.13.6 の Result。組は現れ終わると原点・等倍）
    const rects = s.children.list.filter((x) => x.type === 'Rectangle' && x.visible && x.input && x.width < gw * 0.9);
    for (const t of list) {
      if (t.type !== 'Text' || !t.visible || t.alpha === 0 || t.text === '') continue;
      texts++;
      const label = `${key}: ${JSON.stringify(t.text.slice(0, 60))}`;
      if (CJK.test(t.text) && !o.allowed.includes(t.text)) out.push(`漢字・かな ${label}`);
      if (o.world.includes(key)) continue; // 世界の札（帰投の輪・浅瀬・暴風など。S3a）は世界の座標＝字だけ見る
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
      // 四角の中心（MenuButton は原点 0.5。S6 の殴り込みの夜の終わりの板は原点 0＝左上）
      const rcx = (b) => b.x + (0.5 - b.originX) * b.width;
      const rcy = (b) => b.y + (0.5 - b.originY) * b.height;
      const r = rects.find((b) => Math.abs(rcx(b) - cx) <= b.width / 2 && Math.abs(rcy(b) - cy) <= b.height / 2);
      if (r && (left < rcx(r) - r.width / 2 - 0.5 || left + w > rcx(r) + r.width / 2 + 0.5)) out.push(`ボタンの外へはみ出す ${label}（${left.toFixed(0)}〜${(left + w).toFixed(0)}・四角 ${(rcx(r) - r.width / 2).toFixed(0)}〜${(rcx(r) + r.width / 2).toFixed(0)}）`);
    }
  }
  if (typeof window.__langEarly === 'number' && window.__langEarly !== 0) out.push(`Boot が言語を決める前に isEn・pick を ${window.__langEarly} 回呼んだ`);
  // v0.13.7: ストアの説明の列（左端 32・見出しの下）の下端が、下の帯（y 480）より上（影の余白 8 を引く）
  if (g.scene.isActive('Store')) {
    for (const t of g.scene.getScene('Store').children.list) {
      if (t.type !== 'Text' || !t.visible || t.text === '' || t.y > 470 || t.x - t.originX * t.width * t.scaleX > 40) continue;
      const bottom = t.y + (1 - t.originY) * t.height * t.scaleY - 8;
      if (bottom > 472) out.push(`Store の説明の下端 ${bottom.toFixed(1)} が下の帯にかかる ${JSON.stringify(t.text.slice(0, 40))}`);
    }
  }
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

/** Title の物の写し（言語のボタンも含む。切り替えの往復の比べ。v0.13.3: 時間で動く一枚絵〔名 title-art〕は除く） */
function titleSnap() {
  const hl = window.__hl;
  const keep = hl.nameDrop;
  hl.nameDrop = [...(keep ?? []), 'title-art'];
  const s = JSON.stringify(hl.objects('Title', { shapes: true }));
  hl.nameDrop = keep;
  return s;
}

const run = (page, n) => page.evaluate(({ n, f }) => { for (let i = 0; i < n; i++) window.__hl.frame(f); }, { n, f: FRAME });

const MISSIONS = ['us_01', 'us_02', 'us_03', 'us_04', 'us_05', 'us_06', 'us_07', 'jp_01', 'jp_02', 'jp_03', 'jp_04', 'jp_05', 'jp_06'];
/** ハードの違いの無い任務（Briefing の副題は「Hard (no change)」） */
const SAME_HARD = ['jp_02', 'jp_05'];
const brief = (id, seed, hard, hist) => `goto:Briefing:${JSON.stringify({ missionId: id, seed, hard, historical: hist })}`;
/** 出撃準備の入りの動きが終わるまで（v0.13.5） */
const ENTRY = `run:${BRIEF_FRAMES}`;
/** ストアの持ち物（米の艇の 8 品を交換して装着・選びはカスタム）＝Briefing の「装備: カスタム」が出る端末 */
const GEAR_STORE = { 'night-hunters.store': JSON.stringify({ v: 1, points: 0, owned: ['fuel_tank', 'smoke_large', 'torp_mk13', 'torp_rack6', 'gun_37mm', 'gun_40mm', 'engine_tuned', 'radar_so'], off: [], mode: 'custom', granted: true }) };

/** Result の材料の書き換え（今の材料に 1 段の深さで重ねて作り直す。任務の共通の行の長い形） */
const RESULT_MODS = [
  // 沈没（帰投地点まで）・乗員の死傷・暴風の帯の中・味方機の誤射の後の識別・水上機の爆撃
  { reason: 'destroyed', returned: false, objectiveDone: false, ringDistM: 1234, crewAlive: 0, hpLeft: 0 },
  {
    reason: 'returned', returned: true, objectiveDone: true, ringDistM: 0, crewAlive: 7, hpLeft: 41, fuelAtFirstLaunchPct: 87,
    stormEnabled: true, stormSafeKt: 18, stormInsideS: 123.4, stormOverS: 45.6, stormMeanKt: 21, stormSlams: 12, stormSlamDamage: 34,
    friendlyEnabled: true, friendlyPhase: 3, friendlyOutcome: 1, friendlyPasses: 2, friendlyReactS: 3.4, friendlyPeriodS: 6,
    seaplaneEnabled: true, seaplaneSorties: 2, seaplaneLost: 1, seaplaneSlowReactS: 2.5, seaplaneOutcome: 2, seaplaneAttacked: false, seaplaneFlareLitS: 12.3, seaplaneShellsUnderFlare: 14, seaplaneBombs: 2, seaplaneBombHits: 1, seaplaneDodgeS: [1.2, NaN],
    sortie: { hard: true, historical: true },
    store: { credited: 12345, granted: 3000, total: 1234567, saved: false, rewards: ['crew_veteran'] },
  },
  // 達成せず帰投（達成の条件の行）・夜明けに輪の外だった帰投（×0.9）
  { reason: 'returned', returned: true, objectiveDone: false, ringDistM: 0, dawn: { reached: true, caughtOutside: true, daylightS: 123 } },
];

/** S6: 殴り込みの届いた面（localStorage の night-hunters.raid）とストアの持ち物 */
const RAID_REACHED = (n) => ({ 'night-hunters.raid': JSON.stringify({ v: 1, reached: n, stage: 1 }) });
/** v0.13.1 S2: 4 つのドックに駆逐艦を配備し、第 2 ドック 軽巡・第 3 ドック 重巡・第 4 ドック 戦艦まで改装した端末（主ボタンは scene の action.main と、重巡のドックだけ action.alt） */
const REFIT_STORE = {
  'night-hunters.store': JSON.stringify({
    v: 1, points: 0, off: [], mode: 'custom', granted: true,
    owned: ['raid_destroyer_1', 'raid_destroyer_2', 'raid_destroyer_3', 'raid_destroyer_4', 'raid_dock_2_cl', 'raid_dock_3_cl', 'raid_dock_3_ca', 'raid_dock_4_cl', 'raid_dock_4_ca', 'raid_dock_4_bb'],
  }),
};
/**
 * v0.13.1 IP3-4: 艦級の強化の途中の端末（第 1 ドック 水上機母艦・第 2 軽巡・第 3 重巡・第 4 戦艦。軽巡の応急修理 Lv2・戦艦の射撃レーダー Lv1・水上機母艦の搭載機数 Lv3・
 * 駆逐艦の遠距離雷撃と応急修理 Lv5＝駆逐艦の段は全部・届いていない艦級は無い）
 */
const CLASS_STORE = {
  'night-hunters.store': JSON.stringify({
    v: 1, points: 0, off: [], mode: 'custom', granted: true,
    owned: [
      'raid_destroyer_1', 'raid_destroyer_2', 'raid_destroyer_3', 'raid_destroyer_4', 'raid_dock_1_cl', 'raid_dock_1_ca', 'raid_dock_1_av', 'raid_dock_2_cl', 'raid_dock_3_cl', 'raid_dock_3_ca',
      'raid_dock_4_cl', 'raid_dock_4_ca', 'raid_dock_4_bb', 'raid_cl_repair', 'raid_cl_repair_2', 'raid_bb_radar', 'raid_av_cats', 'raid_av_cats_2', 'raid_av_cats_3',
      'raid_dd_far', 'raid_dd_repair', 'raid_dd_repair_2', 'raid_dd_repair_3', 'raid_dd_repair_4', 'raid_dd_repair_5',
    ],
  }),
};
/** v0.13.9: 追加装備の途中の端末（どの艦級も 1 つは最大・1 つは途中）と、強化を全部持つ端末（艦級の段の合計が 2 桁 / 2 桁）。品は data から */
const FIT_ALLIES = JSON.parse(readFileSync(join(import.meta.dirname, '../../data/store.json'), 'utf8')).allies.filter((a) => a.kind === 'upgrade').map((a) => a.id);
const withOwned = (store, more) => {
  const s = JSON.parse(store['night-hunters.store']);
  return { 'night-hunters.store': JSON.stringify({ ...s, owned: [...new Set([...s.owned, ...more])] }) };
};
const FIT_STORE = withOwned(CLASS_STORE, [
  'raid_dd_sonar', 'raid_dd_warhead', 'raid_dd_warhead_2', 'raid_dd_warhead_3', 'raid_cl_star', 'raid_cl_flashless', 'raid_cl_flashless_2', 'raid_cl_flashless_3', 'raid_ca_ready', 'raid_ca_ready_2', 'raid_ca_vt', 'raid_ca_vt_2', 'raid_ca_vt_3',
  'raid_bb_tds', 'raid_bb_tds_2', 'raid_bb_power', 'raid_av_radar', 'raid_av_radar_2', 'raid_av_bomb', 'raid_av_bomb_2', 'raid_av_bomb_3',
]);
const FULL_STORE = withOwned(CLASS_STORE, FIT_ALLIES);
const ARMED = 'run:30'; // MenuButton は開いて 300 ms で押せる
/** 艇の装備の札を 1 枚ずつ（品の数は data から＝増えても全部見る） */
const GEAR_N = JSON.parse(readFileSync(join(import.meta.dirname, '../../data/store.json'), 'utf8')).items.length;
const cardsAll = (n = GEAR_N) => Array.from({ length: n }, (_, i) => [`tapf:Store:cards.${i}`, 'run:2', 'audit']).flat();
/**
 * v0.13.1 S1: 殴り込みのタブ＝隊の札（cards.0）とドック 4 つ（docks.N.btn）。v0.13.1 IP3-4: 艦級の札 5 つ（raid.chips.N）ごとに強化の札（raid.rows.N.btn。v0.13.9 で 2 → 5 枚）を選ぶ
 */
const allyAll = () => [
  'tapf:Store:cards.0', 'run:2', 'audit',
  ...[0, 1, 2, 3, 4].flatMap((c) => [`tapf:Store:raid.chips.${c}`, 'run:2', 'audit', ...[0, 1, 2, 3, 4].flatMap((r) => [`tapf:Store:raid.rows.${r}.btn`, 'run:2', 'audit'])]),
  ...Array.from({ length: 4 }, (_, i) => [`tapf:Store:docks.${i}.btn`, 'run:2', 'audit']).flat(),
];
const raidEnd = (q, kind) => ({ name: `raid/end-${kind}`, query: `${q}&lang=en`, steps: ['run:120', `raid:${kind}`, 'untilend:3600', 'run:10', 'audit'] });

/**
 * 件: name・query・steps（'audit'・'tap:<名>'・'run:<n>'・'snap:<名>'・'same:<名>,<名>'・'goto:<シーン>:<JSON>'・'call:<シーン>:<関数の道>'・'tapf:<シーン>:<物の道>'・
 * S6 から 'raid:<dawn|win|winmag|spent|wiped>'（殴り込みの決着を作る＝screens-ab の raidDawn・raidWin・raidSpent・raidWiped と同じ）・'untilend:<n>'（夜の終わりの板が出るまで n フレームまで）・
 * 'input:<欄>:<JSON>'（共有の InputState に書く＝機銃の押し続け・［切替］））
 */
const CASES = [
  { name: 'title/us', query: 'title&lang=en&seed=1', steps: ['run:30', 'audit'] },
  { name: 'title/jp', query: 'title&lang=en&unlock&seed=1', steps: ['run:30', 'tap-field:tabs.1', 'run:30', 'audit'] },
  { name: 'title/shop', query: 'title&lang=en&unlock&store=1&points=1234567&raidopen&achieved=all:hardhist&seed=1', storage: { 'night-hunters.raid': JSON.stringify({ v: 1, reached: 18, stage: 1 }) }, steps: ['run:30', 'audit', 'tap-field:tabs.1', 'run:30', 'audit'] },
  { name: 'title/toggles', query: 'title&lang=en&unlock&sorties=6&seed=1', steps: ['run:30', 'tap-field:diff', 'tap-field:hist', 'tap-field:marker', 'tap-field:soundBtn', 'tap-field:musicBtn', 'run:4', 'audit', 'tap-field:tabs.1', 'run:30', 'tap-field:hist', 'run:4', 'audit'] },
  { name: 'title/locked', query: 'title&lang=en&seed=1', steps: ['run:30', 'tap-field:tabs.1', 'run:30', 'audit'] },
  // 切り替えの道（日本語で開く → 英語 → 日本語）
  { name: 'title/switch', query: 'title&seed=1', steps: ['run:30', 'snap:ja0', 'tap:lang-toggle', 'run:30', 'audit', 'tap:lang-toggle', 'run:30', 'snap:ja1', 'same:ja0,ja1'] },
  // S2: Briefing（13 任務 × ノーマル・ハード × 史実モードのオフ・オン。seed 1 と 2）
  ...MISSIONS.map((id) => ({
    name: `brief/${id}`,
    query: 'title&lang=en&seed=1',
    steps: ['run:30', ...[[1, false, false], [1, true, false], [1, false, true], [1, true, true], [2, false, false], [2, true, true]].flatMap(([seed, hard, hist]) => (hard && SAME_HARD.includes(id) && seed === 2 ? [] : [brief(id, seed, hard, hist), ENTRY, 'audit']))],
  })),
  // 金の杯（ハード × 史実 × デフォルトで達成）
  { name: 'brief-ach', query: 'title&lang=en&unlock&achieved=all:hardhist&seed=1', steps: ['run:30', ...MISSIONS.flatMap((id) => [brief(id, 1, true, true), ENTRY, 'audit'])] },
  // 装備: カスタム ⇄ デフォルト（米の艇の任務だけ出る）
  { name: 'brief-gear', query: 'title&lang=en&store=1&points=100000&seed=1', storage: GEAR_STORE, steps: ['run:30', ...['us_01', 'us_02', 'us_03', 'us_04', 'us_05', 'us_06', 'us_07'].flatMap((id) => [brief(id, 1, false, false), ENTRY, 'audit', 'tapf:Briefing:loadoutBtn', 'run:20', 'audit', 'tapf:Briefing:loadoutBtn', 'run:20', 'audit'])] },
  // 見越し点の一番長い英語（3 任務を終えてマーカーが入＝「Lead marker available (lead marker + time in 3 more missions)」）で条件の行が一番長い任務
  { name: 'brief-aim3', query: 'title&lang=en&sorties=3&seed=1', steps: ['run:30', ...['us_04', 'us_05', 'us_06', 'jp_04'].flatMap((id) => [brief(id, 1, false, false), ENTRY, 'audit', brief(id, 12345, true, false), ENTRY, 'audit'])] },
  // 一時停止（任務の 3 つ・殴り込み＝全体方針の段）。ボタンは開いて 300 ms で押せる（MENU_INPUT_DELAY_MS）＝30 フレーム待ってから押す
  ...['us_01', 'jp_03', 'us_07'].map((id) => ({ name: `pause/${id}`, query: `mission=${id}&lang=en&seed=1`, steps: ['run:120', 'call:Hud:pause.open', 'run:30', 'audit', 'tapf:Pause:soundBtn', 'tapf:Pause:musicBtn', 'run:2', 'audit'] })),
  { name: 'pause/raid1', query: 'raid=1&lang=en&seed=1', steps: ['run:120', 'call:RaidHud:pause.open', 'run:30', 'audit', 'tapf:Pause:doctrine.buttons.1', 'run:2', 'audit'] },
  // S3a: 任務の共通の HUD（夜明けを ?debug&dawn で早めた: us_02 は 20 秒＝味方の制空下の夜明けの帯と東京急行の退く行、jp_06 は 10 秒＝敵の制空下の空襲の帯・接近・落下）
  { name: 'hud/us_02', query: 'mission=us_02&lang=en&seed=1&dawn=20', steps: ['run:120', 'audit', 'run:1100', 'audit', 'run:300', 'audit'] },
  { name: 'hud/jp_06', query: 'mission=jp_06&lang=en&seed=1&dawn=10', steps: ['run:120', 'audit', 'run:580', 'audit', 'run:300', 'audit', 'run:400', 'audit'] },
  // S3b: Result（us_02＝味方の制空下の夜明け・東京急行の退く行・通算の命中率の凡例・暴風・味方機・水上機。jp_06＝敵の制空下の空襲の集計・キャンペーンの注）
  { name: 'result/us_02', query: 'mission=us_02&lang=en&seed=1&dawn=25', steps: ['run:1800', 'end:cleared', 'run:30', 'audit', ...RESULT_MODS.flatMap((m) => [`result:${JSON.stringify(m)}`, 'run:10', 'audit'])] },
  { name: 'result/jp_06', query: 'mission=jp_06&lang=en&seed=1&dawn=25', steps: ['run:1800', 'end:returned', 'run:30', 'audit', ...RESULT_MODS.flatMap((m) => [`result:${JSON.stringify(m)}`, 'run:10', 'audit'])] },
  // S4a: 日本の任務の固有の文（jp_01 の輸送隊と米PT・ハードの隼艇、jp_02 の夜の哨戒機、jp_05 の米PT と機関）。夜明けを早めて呼びかけと夜明けの行も出す。Result は帰投と沈没
  // （jp_02 は止まった艇が夜明けの空襲で沈むので 10 秒で終える）
  ...[['jp_01', ''], ['jp_01', '&hard'], ['jp_02', ''], ['jp_05', '']].flatMap(([id, hard]) => [
    { name: `hud/${id}${hard ? 'h' : ''}`, query: `mission=${id}&lang=en&seed=1${hard}&dawn=60`, steps: ['run:120', 'audit', 'run:900', 'audit', 'run:900', 'audit', 'run:900', 'audit', 'run:900', 'audit'] },
    { name: `result/${id}${hard ? 'h' : ''}`, query: `mission=${id}&lang=en&seed=1${hard}&dawn=25`, steps: [`run:${id === 'jp_02' ? 600 : 1800}`, 'end:returned', 'run:30', 'audit', 'result:{"reason":"destroyed","returned":false,"objectiveDone":false,"ringDistM":1234,"hpLeft":0}', 'run:10', 'audit'] },
  ]),
  // S4b: jp_03（空襲下の退避。予告・待機・帯・地図の札・［切替］の丸）と jp_04（揚陸と卯月。米PT の行・時計・輸送船の札・端の印）のノーマルとハード。Result は帰投と沈没
  ...[['jp_03', ''], ['jp_03', '&hard'], ['jp_04', ''], ['jp_04', '&hard']].flatMap(([id, hard]) => [
    { name: `hud/${id}${hard ? 'h' : ''}`, query: `mission=${id}&lang=en&seed=1${hard}&dawn=90`, steps: ['run:120', 'audit', 'run:900', 'audit', 'run:900', 'audit', 'run:900', 'audit', 'run:900', 'audit'] },
    { name: `result/${id}${hard ? 'h' : ''}`, query: `mission=${id}&lang=en&seed=1${hard}&dawn=25`, steps: ['run:1200', 'end:returned', 'run:30', 'audit', 'result:{"reason":"destroyed","returned":false,"objectiveDone":false,"ringDistM":1234,"hpLeft":0}', 'run:10', 'audit'] },
  ]),
  // S4a の後（実機の指摘 2026-12-14）: us_01 の僚艇（海の上の札・2 行目・任務の行・Result の行。僚艇が沈んだ Result も）
  { name: 'hud/us_01', query: 'mission=us_01&lang=en&seed=1&dawn=60', steps: ['run:120', 'audit', 'run:900', 'audit', 'run:900', 'audit', 'run:900', 'audit'] },
  { name: 'result/us_01', query: 'mission=us_01&lang=en&seed=1&dawn=25', steps: ['run:1800', 'end:returned', 'run:30', 'audit', 'result:{"escort":{"hpLeft":0,"hpMax":90,"hits":5,"damage":90,"maxDistM":512,"sunk":true,"sunkAtS":211}}', 'run:10', 'audit'] },
  // S5: 米の任務の固有の文（us_03 の大発と沿岸砲・us_04 のレーダーと海峡・us_05 の報告と中継・us_06 の止まった艦・us_07 の救助）のノーマルとハード、史実モード（乱射・魚雷への射撃の行）。
  // 夜明け（救助の時間）を早めて呼びかけと帯も出す。Result は帰投と沈没
  { name: 'hud/us_03n', query: 'mission=us_03&lang=en&seed=1&barges=near&dawn=60', steps: ['run:60', 'audit', 'run:600', 'audit', 'run:900', 'audit', 'run:900', 'audit', 'run:900', 'audit'] },
  ...[['us_03', ''], ['us_04', ''], ['us_04', '&hard'], ['us_05', ''], ['us_05', '&hard'], ['us_06', ''], ['us_06', '&hard'], ['us_07', ''], ['us_07', '&hard'], ['us_02', '&historical'], ['us_06', '&historical']].flatMap(([id, opt]) => [
    { name: `hud/${id}${opt === '&hard' ? 'h' : opt === '&historical' ? 'hist' : ''}`, query: `mission=${id}&lang=en&seed=1${opt}&dawn=60`, steps: ['run:120', 'audit', 'run:900', 'audit', 'run:900', 'audit', 'run:900', 'audit', 'run:900', 'audit'] },
    { name: `result/${id}${opt === '&hard' ? 'h' : opt === '&historical' ? 'hist' : ''}`, query: `mission=${id}&lang=en&seed=1${opt}&dawn=25`, steps: ['run:1800', 'end:returned', 'run:30', 'audit', 'result:{"reason":"destroyed","returned":false,"objectiveDone":false,"ringDistM":1234,"hpLeft":0}', 'run:10', 'audit'] },
  ]),
  // S6: ストア（殴り込みが開いた端末＝タブあり）。艇の装備の札の全部 → 交換（2 回押し）→ 外す → 殴り込みのタブの札 3 枚とドック 4 つ（v0.13.1 S1）→ 第 1 ドックの配備と第 2 隊の交換（補強が「After Dock 1」から値段へ）→ Title
  {
    name: 'store/tabs',
    query: 'title&lang=en&unlock&store=1&points=1234567&raidopen&seed=1',
    steps: [
      ARMED, 'goto:Store:{}', ARMED, 'audit', ...cardsAll(),
      'tapf:Store:cards.0', 'run:2', 'tapf:Store:action.main', 'run:2', 'audit', 'tapf:Store:action.main', ARMED, 'audit', 'tapf:Store:action.main', ARMED, 'audit',
      'tapf:Store:tabs.1', ARMED, 'audit', ...allyAll(),
      'tapf:Store:docks.0.btn', 'run:2', 'tapf:Store:action.main', 'run:2', 'tapf:Store:action.main', ARMED, 'audit', 'tapf:Store:cards.0', 'run:2', 'tapf:Store:action.main', 'run:2', 'tapf:Store:action.main', ARMED, 'audit', ...allyAll(),
      'tapf:Store:back', ARMED, 'audit',
    ],
  },
  // タブの無いストア（殴り込みが閉じている端末）・ご褒美の札・足りない点。艇の装備を全部持っている端末（装着中・外している）
  { name: 'store/plain', query: 'title&lang=en&unlock&store=1&points=5000&seed=1', steps: [ARMED, 'goto:Store:{}', ARMED, 'audit', ...cardsAll()] },
  { name: 'store/owned', query: 'title&lang=en&unlock&store=1&points=100000&raidopen&seed=1', storage: GEAR_STORE, steps: [ARMED, 'goto:Store:{}', ARMED, 'audit', ...cardsAll(), 'tapf:Store:cards.2', 'run:2', 'tapf:Store:action.main', ARMED, 'audit'] },
  // 点が 0 の店（殴り込みのタブ）と、編成の画面の「Add allies」から来た店（右上は「← Setup」→ 編成の画面）
  // v0.13.1 IP3-4b: まだ届いていない艦級の行の主ボタン「Go to Dock N」（押すとそのドックを選ぶ）
  { name: 'store/poor', query: 'title&lang=en&unlock&store=1&points=0&raidopen&seed=1', steps: [ARMED, 'goto:Store:{"tab":"ally"}', ARMED, 'audit', ...allyAll(), 'tapf:Store:raid.chips.3', 'run:2', 'tapf:Store:action.main', 'run:2', 'audit', 'tapf:Store:tabs.0', ARMED, 'audit', ...cardsAll()] },
  // v0.13.1 S2: 改装（第 1 ドック 駆逐艦 → 軽巡へ・第 3 ドック 重巡 → 水上機母艦へ〔改装の道の札で選ぶ〕・2 回押し・改装済み）と、改装した艦の並ぶ編成の画面
  {
    name: 'store/refits',
    query: 'title&lang=en&unlock&store=1&points=300000&raidopen&seed=1',
    storage: { ...REFIT_STORE, ...RAID_REACHED(3) },
    steps: [
      ARMED, 'goto:Store:{"tab":"ally"}', ARMED, 'audit', ...allyAll(),
      // v0.13.8: 重巡のドックの 2 択は改装の道の札で選ぶ（主ボタンは 1 つ）
      'tapf:Store:docks.2.btn', ARMED, 'audit', 'tapf:Store:raid.chips.4', 'run:2', 'audit', 'tapf:Store:action.main', 'run:2', 'audit', 'tapf:Store:action.main', ARMED, 'audit',
      'tapf:Store:docks.0.btn', ARMED, 'tapf:Store:action.main', 'run:2', 'audit', 'tapf:Store:action.main', ARMED, 'audit', ...allyAll(),
      'tapf:Store:back', ARMED,
    ],
  },
  // v0.13.1 IP3-4: 艦級の強化の途中の端末（CLASS_STORE）: 艦級のタブと強化の行を全部 → 軽巡のタブ → 応急修理（Lv3）を交換（2 回押し・同じ行のまま段の印が増える）→ もう一度全部 → Title
  {
    name: 'store/class',
    query: 'title&lang=en&unlock&store=1&points=300000&raidopen&seed=1',
    storage: { ...CLASS_STORE, ...RAID_REACHED(3) },
    steps: [
      ARMED, 'goto:Store:{"tab":"ally"}', ARMED, 'audit', ...allyAll(),
      'tapf:Store:raid.chips.1', 'run:2', 'tapf:Store:raid.rows.1.btn', ARMED, 'tapf:Store:action.main', 'run:2', 'audit', 'tapf:Store:action.main', 'run:8', 'audit', ARMED, 'audit', ...allyAll(),
      'tapf:Store:back', ARMED, 'audit',
    ],
  },
  // v0.13.9: 追加装備（艦級ごとに 5 枚の札）: 途中の端末で全部の札 → 戦艦の両用砲指揮装置と水上機母艦の誘導を交換（2 回押し・3 秒で戻る）→ もう一度全部。みな持っている端末と、足りない点の端末
  {
    name: 'store/fittings',
    query: 'title&lang=en&unlock&store=1&points=300000&raidopen&seed=1',
    storage: { ...FIT_STORE, ...RAID_REACHED(3) },
    steps: [
      ARMED, 'goto:Store:{"tab":"ally"}', ARMED, 'audit', ...allyAll(),
      'tapf:Store:raid.chips.3', 'run:2', 'tapf:Store:raid.rows.3.btn', ARMED, 'tapf:Store:action.main', 'run:2', 'audit', 'run:200', 'audit', 'tapf:Store:action.main', 'run:2', 'tapf:Store:action.main', 'run:8', 'audit', ARMED, 'audit',
      'tapf:Store:docks.0.btn', ARMED, 'tapf:Store:raid.chips.4', 'run:2', 'tapf:Store:raid.rows.3.btn', ARMED, 'tapf:Store:action.main', 'run:2', 'tapf:Store:action.main', 'run:8', 'audit', ARMED, 'audit', ...allyAll(),
      'tapf:Store:back', ARMED, 'audit',
    ],
  },
  { name: 'store/fittings-max', query: 'title&lang=en&unlock&store=1&points=9999999&raidopen&seed=1', storage: { ...FULL_STORE, ...RAID_REACHED(3) }, steps: [ARMED, 'goto:Store:{"tab":"ally"}', ARMED, 'audit', ...allyAll()] },
  { name: 'store/fittings-short', query: 'title&lang=en&unlock&store=1&points=11999&raidopen&seed=1', storage: { ...FIT_STORE, ...RAID_REACHED(3) }, steps: [ARMED, 'goto:Store:{"tab":"ally"}', ARMED, 'audit', ...allyAll()] },
  // v0.13.1 IP4-1: ドックの艦を買った艦級へ替える（CLASS_STORE の第 1 ドック＝軽巡・重巡・水上機母艦を持つ）: 第 1 ドックを選んで駆逐艦のタブ（主ボタン「Use Destroyer」）→ 押す
  // → 第 1 ドックは駆逐艦 → 全部の札 → 第 1 ドックで水上機母艦のタブ → 押して戻す・第 4 ドック（戦艦）で軽巡のタブ（替える先）→ 今の艦のタブで取り消し
  {
    name: 'store/switch',
    query: 'title&lang=en&unlock&store=1&points=300000&raidopen&seed=1',
    storage: { ...CLASS_STORE, ...RAID_REACHED(3) },
    steps: [
      ARMED, 'goto:Store:{"tab":"ally"}', ARMED, 'audit',
      'tapf:Store:docks.0.btn', ARMED, 'audit', 'tapf:Store:raid.chips.0', ARMED, 'audit', 'tapf:Store:action.main', ARMED, 'audit', ...allyAll(),
      'tapf:Store:docks.0.btn', ARMED, 'tapf:Store:raid.chips.4', ARMED, 'audit', 'tapf:Store:action.main', ARMED, 'audit',
      'tapf:Store:docks.3.btn', ARMED, 'tapf:Store:raid.chips.1', ARMED, 'audit', 'tapf:Store:raid.chips.3', ARMED, 'audit',
      'goto:RaidMenu:{}', ARMED, 'audit',
    ],
  },
  // v0.13.1 IP3-4: 艦級の強化を持つ端末の編成の画面（見出しの補強は駆逐艦の段だけ＝ui/raid-menu-texts の raidLabelUpgrades）
  { name: 'raidmenu/class', query: 'title&lang=en&raidopen&store=1&points=0&seed=1', storage: { ...CLASS_STORE, ...RAID_REACHED(3) }, steps: [ARMED, 'goto:RaidMenu:{}', ARMED, 'audit'] },
  { name: 'raidmenu/fittings', query: 'title&lang=en&raidopen&store=1&points=0&seed=1', storage: { ...FULL_STORE, ...RAID_REACHED(3) }, steps: [ARMED, 'goto:RaidMenu:{}', ARMED, 'audit'] }, // v0.13.9: 見出しの「+3 more」
  { name: 'raidmenu/refits', query: 'title&lang=en&raidopen&store=1&points=0&seed=1', storage: { ...REFIT_STORE, ...RAID_REACHED(3) }, steps: [ARMED, 'goto:RaidMenu:{}', ARMED, 'audit', 'tapf:RaidMenu:dockBtns.3', 'run:1', 'audit'] },
  { name: 'store/from-raid', query: 'title&lang=en&raidopen&raidown=2,1&store=1&points=50000&seed=1', storage: RAID_REACHED(3), steps: [ARMED, 'goto:Store:{"tab":"ally","back":"RaidMenu"}', ARMED, 'audit', 'tapf:Store:back', ARMED, 'audit'] },
  // S6: 編成の画面（届いた面 25・8 隊＋駆逐艦 3・艇の装備＝「Gear: Custom」）: 全体方針 5 つ・1 → 10 → 18 → 25 面・隊の矢印とドックの入り切り（v0.13.1 S1）・装備の入れ替え。手持ち 1 隊の端末
  {
    name: 'raidmenu/own83',
    query: 'title&lang=en&raidopen&raidown=8,3&store=1&points=50000&seed=1',
    storage: { ...RAID_REACHED(25), ...GEAR_STORE },
    steps: [
      ARMED, 'goto:RaidMenu:{}', ARMED, 'audit', ...[0, 1, 2, 3, 4].flatMap((d) => [`tapf:RaidMenu:doctrineBtns.${d}`, 'run:2', 'audit']),
      ...Array.from({ length: 9 }, () => ['tapf:RaidMenu:stageNext', 'run:1']).flat(), 'audit', ...Array.from({ length: 8 }, () => ['tapf:RaidMenu:stageNext', 'run:1']).flat(), 'audit',
      ...Array.from({ length: 7 }, () => ['tapf:RaidMenu:stageNext', 'run:1']).flat(), 'audit', 'tapf:RaidMenu:stagePrev', 'run:1', 'audit',
      'tapf:RaidMenu:squadPrev', 'run:1', 'tapf:RaidMenu:squadPrev', 'run:1', 'tapf:RaidMenu:dockBtns.2', 'run:1', 'audit', 'tapf:RaidMenu:dockBtns.0', 'run:1', 'audit', 'tapf:RaidMenu:loadoutBtn', 'run:2', 'audit', 'tapf:RaidMenu:loadoutBtn', 'run:2', 'audit',
    ],
  },
  { name: 'raidmenu/own1', query: 'title&lang=en&raidopen&raidown=1,0&seed=1', storage: RAID_REACHED(4), steps: [ARMED, 'goto:RaidMenu:{}', ARMED, 'audit', ...Array.from({ length: 3 }, () => ['tapf:RaidMenu:stageNext', 'run:1', 'audit']).flat()] },
  // S6: 殴り込みの戦闘の HUD（上中央の 2〜4 行目・右下の速さ・端の印・ボタン）。1 面は機銃で人の操縦（Manual）→［切替］で第 2 隊に乗る、10 面は夜の水上機（照明弾と爆弾）、
  // 18 面は旗艦の札（武蔵が護衛）と左上の「[Custom]」と一時停止
  { name: 'raid/s1', query: 'raid=1&lang=en&seed=1', steps: ['run:120', 'audit', 'run:600', 'audit', 'input:gunHeld:true', 'run:30', 'audit', 'input:gunHeld:false', 'input:switchTap:true', 'run:30', 'audit', 'run:1200', 'audit', 'run:1200', 'audit'] },
  { name: 'raid/s10air', query: 'raid=10&raidforce=8,3&lang=en&seed=1&airnow', steps: ['run:120', 'audit', ...Array.from({ length: 6 }, () => ['run:600', 'audit']).flat(), 'raid:dawn', 'untilend:600', 'run:10', 'audit'] },
  // v0.13.1 S2: 改装した友軍艦（軽巡・重巡・戦艦・水上機母艦）とブラックキャットの夜と、夜の終わりの板の改装の行
  { name: 'raid/refits', query: 'raid=10&raidforce=8,4&tiers=cl,ca,bb,av&lang=en&seed=1', steps: ['run:120', 'audit', 'run:900', 'audit', 'run:900', 'audit', 'raid:win', 'untilend:3600', 'run:10', 'audit'] },
  { name: 'raid/s18', query: 'raid=18&raidforce=8,3&custom=all&lang=en&seed=1', steps: ['run:120', 'audit', 'run:900', 'audit', 'run:900', 'audit', 'call:RaidHud:pause.open', 'run:30', 'audit'] },
  // S6: 夜の終わりの板（夜明け・勝利と次の面が開いた行とストアの行・弾薬庫の誘爆の題・撃ち尽くしと水上機の行・全滅）
  raidEnd('raid=1&seed=1&store=1&points=1000', 'dawn'),
  raidEnd('raid=1&seed=1&store=1&points=1000', 'win'),
  raidEnd('raid=18&raidforce=8,3&seed=1', 'winmag'),
  raidEnd('raid=10&raidforce=8,3&seed=1&store=1&points=5000', 'spent'),
  raidEnd('raid=1&raidforce=1,0&seed=1', 'wiped'),
];

/** S6: 殴り込みの決着を作る（screens-ab の poke の raidDawn・raidWin・raidSpent・raidWiped と同じ＝次の固定ステップで core/raid-world の本当の道） */
function raidPoke(o) {
  const b = window.__hl.battle();
  if (!b || b.w.end !== 0) return false;
  if (o.kind === 'dawn') b.w.nowS = b.w.setup.stage.durationS - 1e-6;
  else if (o.kind === 'win' || o.kind === 'winmag') {
    b.w.ships[0].sinking = true;
    if (o.kind === 'winmag') b.w.magazineBoom = true;
  } else if (o.kind === 'spent' || o.kind === 'wiped') {
    for (const x of b.w.boats) {
      x.torpedoesLeft = 0;
      if (o.kind === 'wiped') x.damage.hp = 0;
    }
    for (const a of b.w.allies) a.torpedoesLeft = 0;
  } else return false;
  return true;
}

/** S6: 夜の終わりの板（RaidHud の endPanel）が出るまで回す（max フレームまで） */
function untilRaidEnd(o) {
  const has = () => { const h = window.__game.scene.getScene('RaidHud'); return !!(h && h.endPanel); };
  for (let i = 0; i < o.max && !has(); i++) window.__hl.frame(o.f);
  return has();
}

/** S6: 共有の InputState に書く（機銃の押し続け・［切替］の 1 回） */
function setInput(o) {
  const i = window.__game.registry.get('inputState');
  if (!i) return false;
  i[o.field] = o.value;
  return true;
}

/** 任務を終える（MissionScene の endMission＝本当の終わりの道） */
function endMissionNow(o) {
  const m = window.__game.scene.getScene('Mission');
  if (!m || !window.__game.scene.isActive('Mission')) return false;
  m.endMission(o.reason);
  return true;
}

/** 今の Result の材料に 1 段の深さで重ねて作り直す（screens-ab の resultMod と同じ作法。NaN は JSON に無いので null を NaN に） */
function resultMod(o) {
  const s = window.__game.scene.getScene('Result');
  if (!s || !window.__game.scene.isActive('Result')) return false;
  const r = structuredClone(s.result);
  const fix = (v) => (v === null ? NaN : Array.isArray(v) ? v.map(fix) : v);
  for (const [k, v] of Object.entries(o.mod)) {
    if (v && typeof v === 'object' && !Array.isArray(v) && r[k] && typeof r[k] === 'object') Object.assign(r[k], v);
    else r[k] = fix(v);
  }
  s.scene.restart(r);
  return true;
}

/** シーンの関数を呼ぶ（'pause.open' のような道） */
function callPath(o) {
  const s = window.__game.scene.getScene(o.key);
  const parts = o.path.split('.');
  let owner = s;
  for (const p of parts.slice(0, -1)) owner = owner ? owner[p] : undefined;
  const fn = owner && owner[parts[parts.length - 1]];
  if (typeof fn !== 'function') return false;
  fn.call(owner);
  return true;
}

/** 画面を替える（今動いている最初のシーンの ScenePlugin.start＝本当の遷移と同じ） */
function gotoScene(o) {
  const g = window.__game;
  const from = g.scene.getScenes(true)[0];
  if (from) from.scene.start(o.key, o.data);
  else g.scene.start(o.key, o.data);
  return true;
}

function tapField(o) {
  const s = window.__game.scene.getScene(o.key);
  let b = s;
  for (const p of o.field.split('.')) b = b ? b[/^\d+$/.test(p) ? Number(p) : p] : undefined;
  const rect = b && b.rect;
  if (!rect) return false;
  if (b.armed === false) return false; // MenuButton はまだ押せない（開いて MENU_INPUT_DELAY_MS の前）＝押しても何も起きない
  const ptr = { id: 94, wasCanceled: false };
  rect.emit('pointerdown', ptr);
  rect.emit('pointerup', ptr);
  return true;
}

async function runCase(browser, base, c, width) {
  const init = c.storage ? `(() => { try { const s = ${JSON.stringify(c.storage)}; for (const k of Object.keys(s)) localStorage.setItem(k, s[k]); } catch {} })();` : undefined;
  // 開いて待つ画面: Title（&title）・殴り込み（raid=）・任務（mission=）
  const { page, ctx, errors } = await openGame(browser, base, c.query, { width, title: c.query.startsWith('title'), raid: c.query.startsWith('raid='), ...(init ? { init } : {}) });
  const bad = [];
  const snaps = {};
  const bottoms = [];
  let texts = 0;
  try {
    for (const st of c.steps) {
      const [op, arg] = st.split(':');
      if (op === 'run') await run(page, Number(arg));
      else if (op === 'audit') {
        // v0.13.6: Result は表の面と戦闘記録の 2 回（重なり・余白・16 px・描かれていない行は result-page.mjs の resultFaults）
        const result = await page.evaluate(() => window.__hl.resultFinish());
        if (result) for (const x of await page.evaluate(() => window.__hl.resultFaults())) bad.push(`Result ${x}`);
        for (const log of result ? [true, false] : [false]) {
          if (result) await page.evaluate((v) => window.__hl.resultShow(v), log);
          const r = await page.evaluate(auditPage, { scenes: SCENES, world: WORLD_SCENES, allowed: ALLOWED_JA });
          bad.push(...r.out);
          texts += r.texts;
          if (r.texts === 0) bad.push('Text が 1 つも無い（画面に届いていない）');
        }
        const b = await page.evaluate(briefBlocks, BRIEF_READ); // v0.13.5: 出撃準備は塊の名で読み、重なり・画面の端・16 px・右の柱も見る
        if (b.active) {
          bad.push(...b.bad);
          bottoms.push(b.blocks['brief-history']?.bottom ?? 0);
        }
      } else if (op === 'tap') { if (!(await page.evaluate(tapNamed, { key: 'Title', name: arg }))) bad.push(`押せない ${arg}`); }
      else if (op === 'tap-field') { if (!(await page.evaluate(tapField, { key: 'Title', field: arg }))) bad.push(`押せない ${arg}`); }
      else if (op === 'tapf') { const [key, field] = [arg, st.split(':')[2]]; if (!(await page.evaluate(tapField, { key, field }))) bad.push(`押せない ${key}.${field}`); }
      else if (op === 'call') { const [key, path] = [arg, st.split(':')[2]]; if (!(await page.evaluate(callPath, { key, path }))) bad.push(`呼べない ${key}.${path}`); }
      else if (op === 'goto') { const json = st.slice(st.indexOf(':', 5) + 1); await page.evaluate(gotoScene, { key: arg, data: JSON.parse(json) }); }
      else if (op === 'end') { if (!(await page.evaluate(endMissionNow, { reason: arg }))) bad.push(`終えられない ${arg}`); }
      else if (op === 'result') { if (!(await page.evaluate(resultMod, { mod: JSON.parse(st.slice(7)) }))) bad.push('Result が無い'); }
      else if (op === 'raid') { if (!(await page.evaluate(raidPoke, { kind: arg }))) bad.push(`決着を作れない ${arg}`); }
      else if (op === 'untilend') { if (!(await page.evaluate(untilRaidEnd, { max: Number(arg), f: FRAME }))) bad.push('夜の終わりの板が出ない'); }
      else if (op === 'input') { if (!(await page.evaluate(setInput, { field: arg, value: JSON.parse(st.split(':')[2]) }))) bad.push(`入力に書けない ${arg}`); }
      else if (op === 'snap') snaps[arg] = await page.evaluate(titleSnap);
      else if (op === 'same') { const [a, b] = arg.split(','); if (snaps[a] !== snaps[b]) bad.push(`往復で Title が変わった（${a} と ${b}）`); }
    }
    if (SHOTS) { await page.evaluate(() => window.__hl.render()); await page.screenshot({ path: join(SHOTS, `${c.name.replace(/\//g, '-')}-w${width}.png`) }); }
  } catch (e) {
    bad.push(`例外 ${String(e && e.message ? e.message : e)}`);
  } finally {
    await ctx.close();
  }
  return { name: `${c.name}/w${width}`, bad: [...new Set(bad)], errors, texts, bottom: bottoms.length ? Math.max(...bottoms) : null };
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
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${r.name}（字 ${r.texts}${r.bottom !== null ? `・史実メモの下端の最大 ${r.bottom.toFixed(1)}` : ''}）${ok ? '' : `\n  ${[...r.bad, ...r.errors.map((e) => `page error ${e}`)].join('\n  ')}`}`);
}
console.log(`cases ${res.length} ok ${res.length - fail} fail ${fail}（${((Date.now() - t0) / 1000).toFixed(1)} 秒）`);
await browser.close();
await sv.close();
process.exit(fail > 0 ? 1 : 0);
