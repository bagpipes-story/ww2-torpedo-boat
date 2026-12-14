// 英語の画面の網（v0.11.0 S1。CLAUDE.md §2「言語（英語版）」の Done「英語を選ぶと全部の画面の文が英語で画面に収まる」）: 英語で画面を開き、動いている全部のシーンの
// Text に漢字・かなが無い（言語のボタンの「日本語」だけは良い）・画面の左右の内・ボタンの四角に中心のある字は四角の内・縮めた字は 16 px 以上を見る。
// ?debug の時に Boot が出す window.__langEarly（Boot が言語を決める前に isEn・pick を呼んだ数）が 0 かも見る（Node で読めない Phaser の module の import の時の呼び出し）。
// 切り替えの道: 日本語で開いて言語のボタンを押す → 英語の Title（同じ網）→ もう一度押す → 日本語の Title が初めの日本語の Title と同じ（言語を替えても日本語に英語が残らない・
// 日本語の間に覚えた物に英語が混ざらない）。段ごとに件を足す（S1 は Title。S2 は Briefing の 13 任務 × 難易度 × 史実モード・金の杯・装備の切り替えと一時停止）。
// S2: Briefing は史実メモの下端（値の列の字の下端の一番下）が出撃のボタンの上 8 px（576）より上かも見る（英語は 20 px の行・18 px の史実メモ）。
// S3a: 任務の共通の HUD（us_02 の夜と夜明けの帯・jp_06 の夜明けの空襲）。任務の固有の文（僚艇・大発・レーダー・救助・揚陸など）は S4・S5 で件を足す。
// S3b: Result（us_02 と jp_06 を本当の endMission で終える＋材料を書き換えて作り直す＝沈没と帰投地点まで・達成と杯・ストアの点とご褒美・乗員・暴風・味方機・水上機・夜明けの行）。
// S4a: jp_01（ノーマル・ハード）・jp_02・jp_05 の HUD と Result（輸送隊・隼艇・米PT・機関・夜の哨戒機の文と世界の札・端の印）。S4a の後: us_01 の僚艇。S4b: jp_03・jp_04（ノーマルとハード）の HUD と Result。S5: us_03〜us_07（ノーマルとハード）と史実モードの HUD と Result。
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
    const rects = s.children.list.filter((x) => x.type === 'Rectangle' && x.visible && x.input && x.width < gw * 0.9);
    for (const t of s.children.list) {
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
      const r = rects.find((b) => Math.abs(b.x - cx) <= b.width / 2 && Math.abs(b.y - cy) <= b.height / 2);
      if (r && (left < r.x - r.width / 2 - 0.5 || left + w > r.x + r.width / 2 + 0.5)) out.push(`ボタンの外へはみ出す ${label}（${left.toFixed(0)}〜${(left + w).toFixed(0)}・四角 ${(r.x - r.width / 2).toFixed(0)}〜${(r.x + r.width / 2).toFixed(0)}）`);
    }
  }
  if (typeof window.__langEarly === 'number' && window.__langEarly !== 0) out.push(`Boot が言語を決める前に isEn・pick を ${window.__langEarly} 回呼んだ`);
  // Briefing の値の列（x = BRIEF_VALUE_X）の字の下端の一番下（史実メモ）
  const b = g.scene.getScene('Briefing');
  if (b && g.scene.isActive('Briefing')) {
    let bottom = 0;
    for (const t of b.children.list) if (t.type === 'Text' && t.visible && t.text !== '' && Math.abs(t.x - o.briefValueX) < 0.5) bottom = Math.max(bottom, t.y + t.height * t.scaleY);
    if (bottom > o.briefBodyMaxY + 0.01) out.push(`Briefing の史実メモの下端 ${bottom.toFixed(1)} > ${o.briefBodyMaxY}`);
    if (bottom < 148) out.push(`Briefing の値の列（x ${o.briefValueX}）の字が見つからない（下端 ${bottom.toFixed(1)}）`); // 列を動かしたら台本の値も直す
    out.push(`#bottom ${bottom.toFixed(1)}`);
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

/** Title の物の写し（言語のボタンも含む。切り替えの往復の比べ） */
function titleSnap() {
  return JSON.stringify(window.__hl.objects('Title', { shapes: true }));
}

const run = (page, n) => page.evaluate(({ n, f }) => { for (let i = 0; i < n; i++) window.__hl.frame(f); }, { n, f: FRAME });

/** Briefing の値の列の x と史実メモの下端の上限（menu-config の BRIEF_VALUE_X・出撃のボタンの上端 584 − 8） */
const BRIEF_VALUE_X = 160;
const BRIEF_BODY_MAX_Y = 576;
const MISSIONS = ['us_01', 'us_02', 'us_03', 'us_04', 'us_05', 'us_06', 'us_07', 'jp_01', 'jp_02', 'jp_03', 'jp_04', 'jp_05', 'jp_06'];
/** ハードの違いの無い任務（Briefing の副題は「Hard (no change)」） */
const SAME_HARD = ['jp_02', 'jp_05'];
const brief = (id, seed, hard, hist) => `goto:Briefing:${JSON.stringify({ missionId: id, seed, hard, historical: hist })}`;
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

/** 件: name・query・steps（'audit'・'tap:<名>'・'run:<n>'・'snap:<名>'・'same:<名>,<名>'・'goto:<シーン>:<JSON>'・'call:<シーン>:<関数の道>'・'tapf:<シーン>:<物の道>'） */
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
    steps: ['run:30', ...[[1, false, false], [1, true, false], [1, false, true], [1, true, true], [2, false, false], [2, true, true]].flatMap(([seed, hard, hist]) => (hard && SAME_HARD.includes(id) && seed === 2 ? [] : [brief(id, seed, hard, hist), 'run:20', 'audit']))],
  })),
  // 金の杯（ハード × 史実 × デフォルトで達成）
  { name: 'brief-ach', query: 'title&lang=en&unlock&achieved=all:hardhist&seed=1', steps: ['run:30', ...MISSIONS.flatMap((id) => [brief(id, 1, true, true), 'run:20', 'audit'])] },
  // 装備: カスタム ⇄ デフォルト（米の艇の任務だけ出る）
  { name: 'brief-gear', query: 'title&lang=en&store=1&points=100000&seed=1', storage: GEAR_STORE, steps: ['run:30', ...['us_01', 'us_02', 'us_03', 'us_04', 'us_05', 'us_06', 'us_07'].flatMap((id) => [brief(id, 1, false, false), 'run:20', 'audit', 'tapf:Briefing:loadoutBtn', 'run:20', 'audit', 'tapf:Briefing:loadoutBtn', 'run:20', 'audit'])] },
  // 見越し点の一番長い英語（3 任務を終えてマーカーが入＝「Lead marker available (lead marker + time in 3 more missions)」）で条件の行が一番長い任務
  { name: 'brief-aim3', query: 'title&lang=en&sorties=3&seed=1', steps: ['run:30', ...['us_04', 'us_05', 'us_06', 'jp_04'].flatMap((id) => [brief(id, 1, false, false), 'run:20', 'audit', brief(id, 12345, true, false), 'run:20', 'audit'])] },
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
];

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
        const r = await page.evaluate(auditPage, { scenes: SCENES, world: WORLD_SCENES, allowed: ALLOWED_JA, briefValueX: BRIEF_VALUE_X, briefBodyMaxY: BRIEF_BODY_MAX_Y });
        for (const x of r.out) if (x.startsWith('#bottom ')) bottoms.push(Number(x.slice(8))); else bad.push(x);
        texts += r.texts;
        if (r.texts === 0) bad.push('Text が 1 つも無い（画面に届いていない）');
      } else if (op === 'tap') { if (!(await page.evaluate(tapNamed, { key: 'Title', name: arg }))) bad.push(`押せない ${arg}`); }
      else if (op === 'tap-field') { if (!(await page.evaluate(tapField, { key: 'Title', field: arg }))) bad.push(`押せない ${arg}`); }
      else if (op === 'tapf') { const [key, field] = [arg, st.split(':')[2]]; if (!(await page.evaluate(tapField, { key, field }))) bad.push(`押せない ${key}.${field}`); }
      else if (op === 'call') { const [key, path] = [arg, st.split(':')[2]]; if (!(await page.evaluate(callPath, { key, path }))) bad.push(`呼べない ${key}.${path}`); }
      else if (op === 'goto') { const json = st.slice(st.indexOf(':', 5) + 1); await page.evaluate(gotoScene, { key: arg, data: JSON.parse(json) }); }
      else if (op === 'end') { if (!(await page.evaluate(endMissionNow, { reason: arg }))) bad.push(`終えられない ${arg}`); }
      else if (op === 'result') { if (!(await page.evaluate(resultMod, { mod: JSON.parse(st.slice(7)) }))) bad.push('Result が無い'); }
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
