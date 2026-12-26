// 殴り込みモード（v0.10.1 S1a）の戦闘の HUD の文（純粋な関数。Phaser 非依存・tests/raid-lines が node で読む）: 上中央 2 行目（面・方針・夜明けまで）・3 行目の出来事・4 行目の乗っている隊・
// 右下の速さ・夜の終わりの板の題と行。文は値が変わった時だけ組む（呼ぶ側の ui/raid-hud が鍵を比べる）。実在の人物は出さない（CLAUDE.md §11）。
import { RAID_DOCTRINE_AUTO, RAID_ROLE_ASSAULT, RAID_ROLE_DECOY, RAID_ROLE_FLANK, RAID_ROLE_STEALTH, RAID_ROLE_WAVE } from '../core/raid-data';
import {
  RAID_EV_AIR_BOMB_HIT, RAID_EV_AIR_DOWN, RAID_EV_AIR_FLARE, RAID_EV_AIR_FLARE_ME, RAID_EV_AIR_GROUNDED, RAID_EV_AIR_LAUNCH, RAID_EV_AIR_RUN_ME, RAID_EV_ALLY_SUNK, RAID_EV_ALLY_TORPEDOED, RAID_EV_AUTO, RAID_EV_CAT_ARRIVE, RAID_EV_CAT_RECALL, RAID_EV_TENDER_ATTACK, RAID_EV_BOARD, RAID_EV_BOAT_SUNK, RAID_EV_DAWN_RUSH, RAID_EV_DOCTRINE, RAID_EV_DOCTRINE_SET, RAID_EV_ENEMY_TORPEDO, RAID_EV_ESCORT_DUD, RAID_EV_ESCORT_HIT, RAID_EV_ESCORT_SUNK,
  RAID_EV_FLAG_CALL, RAID_EV_FLAG_DUD, RAID_EV_FLAG_HIT, RAID_EV_FLAG_SUNK, RAID_EV_LAUNCH, RAID_EV_MANUAL, RAID_EV_SHOT_DOWN, RAID_EV_SONAR, RAID_EV_STAR,
} from '../core/raid-events';
import type { RaidEndNote } from '../core/raid-progress';
import type { RaidStoreNote } from '../core/raid-allies';
import { formatPoints } from './store-texts';
import { DOCK_CLASS_JA } from '../config/store-dock-config';
import { RAID_TIER_IDS } from '../core/raid-refit';
import { RAID_END_DAWN, RAID_END_SPENT, RAID_END_WIN, RAID_END_WIPED, RAID_FLAGSHIP, RAID_PH_ATTACK, RAID_PH_GONE, RAID_PH_LOST, RAID_PH_WITHDRAW, type RaidWorld } from '../core/raid-types';

/** 全体方針の名（RAID_DOCTRINE_* の順＝data の doctrines.enabled） */
export const RAID_DOCTRINE_JA: readonly string[] = ['強襲', '陽動＋奇襲', '包囲連携', '波状攻撃', '自動'];
/** 隊の役の名（RAID_ROLE_*） */
const ROLE_JA: Readonly<Record<number, string>> = { [RAID_ROLE_ASSAULT]: '強襲', [RAID_ROLE_STEALTH]: '奇襲', [RAID_ROLE_DECOY]: '陽動', [RAID_ROLE_FLANK]: '側面', [RAID_ROLE_WAVE]: '波状' };

/** 出来事の調子（色は ui/raid-hud）: ふつう・よい知らせ・悪い知らせ */
export const RAID_TONE_INFO = 0;
export const RAID_TONE_GOOD = 1;
export const RAID_TONE_BAD = 2;

