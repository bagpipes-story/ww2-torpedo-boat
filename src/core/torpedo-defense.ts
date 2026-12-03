// 魚雷への射撃（v0.10.0 S0b。ユーザーの決め U-T1「敵側が魚雷を撃つようにしてください」。CLAUDE.md §2「殴り込みモード」）の純粋な規則。殴り込みの世界（core/raid-enemy。常に）と、
// 13 任務の世界（史実モードだけ。v0.10.0 S0b Part B の systems/torpedo-defense が systems/destroyer-step から）が同じものを呼ぶ。Phaser 非依存・確保は createTorpedoDefense だけ（1 夜に 1 回。艦 × 口の固定長）・毎ステップは確保しない・距離は二乗。
// 規則（data: hit_rate_model.json の historical_mode.torpedo_defense）: 気づいている艦（艇を見つけているか雷跡に気づいている＝呼ぶ側が aware で渡す）は、雷跡の見える魚雷
// （torpedoes.json の wake_visible。呼ぶ側が markTorpedoDefense で印を付ける）のうち、自分へ向かっていて range_m の内にあるものを近い順に、軽い砲の数で決まる口の数だけ同時に撃つ。
// 射程の内に魚雷が入ってから reaction_s は撃ち方の準備（当たらない）。その後は口ごとに実秒あたり kill_rate_per_s の割合で魚雷を壊す（このステップに壊す確率 1 − e^(−率 × 実秒)）。
// 壊れた魚雷は消える（active を落とし resolved を立てる）。遠くから撃った魚雷ほど射程の内にいる秒が長い＝近くから撃てば撃たれる間が短い。
// 乱数は seed+59 の系列（呼ぶ側が作って渡す）: 準備の後の撃っている口ごとに 1 ステップ 1 回。見た目の口: target（艦 × 口 → 撃っている魚雷の番号。-1 は無し）と fx の onTorpedoShotDown。
import type { SeededRng } from './rng';
import type { TorpedoState } from './torpedo';
import { degToRad } from './units';

export const TORPEDO_DEFENSE_SEED_OFFSET = 59;

export interface TorpedoDefenseParams {
  /** 撃ち始める距離 m（艦から魚雷まで） */
  readonly rangeM: number;
  /** 射程の内に魚雷が入ってから当たり始めるまでの実秒 */
  readonly reactionS: number;
  /** 撃っている口 1 つが魚雷を壊す割合（実秒あたり） */
  readonly killRatePerS: number;
  /** 口 1 つに要る軽い砲の数と、艦 1 隻の口の上限 */
  readonly gunsPerEngagement: number;
  readonly maxEngagements: number;
  /** 軽い砲と数える夜間の有効射程の上限 m（これ以下の砲の count を足す） */
  readonly lightGunMaxEffectiveM: number;
}

/** 見た目と音の口（世界が渡す。模擬は null） */
export interface TorpedoDefenseFx {
  onTorpedoShotDown(ship: number, torpedo: number, x: number, y: number): void;
}

export interface TorpedoDefenseState {
  readonly ships: number;
  readonly slots: number;
  /** 魚雷のプールの番号 → 撃てる魚雷か（雷跡が見える。0/1） */
  readonly eligible: Uint8Array;
  /** 艦 × 口 → 撃っている魚雷の番号（-1 は無し。長さ ships × slots） */
  readonly target: Int16Array;
  /** 艦ごと: 射程の内に撃てる魚雷がいる続きの実秒・撃った（準備の後の）実秒の合計・壊した本数 */
  readonly inRangeForS: Float32Array;
  readonly firedS: Float32Array;
  readonly kills: Uint16Array;
}

/** 艦の砲（count と夜間の有効射程）から同時に撃てる口の数（軽い砲が gunsPerEngagement 門ごとに 1 つ・上限 maxEngagements。軽い砲の無い艦は 0） */
export function torpedoDefenseEngagements(p: TorpedoDefenseParams, guns: readonly { readonly count: number; readonly effectiveM: number }[]): number {
  let light = 0;
  for (const g of guns) if (g.effectiveM <= p.lightGunMaxEffectiveM) light += g.count;
  return Math.min(p.maxEngagements, Math.floor(light / p.gunsPerEngagement));
}

/** 1 夜に 1 回（ships は艦の数・pool は魚雷のプールの長さ） */
export function createTorpedoDefense(p: TorpedoDefenseParams, ships: number, pool: number): TorpedoDefenseState {
  const slots = Math.max(1, p.maxEngagements);
  return { ships, slots, eligible: new Uint8Array(pool), target: new Int16Array(ships * slots).fill(-1), inRangeForS: new Float32Array(ships), firedS: new Float32Array(ships), kills: new Uint16Array(ships) };
}

/** 魚雷のプールの i 番を撃てる（雷跡が見える）かの印（発射の時に呼ぶ。プールが 1 種類の魚雷だけなら作った時に全部へ） */
export function markTorpedoDefense(st: TorpedoDefenseState, i: number, wakeVisible: boolean): void {
  st.eligible[i] = wakeVisible ? 1 : 0;
}

/** 艦 ship の口を空にする（沈んだ・気づいていない・魚雷が無い） */
function clearShip(st: TorpedoDefenseState, ship: number): void {
  const base = ship * st.slots;
  for (let k = 0; k < st.slots; k++) st.target[base + k] = -1;
  st.inRangeForS[ship] = 0;
}