/** 秒 → 「6:12」（切り上げ・0 未満は 0:00） */
export function raidClockJa(leftS: number): string {
  const s = Math.max(0, Math.ceil(leftS));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** 方針の名（自動は今選んでいる方針を括弧で） */
export function raidDoctrineLineJa(doctrine: number, autoPick: number): string {
  const name = RAID_DOCTRINE_JA[doctrine] ?? '';
  return doctrine === RAID_DOCTRINE_AUTO ? `${name}（${RAID_DOCTRINE_JA[autoPick] ?? ''}）` : name;
}

/** 面の呼び名: 「1 面 前衛の艦隊」（6 面からの伸びは data に名が無い＝「7 面」だけ） */
export function raidStageJa(stage: number, stageNameJa: string): string {
  return stageNameJa === '' ? `${stage} 面` : `${stage} 面 ${stageNameJa}`;
}

/** 2 行目: 「1 面 前衛の艦隊 ・ 方針 自動（陽動＋奇襲） ・ 夜明けまで 6:12」 */
export function raidTopLineJa(stage: number, stageNameJa: string, doctrine: number, autoPick: number, leftS: number): string {
  return `${raidStageJa(stage, stageNameJa)} ・ 方針 ${raidDoctrineLineJa(doctrine, autoPick)} ・ 夜明けまで ${raidClockJa(leftS)}`;
}

/** 隊が方針で動いている時の様子（役か段） */
export function raidSquadDoingJa(role: number, phase: number): string {
  if (phase === RAID_PH_LOST) return '全滅';
  if (phase === RAID_PH_GONE) return '離脱した';
  if (phase === RAID_PH_WITHDRAW) return '離脱中';
  if (phase === RAID_PH_ATTACK) return '雷撃';
  return ROLE_JA[role] ?? '';
}

/** 4 行目: 「第 1 隊 自動（奇襲） ・ 艇 3/3 ・ 魚雷 12 本」／人の操縦は「第 1 隊 操縦中 ・ …」。squad が -1（乗れる隊が無い）は「乗れる隊なし」 */
export function raidSquadLineJa(squad: number, manual: boolean, role: number, phase: number, active: number, perSquad: number, torpedoes: number): string {
  if (squad < 0) return '乗れる隊なし';
  return `第 ${squad + 1} 隊 ${manual ? '操縦中' : `自動（${raidSquadDoingJa(role, phase)}）`} ・ 艇 ${active}/${perSquad} ・ 魚雷 ${torpedoes} 本`;
}

/** 右下: 「24 kt ・ 針路 045°」 */
export function raidSpeedLineJa(kt: number, headingDeg: number): string {
  const h = ((Math.round(headingDeg) % 360) + 360) % 360;
  return `${Math.round(kt)} kt ・ 針路 ${String(h).padStart(3, '0')}°`;
}

/** v0.10.4 S0: 護衛の艦種の名詞（core/raid-events の RAID_SHIP_CLASS_IDS の番号。知らない番号は駆逐艦） */
const ESCORT_NOUN_JA: readonly string[] = ['駆逐艦', '軽巡', '重巡', '戦艦', '水上機母艦']; // 水上機母艦は v0.10.4 S2c（日進）
export const raidEscortNounJa = (code: number): string => ESCORT_NOUN_JA[code] ?? ESCORT_NOUN_JA[0]!;

/** 出来事の文（core/raid-events の種類と a・b） */
export function raidEventJa(kind: number, a: number, b: number): string {
  switch (kind) {
    case RAID_EV_FLAG_HIT: return `旗艦に命中 ${a}/${b}`;
    case RAID_EV_FLAG_DUD: return '旗艦に命中（不発）';
    case RAID_EV_ESCORT_HIT: return `護衛の${raidEscortNounJa(b)}に命中`;
    case RAID_EV_ESCORT_DUD: return `護衛の${raidEscortNounJa(b)}に命中（不発）`;
    case RAID_EV_ESCORT_SUNK: return `${a % 2 === 1 ? '弾薬庫が誘爆！ ' : ''}護衛の${raidEscortNounJa(a >> 1)}を撃沈`;
    case RAID_EV_FLAG_SUNK: return a === 1 ? '弾薬庫が誘爆！ 旗艦撃沈' : '旗艦撃沈！';
    case RAID_EV_BOAT_SUNK: return `第 ${a + 1} 隊の艇が沈没（残り ${b} 隻）`;
    case RAID_EV_ALLY_SUNK: return `味方の${allyClassJa(b)} ${a + 1} 番艦が沈没`;
    case RAID_EV_SHOT_DOWN: return '魚雷が敵の銃撃で爆発';
    case RAID_EV_LAUNCH: return a < 0 ? (b === 0 ? '味方の駆逐艦が雷撃' : `味方の${allyClassJa(b)}が雷撃`) : `第 ${a + 1} 隊が雷撃`;
    case RAID_EV_BOARD: return `第 ${a + 1} 隊に乗った（スティックか魚雷で操縦）`;
    case RAID_EV_MANUAL: return `第 ${a + 1} 隊を操縦`;
    case RAID_EV_AUTO: return `第 ${a + 1} 隊を方針に戻した`;
    case RAID_EV_DOCTRINE: return `自動: ${RAID_DOCTRINE_JA[a] ?? ''}へ切り替え`;
    case RAID_EV_ENEMY_TORPEDO: return b === 1 ? '敵の駆逐艦が味方の艦へ雷撃' : '敵の駆逐艦が味方の駆逐艦へ雷撃';
    case RAID_EV_ALLY_TORPEDOED: return (b & 1) === 1 ? `味方の${allyClassJa(b >> 1)} ${a + 1} 番艦に魚雷（不発）` : `味方の${allyClassJa(b >> 1)} ${a + 1} 番艦に魚雷が命中`;
    case RAID_EV_CAT_ARRIVE: return 'ブラックキャットが敵艦隊の上空へ（照明弾と爆撃）'; // v0.13.1 IP6（ユーザーの言葉 2026-12-22「（照明弾と爆撃）にしてください」。前は「照明弾と嫌がらせ」）
    case RAID_EV_CAT_RECALL: return 'ブラックキャットが基地へ帰投';
    case RAID_EV_TENDER_ATTACK: return '水上機母艦が砲撃に向かう';
    // v0.13.9: 友軍艦の追加装備（水中聴音・星弾・魚雷艇の誘導）
    case RAID_EV_SONAR: return `駆逐艦 ${a + 1} 番艦が魚雷を聞きつけて転舵`;
    case RAID_EV_STAR: return '軽巡が星弾で敵艦を照らした';
    case RAID_EV_FLAG_CALL: return 'ブラックキャットが旗艦を照らした — 突撃の好機';
    case RAID_EV_DOCTRINE_SET: return `方針を${RAID_DOCTRINE_JA[a] ?? ''}に替えた（寄る前の隊から）`;
    case RAID_EV_DAWN_RUSH: return '夜明けが近い: 待っていた隊が突撃';
    case RAID_EV_AIR_LAUNCH: return '敵の水上機が発進（航跡を狙う）';
    case RAID_EV_AIR_FLARE: return a < 0 ? '照明弾！' : `照明弾！ 第 ${a + 1} 隊が照らされた`;
    case RAID_EV_AIR_BOMB_HIT: return a < 0 ? '水上機の爆弾が命中' : `水上機の爆弾が第 ${a + 1} 隊に命中`;
    case RAID_EV_AIR_GROUNDED: return `水上機を積む艦が沈んだ（${a} 機が飛べない）`;
    case RAID_EV_AIR_DOWN: return '水上機を撃墜！';
    case RAID_EV_AIR_FLARE_ME: return '照明弾！';
    case RAID_EV_AIR_RUN_ME: return '爆撃進路！ 転舵でかわせ';
    default: return '';
  }
}

/** 出来事の調子 */
export function raidEventTone(kind: number): number {
  switch (kind) {
    case RAID_EV_FLAG_HIT: case RAID_EV_ESCORT_HIT: case RAID_EV_ESCORT_SUNK: case RAID_EV_FLAG_SUNK: case RAID_EV_AIR_GROUNDED: case RAID_EV_AIR_DOWN: case RAID_EV_CAT_ARRIVE: case RAID_EV_SONAR: case RAID_EV_STAR: case RAID_EV_FLAG_CALL: return RAID_TONE_GOOD;
    case RAID_EV_BOAT_SUNK: case RAID_EV_ALLY_SUNK: case RAID_EV_SHOT_DOWN: case RAID_EV_ENEMY_TORPEDO: case RAID_EV_ALLY_TORPEDOED: case RAID_EV_AIR_FLARE: case RAID_EV_AIR_BOMB_HIT: case RAID_EV_AIR_FLARE_ME: case RAID_EV_AIR_RUN_ME: return RAID_TONE_BAD;
    default: return RAID_TONE_INFO;
  }
}

/** 夜の終わりの板の題 */
export function raidEndTitleJa(end: number, magazine: boolean): string {
  if (end === RAID_END_WIN) return magazine ? '勝利 — 旗艦撃沈（弾薬庫の誘爆）' : '勝利 — 旗艦撃沈';
  if (end === RAID_END_DAWN) return '夜明け — 旗艦を逃した';
  if (end === RAID_END_SPENT) return '魚雷を撃ち尽くした — 旗艦は健在';
  if (end === RAID_END_WIPED) return '全滅';
  return '';
}

/** 夜の終わりの板の水上機の数（v0.10.4 S2b）。v0.13.9: byShips は撃墜のうち重巡の VT 信管の分（乗っている隊の機銃の分を除く） */
export interface RaidEndAir {
  readonly flares: number;
  readonly bombs: number;
  readonly bombHits: number;
  readonly downed: number;
  readonly byShips?: number;
}

/** 夜の終わりの板の数（ui/raid-end-panel が渡す。世界の記録から） */
export interface RaidEndCounts {
  readonly stage: number;
  readonly stageNameJa: string;
  readonly doctrine: number;
  readonly autoPick: number;
  readonly endS: number;
  /** 旗艦への魚雷の命中（v0.13.1 IP3-3b: 砲と爆弾の魚雷 1 本ぶん flagGun・v0.13.9: 大型弾頭で余計に数えた flagWarhead は含まない＝板の「旗艦への命中」は 3 つの和） */
  readonly flagHits: number;
  readonly flagHitsToSink: number;
  readonly fired: number;
  readonly hits: number;
  readonly shotDown: number;
  readonly escortsSunk: number;
  readonly escorts: number;
  readonly boatsSunk: number;
  readonly boats: number;
  readonly alliesSunk: number;
  readonly allies: number;
  /** v0.10.4 S2b: 夜の水上機（水上機のいない面は null）＝照明弾・投下した爆弾・艇に当たった爆弾・撃墜 */
  readonly air?: RaidEndAir | null;
  /** v0.13.1 S2: 駆逐艦でない味方の艦がいる（「友軍艦」）・旗艦への砲撃の魚雷の本数ぶん・ブラックキャットの航過（水上機母艦のいない夜は null）。古い数（tests）は省ける */
  readonly alliesMixed?: boolean;
  readonly flagGun?: number;
  readonly catRuns?: number | null;
  /** v0.13.1 IP2: ブラックキャットの爆弾が敵の艦に当たった数（水上機母艦のいない夜は省く） */
  readonly catBombHits?: number;
  /** v0.13.9: 大型弾頭で旗艦に余計に数えた本数・友軍艦の追加装備が働いた数（水中聴音の転舵・星弾・ブラックキャットが求めで旗艦を照らした数）。古い数（tests）は省ける */
  readonly flagWarhead?: number;
  readonly sonarTurns?: number;
  readonly starShells?: number;
  readonly flagCalls?: number;
}

/** v0.10.4 S2b: 夜の終わりの板の水上機の行（ユーザーの答え「結果の板も入れてください」） */
export function raidEndAirLineJa(a: RaidEndAir): string {
  const ships = a.byShips ?? 0;
  if (ships > 0) return `水上機: 照明弾 ${a.flares}・爆弾 ${a.bombs}（命中 ${a.bombHits}）・撃墜 ${a.downed}（重巡 ${ships}）`; // v0.13.9: 重巡の VT 信管が落とした夜。足すと板の幅を超えるので短い形
  return `敵の水上機: 照明弾 ${a.flares} 発 ・ 爆弾 ${a.bombs} 発（命中 ${a.bombHits}）・ 撃墜 ${a.downed} 機`;
}

/**
 * v0.13.9（ユーザーの要望 2026-12-24 の追加装備）: 夜の終わりの板の、友軍艦の追加装備が働いた数の行（水上機の行の下・無ければ沈んだ艇の行の下）。0 でない物だけ・どれも 0 なら行ごと出さない
 * （持っていない夜の板は今までどおり）
 */
export function raidEndGearLineJa(c: RaidEndCounts): string | null {
  const parts: string[] = [];
  if ((c.sonarTurns ?? 0) > 0) parts.push(`回避の転舵 ${c.sonarTurns} 回`);
  if ((c.starShells ?? 0) > 0) parts.push(`星弾 ${c.starShells} 発`);
  if ((c.flagCalls ?? 0) > 0) parts.push(`旗艦を照らした ${c.flagCalls} 回`);
  return parts.length > 0 ? `装備: ${parts.join('・')}` : null; // 3 つ並んでも板の幅の内
}

/** v0.13.9: 旗艦への命中の行。大型弾頭の分がある夜は「（うち砲爆撃 12・弾頭 3 本ぶん）」・無い夜は今までの行のまま。最後の 1 本の余りは沈む本数を超えて見せない */
function flagHitsLineJa(c: RaidEndCounts, catOn: boolean): string {
  const gun = c.flagGun ?? 0;
  const wh = c.flagWarhead ?? 0;
  const guns = catOn ? '砲爆撃' : '砲撃';
  if (wh > 0) return `旗艦への命中 ${Math.min(c.flagHits + gun + wh, c.flagHitsToSink)}/${c.flagHitsToSink}（うち${gun > 0 ? `${guns} ${gun}・` : ''}弾頭 ${wh} 本ぶん）`;
  return gun > 0 ? `旗艦への命中 ${c.flagHits + gun}/${c.flagHitsToSink}（うち${guns} ${gun} 本ぶん）` : `旗艦への命中 ${c.flagHits}/${c.flagHitsToSink}`;
}

/** v0.13.1 S2: 味方の艦の段の名（段の番号 → 駆逐艦・軽巡・重巡・戦艦・水上機母艦。知らない番号は駆逐艦＝今までの知らせ） */
export function allyClassJa(tier: number): string {
  return DOCK_CLASS_JA[RAID_TIER_IDS[tier] ?? 'dd'];
}

/** 夜の終わりの板の行 */
export function raidEndLinesJa(c: RaidEndCounts): string[] {
  // v0.13.1 S2: 改装した友軍艦の働きは前の行へ入れる（板の高さを変えない＝幅の広い画面で右下の速さの字に重ならない）。旗艦への砲撃は命中の数に足して「うち砲撃」・
  // ブラックキャットの航過は沈んだ艇の行の後ろ。どちらも無い夜（駆逐艦だけ）は今の板のまま
  const catOn = c.catRuns !== undefined && c.catRuns !== null;
  const cats = catOn ? ` ・ ブラックキャットの航過 ${c.catRuns} 回・命中 ${c.catBombHits ?? 0}` : '';
  const lines = [
    flagHitsLineJa(c, catOn),
    `撃った魚雷 ${c.fired} 本 ・ 命中 ${c.hits} 本 ・ 敵の銃撃で爆発 ${c.shotDown} 本`,
    `撃沈した護衛 ${c.escortsSunk}/${c.escorts} 隻`,
    `沈んだ艇 ${c.boatsSunk}/${c.boats} 隻${c.allies > 0 ? ` ・ ${c.alliesMixed ? '友軍艦' : '味方の駆逐艦'} ${c.alliesSunk}/${c.allies} 隻` : ''}${cats}`,
    `${raidStageJa(c.stage, c.stageNameJa)} ・ 方針 ${raidDoctrineLineJa(c.doctrine, c.autoPick)} ・ ${raidClockJa(c.endS)}`,
  ];
  const gear = raidEndGearLineJa(c);
  if (gear !== null) lines.splice(4, 0, gear); // v0.13.9: 水上機の行の下
  if (c.air) lines.splice(4, 0, raidEndAirLineJa(c.air)); // 沈んだ艇の行の下
  return lines;
}

/**
 * 結果の板の面の進みの行（v0.10.1 S1b。題のすぐ下）: 勝って次の面が開いた「2 面が開いた」・勝ったが開いていた「勝利（届いた面 3 面）」・負け「届いた面 1 面（もう一度挑める）」。
 * ?debug の写しは「 ・ 試し（保存しない）」、保存できなかった時は「 ・ 保存できなかった」を足す
 */
export function raidProgressLineJa(n: RaidEndNote): string {
  const head = n.won ? (n.opened ? `${n.stage + 1} 面が開いた` : `勝利（届いた面 ${n.reached} 面）`) : `届いた面 ${n.reached} 面（もう一度挑める）`;
  return `${head}${n.memory ? ' ・ 試し（保存しない）' : ''}${n.saveFailed ? ' ・ 保存できなかった' : ''}`;
}

/**
 * 結果の板のストアの行（v0.10.2。ユーザーの決め U-A7「殴り込みでも貯める」。面の進みの行のすぐ下）: 「ストア +1,530（計 12,345 点）」。支度金を配った夜は「 ・ 開店 +G」、
 * 書けなければ「・保存できず」、?debug の財布の写しは「 ・ 試し（保存しない）」（任務の Result の「ストア +M（計 T 点）」と同じ語。上の面の進みの行が同じ一言なら quietMemory で省く）
 */
export function raidStoreLineJa(n: RaidStoreNote, quietMemory = false): string {
  const grant = n.granted > 0 ? ` ・ 開店 +${formatPoints(n.granted)}` : '';
  return `ストア +${formatPoints(n.credited)}${grant}（計 ${formatPoints(n.total)} 点${n.saved ? '' : '・保存できず'}）${n.memory && !quietMemory ? ' ・ 試し（保存しない）' : ''}`;
}

// v0.10.1 S1b: 結果の板の数と行（ui/raid-end-panel から移した＝Phaser を読まない tests が読める）
/** 板の行（面の進みの行・v0.10.2 のストアの行が先・無ければ数の行だけ。tests が読む） */
export function raidEndPanelLines(w: RaidWorld, stageNameJa: string, note: RaidEndNote | null, store: RaidStoreNote | null = null): string[] {
  const lines = raidEndLinesJa(raidEndCountsOf(w, stageNameJa));
  const head: string[] = [];
  if (note !== null) head.push(raidProgressLineJa(note));
  if (store !== null) head.push(raidStoreLineJa(store, note !== null && note.memory)); // 「試し（保存しない）」は 1 回
  return [...head, ...lines];
}

/** 世界の記録から板の数（決着の後に 1 回） */
export function raidEndCountsOf(w: RaidWorld, stageNameJa: string): RaidEndCounts {
  let boatsSunk = 0;
  for (const b of w.boats) if (!b.afloat) boatsSunk++;
  let alliesSunk = 0;
  for (const a of w.allies) if (!a.afloat) alliesSunk++;
  const flag = w.ships[RAID_FLAGSHIP]!;
  // v0.13.1 IP3-3b: flagHits は魚雷の命中だけ（旗艦の hitsTaken は砲と爆弾の魚雷 1 本ぶんも数える＝板の行は flagHits ＋ flagGun で hitsTaken。前は hitsTaken に砲爆撃を 2 度足していた）
  return {
    stage: w.setup.stage.n, stageNameJa, doctrine: w.doctrine, autoPick: w.autoPick, endS: w.endS, flagHits: flag.hitsTaken - w.flagGunTorpedoes - w.flagWarheadExtra, flagHitsToSink: flag.kit.hitsToSink, fired: w.torpedoesFired, hits: w.torpedoHits,
    shotDown: w.torpedoesShotDown, escortsSunk: w.escortsSunk, escorts: w.ships.length - 1, boatsSunk, boats: w.boats.length, alliesSunk, allies: w.allies.length,
    alliesMixed: w.allies.some((a) => a.tier !== 0), flagGun: w.flagGunTorpedoes, catRuns: w.cats === null ? null : w.cats.runs, catBombHits: w.cats === null ? 0 : w.cats.bombHits,
    air: w.air === null ? null : { flares: w.air.flares, bombs: w.air.bombsDropped, bombHits: w.air.bombsHitting, downed: w.air.downed, byShips: w.shipAaDowned },
    flagWarhead: w.flagWarheadExtra, sonarTurns: w.sonarTurns, starShells: w.starShells, flagCalls: w.cats === null ? 0 : w.cats.flagCalls,
  };
}