/**
 * 艦 1 隻の 1 ステップ（realDt は実秒）。engagements はその艦の口の数（torpedoDefenseEngagements。0 なら何もしない）、aware は艦が艇を見つけているか雷跡に気づいているか。
 * 戻りはこのステップに壊した本数
 */
export function stepTorpedoDefenseShip(
  st: TorpedoDefenseState, p: TorpedoDefenseParams, ship: number, engagements: number, sx: number, sy: number, aware: boolean,
  torps: readonly TorpedoState[], realDt: number, rng: SeededRng, fx: TorpedoDefenseFx | null,
): number {
  if (!aware || engagements <= 0) {
    if (st.inRangeForS[ship]! > 0 || st.target[ship * st.slots]! >= 0) clearShip(st, ship);
    return 0;
  }
  const base = ship * st.slots;
  const r2 = p.rangeM * p.rangeM;
  const n = engagements < st.slots ? engagements : st.slots;
  // 近い順に n 本（向かってくる・射程の内・撃てる印の魚雷。前の口が選んだ魚雷は飛ばす）
  let found = 0;
  let floor2 = -1;
  let floorI = -1;
  for (let k = 0; k < n; k++) {
    let best = -1;
    let best2 = Infinity;
    for (let i = 0; i < torps.length; i++) {
      const t = torps[i]!;
      if (!t.active || st.eligible[i] === 0) continue;
      const dx = t.x - sx;
      const dy = t.y - sy;
      const d2 = dx * dx + dy * dy;
      if (d2 > r2 || d2 >= best2 || d2 < floor2 || (d2 === floor2 && i <= floorI)) continue;
      const th = degToRad(t.headingDeg);
      if (Math.sin(th) * -dx + Math.cos(th) * dy <= 0) continue;
      best = i;
      best2 = d2;
    }
    st.target[base + k] = best;
    if (best < 0) {
      for (let j = k + 1; j < st.slots; j++) st.target[base + j] = -1;
      break;
    }
    found++;
    floor2 = best2;
    floorI = best;
  }
  for (let k = n; k < st.slots; k++) st.target[base + k] = -1;
  if (found === 0) {
    st.inRangeForS[ship] = 0;
    return 0;
  }
  st.inRangeForS[ship]! += realDt;
  if (st.inRangeForS[ship]! < p.reactionS) return 0;
  st.firedS[ship]! += realDt;
  const pKill = 1 - Math.exp(-p.killRatePerS * realDt);
  let kills = 0;
  for (let k = 0; k < found; k++) {
    const i = st.target[base + k]!;
    if (!(rng.next() < pKill)) continue;
    const t = torps[i]!;
    t.active = false;
    t.resolved = true;
    st.target[base + k] = -1;
    st.kills[ship]!++;
    kills++;
    fx?.onTorpedoShotDown(ship, i, t.x, t.y);
  }
  return kills;
}

// ---------- data の読み出し（hit_rate_model.json の historical_mode.torpedo_defense） ----------

export interface TorpedoDefenseDataRecord {
  range_m: number;
  reaction_s: number;
  kill_rate_per_s: number;
  guns_per_engagement: number;
  max_engagements: number;
  light_gun_max_effective_m: number;
  source: string;
}

export const TORPEDO_DEFENSE_KEYS = ['range_m', 'reaction_s', 'kill_rate_per_s', 'guns_per_engagement', 'max_engagements', 'light_gun_max_effective_m', 'source'] as const;

/** 検査込み（V-TD1: 鍵はちょうど表のとおり・数の範囲・source は design）。rateFactor は殴り込みの面の倍率（任務は 1） */
export function torpedoDefenseParamsFromData(raw: unknown, rateFactor = 1): TorpedoDefenseParams {
  const bad = (msg: string): never => {
    throw new Error(`hit_rate_model.json の historical_mode.torpedo_defense（V-TD1）: ${msg}`);
  };
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return bad('記録が無い');
  const r = raw as Record<string, unknown>;
  const keys = Object.keys(r);
  if (keys.length !== TORPEDO_DEFENSE_KEYS.length || !TORPEDO_DEFENSE_KEYS.every((k) => k in r)) bad(`鍵はちょうど ${TORPEDO_DEFENSE_KEYS.join('・')}（${keys.join('・')}）`);
  const num = (k: string, min: number, int = false): number => {
    const v = r[k];
    if (!(typeof v === 'number' && Number.isFinite(v) && v >= min && (!int || Number.isInteger(v)))) bad(`${k}（${String(v)}）は ${min} 以上の${int ? '整数' : '数'}`);
    return v as number;
  };
  if (!(typeof r['source'] === 'string' && r['source'].startsWith('design'))) bad('source は design で始まる文');
  if (!(rateFactor >= 0 && Number.isFinite(rateFactor))) bad(`倍率（${rateFactor}）は 0 以上`);
  const out = { rangeM: num('range_m', 1), reactionS: num('reaction_s', 0), killRatePerS: num('kill_rate_per_s', 0) * rateFactor, gunsPerEngagement: num('guns_per_engagement', 1, true), maxEngagements: num('max_engagements', 1, true), lightGunMaxEffectiveM: num('light_gun_max_effective_m', 1) };
  if (out.maxEngagements > 8) bad('max_engagements は 8 以下');
  return out;
}
