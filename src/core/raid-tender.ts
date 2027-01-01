// 殴り込みの水上機母艦の動き（v0.13.1 IP5。Phaser 非依存・乱数なし・毎ステップ確保しない）。
// ユーザーの要望（2026-12-21）「水上機母艦が開始から右下隅へ向かい、隅でしばらく停止してその後敵が近づいてきたからか北上して敵に突っ込んで行きました。出来るだけ友軍の後方に位置しつつ、
//   敵の砲撃を受けない距離感で友軍にそれとなく着いていき最終的に友軍艦が全滅したら水上機母艦自身も主砲で攻撃しにいくようにしてください。」:
//   v0.13.1 IP4 は海の縁の内の周の上を動き（時計回り・反時計回り・とどまるを先の一番近づく距離で比べた）、南東の角でとどまって艦隊が来ると縁に沿って艦隊の側へしか逃げられなかった（角の罠）。
//   IP5 は周をやめ、友軍の後ろの点を選ぶ:
//   - 友軍の錨（raidTenderAnchor）: 浮いている母艦でない味方の艦の重心。夜の初めから母艦でない味方の艦がいなければ（ドックがみな母艦）、戦える艇の隊長艇の重心
//   - 望む点（raidTenderWant）: 敵の旗艦から錨を通る向きを左右へ follow_side_deg 回した向きに、錨の follow_m 先の 2 つ（斜め後ろ。真後ろは錨の艦を狙った九三式の扇の先）。
//     旗艦を選ぶわけ: 味方の艦は旗艦の周りの輪（hold_range_m）に居場所を取り、隊も旗艦を狙う＝旗艦から錨への向きが友軍の「後ろ」そのもの（護衛は旗艦から 1.5〜2.8 km にあり重心は
//     旗艦とほぼ同じだが、10 面の後ろに置く日進〔2 km〕で重心が後ろへずれる）。点は海の縁の内（縁を止める余白 ＋ edge_margin_m）に寄せる
//   - 安全（core/raid-tender-risk の raidTenderPathRisk）: 先の lookahead_s 実秒の samples 点で、母艦が点へ真っ直ぐ向かう道の上の位置と、今の速さと向きのまま進む敵の艦
//     （沈み始めていない全部。世界の秒＝実秒 × time_scale）の距離から、艦の脅威の輪と threat_margin_m を引いた余裕。どの点も 0 以上が安全。輪は砲の夜の有効射程の最大と、
//     雷撃の残る艦は撃つ距離 enemy.torpedo_attack.fire_range_m（雷撃の輪は、その艦が見ているほかの味方の艦が母艦より近くない時だけ＝護衛は見ている一番近い味方の艦へ撃つ。
//     IP5 の探り〔10 面・軽巡・重巡・戦艦 ＋ 母艦・40 夜〕で母艦に当たった九三式 29 本のうち 26 本は母艦を狙った物＝大きく先に見つかる母艦が一番近い的になっていた）
//   - 候補は左右の望む点・今いる所とその周りの escape_m の輪・錨の周りの rings 重の輪（ring_step_m おき。輪はみな ring_dirs 方向）・今の点。安全な候補のうち望む点に一番近い点（＋角の重み）を選ぶ。安全な候補が無ければ
//     道の上の余裕の足りない分の平均が一番小さい点（＋lookahead_s で届く所の望む点からの距離 × unsafe_follow_weight ＋ 角の重み）を選ぶ（艦へ向かう点・艦隊と並んで走る点は足りない分が大きい＝選ばれない）。
//     今の点より hysteresis_m 以上よい時だけ替える。選び直しは replan_s 実秒ごと
//   - 角の重み: 縁の内の長方形の角から corner_m の内の候補は、敵の旗艦がその候補の側へ進んでいる時だけ、角へ 1 m 寄るごとに corner_weight m 悪い
//     （角は逃げる向きが 2 つしか無く、艦隊が来れば艦隊の側へしか逃げられない＝IP4 の罠。艦隊が離れていく角は逃げ場）
//   - 動き: 点へ真っ直ぐ向かい、slow_m の内は距離に比べて遅く（今いる所が危うい間は全速）・点が艦首の向きに無ければ遅く小さく回り、arrive_m の内は止まる（点の周りを回らない）。点へ回り込む輪が縁に当たる時は縁に沿うか内側を回る（core/raid-edge。v0.13.20 IP1）
//   - 友軍艦が尽きたら（錨が無くなれば。母艦だけの夜は戦える艇が無くなれば）tenderAttack を立てて知らせ、core/raid-ally が駆逐艦と同じ輪と 5 インチ砲で撃ちに行く（戻らない）
// v0.13.1 IP5b（ユーザーの決め U-A27。問い「殴り込みの水上機母艦は、味方と敵の向きがちょうど逆になる夜に、まだ右下の角の近くで待つことがあります（12 × 10 km の海では、敵の主砲と九三式魚雷が
//   届かない所がほぼ角しか無いため。敵へは突っ込みません）。どちらを優先しますか？」への答え「友軍の近くを優先」）: 望む点から leash_m より遠い候補は、内の候補にいつも負ける（安全でも＝輪の外が角しか
//   無い夜も角で待たない）。母艦が望む点から遠い間は、今より leash_m 以上望む点へ近づく候補も内に数える（真っ直ぐ望む点の近くへ向かわずに、危うさの小さい回り道を選べる）。輪の内で着いていく分、
//   九三式の的になって沈む夜は増える（ユーザーの決めの代わり）
import { clampToBounds } from './boat-motion';
import { raidEdgeCruise } from './raid-edge';
import type { RaidTenderRule } from './raid-refit';
import { raidTenderCornerCost, raidTenderPathRisk, raidTenderPrepShips } from './raid-tender-risk';
import { RAID_FLAGSHIP, type RaidAlly, type RaidAllyTier, type RaidWorld } from './raid-types';
import { raidBoatActive } from './raid-units';
import { bearingDeg, steerShip } from './ship-ai';
import { wrapDeg180 } from './units';

/** 安全な候補を安全でない候補より必ず先にする足し（m。海の広さよりずっと大きい） */
const UNSAFE_COST = 1e9;
/** 縁を避けて、この度より大きく回る間の速さ（全速の割合） */
const EDGE_TURN_DEG = 45;
const EDGE_TURN_SPEED = 0.25;
/** 望む点から leash_m の内の候補を外の候補より必ず先にする足し（m。UNSAFE_COST ＋ 足りない分よりずっと大きい。IP5b） */
const LEASH_COST = 1e12;

/** 夜の初めから母艦でない味方の艦がいるか（ドックがみな母艦の夜は偽） */
export function raidTenderHasShips(w: RaidWorld): boolean {
  for (let i = 0; i < w.allies.length; i++) if (!w.setup.allyTiers[w.allies[i]!.tier]!.stayBack) return true;
  return false;
}

/** 友軍の錨（浮いている母艦でない味方の艦の重心。そういう艦が夜の初めからいなければ戦える艇の隊長艇の重心）を out へ。錨が無ければ偽（友軍艦が尽きた＝砲撃に向かう） */
export function raidTenderAnchor(w: RaidWorld, out: { x: number; y: number }): boolean {
  let n = 0;
  let sx = 0;
  let sy = 0;
  if (raidTenderHasShips(w)) {
    for (let i = 0; i < w.allies.length; i++) {
      const a = w.allies[i]!;
      if (w.setup.allyTiers[a.tier]!.stayBack || !a.afloat || a.gone) continue;
      sx += a.state.x;
      sy += a.state.y;
      n++;
    }
  } else {
    for (let i = 0; i < w.squads.length; i++) {
      const sq = w.squads[i]!;
      const b = sq.leader >= 0 ? sq.boats[sq.leader]! : null;
      if (b === null || !raidBoatActive(b)) continue;
      sx += b.state.x;
      sy += b.state.y;
      n++;
    }
  }
  if (n === 0) return false;
  out.x = sx / n;
  out.y = sy / n;
  return true;
}

/**
 * 望む点: 敵の旗艦 (fx, fy) から錨 (ax, ay) を通る向きを sideDeg 度回した向きに、錨の followM 先を out へ（錨が旗艦に重なれば旗艦から母艦 (tx, ty) への向き・それも重なれば南）。
 * 真後ろ（sideDeg 0）は錨の艦を狙った九三式の扇の先＝斜め後ろに置く（follow_side_deg）
 */
export function raidTenderWant(
  fx: number, fy: number, ax: number, ay: number, tx: number, ty: number, followM: number, sideDeg: number, out: { x: number; y: number },
): void {
  let ux = ax - fx;
  let uy = ay - fy;
  let d = Math.sqrt(ux * ux + uy * uy);
  if (d < 1) {
    ux = tx - fx;
    uy = ty - fy;
    d = Math.sqrt(ux * ux + uy * uy);
  }
  if (d < 1) {
    ux = 0;
    uy = 1;
    d = 1;
  }
  const r = (sideDeg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  out.x = ax + ((ux * c - uy * s) / d) * followM;
  out.y = ay + ((ux * s + uy * c) / d) * followM;
}

/**
 * 候補の点 (px, py) の値 m（小さいほどよい）: 望む点から leash_m の外（IP5b）なら LEASH_COST ＋ 望む点からの距離・
 * 内で安全なら望む点 want からの距離 ＋ 角の重み・安全でなければ UNSAFE_COST ＋ 余裕の足りない分の平均 ＋ lookahead_s で届く所の望む点からの距離 × unsafe_follow_weight ＋ 角の重み
 * （安全でない時の比べは道の上の平均の危うさ＝今いる所の危うさはどの候補も同じなので、一番小さい余裕では比べられない）
 */
function candidateCost(w: RaidWorld, a: RaidAlly, px: number, py: number, v: number, margin: number, rule: RaidTenderRule): number {
  const bw = w.setup.bounds.width;
  const bh = w.setup.bounds.height;
  const want = w.scratch.tenderWant;
  const risk = w.scratch.tenderRisk;
  raidTenderPathRisk(w, a.state.x, a.state.y, px, py, v, rule, risk);
  // 角の重みは、敵の旗艦が候補の側へ進んでいる時だけ（艦隊が離れていく角は罠でない＝逃げ場になる）
  const f = w.ships[RAID_FLAGSHIP]!.state;
  const sh = w.scratch.tenderShips;
  const closing = sh[4 * RAID_FLAGSHIP]! * (px - f.x) + sh[4 * RAID_FLAGSHIP + 1]! * (py - f.y) > 0;
  const pen = closing ? raidTenderCornerCost(px, py, bw, bh, margin, rule.cornerM, rule.cornerWeight) : 0;
  // 望む点は錨の斜め後ろの左右 2 つ（近い方への距離）
  const dw = Math.min(Math.hypot(px - want[0]!, py - want[1]!), Math.hypot(px - want[2]!, py - want[3]!));
  // IP5b（U-A27「友軍の近くを優先」）: 望む点から leash_m より遠い候補は、内の候補にいつも負ける（外どうしは望む点に近い方。望む点はいつも候補＝内の候補はいつもある）。
  // 母艦が望む点から遠い間（錨が旗艦の向こうへ回った時など）は、今より leash_m 以上望む点へ近づく候補も内に数える（真っ直ぐ望む点の近くへ向かわずに、危うさの小さい回り道を選べる）
  const dn = Math.min(Math.hypot(a.state.x - want[0]!, a.state.y - want[1]!), Math.hypot(a.state.x - want[2]!, a.state.y - want[3]!));
  if (dw > rule.leashM && dw > dn - rule.leashM) return LEASH_COST + dw;
  if (risk.min >= 0) return dw + pen;
  // 危うさは先の lookahead_s ぶんの道しか見ない＝近さもその秒で届く所で比べる（v0.13.20 IP1。点そのもので比べると、遠い望む点へ艦隊の中を突き抜ける道が、よけて回る道にいつも勝った）
  const far = Math.hypot(px - a.state.x, py - a.state.y);
  const go = far > 1e-9 ? Math.min(1, (v * rule.lookaheadS * w.setup.timeScale) / far) : 0;
  const rx = a.state.x + (px - a.state.x) * go;
  const ry = a.state.y + (py - a.state.y) * go;
  const dr = Math.min(Math.hypot(rx - want[0]!, ry - want[1]!), Math.hypot(rx - want[2]!, ry - want[3]!));
  return UNSAFE_COST + risk.exposure + dr * rule.unsafeFollowWeight + pen;
}

const clampIn = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/** 候補の比べの作業用（模擬も世界も 1 つのスレッドで回す＝世界ごとに持たない） */
const PICK = { best: Infinity, x: 0, y: 0 };

/** 候補 (px, py) が今の一番よりよければ pk へ */
function tryCandidate(w: RaidWorld, a: RaidAlly, px: number, py: number, v: number, margin: number, rule: RaidTenderRule, pk: typeof PICK): void {
  const c = candidateCost(w, a, px, py, v, margin, rule);
  if (c < pk.best) {
    pk.best = c;
    pk.x = px;
    pk.y = py;
  }
}

/** 向かう点を選び直す（a.tenderGoalX・Y）。anchor は友軍の錨 */
export function raidTenderPlan(w: RaidWorld, a: RaidAlly, anchor: { x: number; y: number }, v: number, margin: number, rule: RaidTenderRule): void {
  const bw = w.setup.bounds.width;
  const bh = w.setup.bounds.height;
  const f = w.ships[RAID_FLAGSHIP]!.state;
  const want = w.scratch.tenderWant;
  const pt = w.scratch.pt;
  for (let k = 0; k < 2; k++) {
    raidTenderWant(f.x, f.y, anchor.x, anchor.y, a.state.x, a.state.y, rule.followM, k === 0 ? rule.followSideDeg : -rule.followSideDeg, pt);
    want[2 * k] = clampIn(pt.x, margin, bw - margin);
    want[2 * k + 1] = clampIn(pt.y, margin, bh - margin);
  }
  raidTenderPrepShips(w, a);
  const pk = PICK;
  pk.best = Infinity;
  tryCandidate(w, a, want[0]!, want[1]!, v, margin, rule, pk);
  tryCandidate(w, a, want[2]!, want[3]!, v, margin, rule, pk);
  // 今いる所（とどまる。艦隊が離れていく時は動くより安全）。ここの余裕が負なら点へ全速
  tryCandidate(w, a, clampIn(a.state.x, margin, bw - margin), clampIn(a.state.y, margin, bh - margin), v, margin, rule, pk);
  a.tenderHurry = w.scratch.tenderRisk.min < 0;
  // 今いる所の周りの escape_m の輪（逃げ場。錨が遠い時に錨の周りの輪だけでは届かない）と、錨の周りの rings 重の輪（左右の望む点と、そこが危うい時の逃げ場）
  for (let k = 0; k < rule.ringDirs; k++) {
    const ang = (2 * Math.PI * k) / rule.ringDirs;
    tryCandidate(w, a, clampIn(a.state.x + Math.sin(ang) * rule.escapeM, margin, bw - margin), clampIn(a.state.y - Math.cos(ang) * rule.escapeM, margin, bh - margin), v, margin, rule, pk);
  }
  const n = rule.rings * rule.ringDirs;
  for (let k = 0; k < n; k++) {
    const r = rule.ringStepM * (1 + Math.floor(k / rule.ringDirs));
    const ang = (2 * Math.PI * (k % rule.ringDirs)) / rule.ringDirs;
    tryCandidate(w, a, clampIn(anchor.x + Math.sin(ang) * r, margin, bw - margin), clampIn(anchor.y - Math.cos(ang) * r, margin, bh - margin), v, margin, rule, pk);
  }
  const best = pk.best;
  const bx = pk.x;
  const by = pk.y;
  // 今の点より hysteresis_m 以上よい時だけ替える（安全でない今の点は安全な候補にいつも負ける）
  if (!Number.isNaN(a.tenderGoalX) && candidateCost(w, a, a.tenderGoalX, a.tenderGoalY, v, margin, rule) <= best + rule.hysteresisM) return;
  a.tenderGoalX = bx;
  a.tenderGoalY = by;
}

/** 母艦の向かう針路（度）と速さ m/s（raidTenderCommand の出口。w.scratch.tenderCmd） */
export interface RaidTenderCmd {
  headingDeg: number;
  speedMps: number;
}

/**
 * 向かう点への針路と速さを out へ（steerShip へ渡す値。点は縁の内＝縁の回避は要らない。slow_m の内は距離に比べて遅く〔今いる所が危うい間は全速〕・艦首の向きとの合いに比べて遅く〔turn_speed_factor まで〕、arrive_m の内は止まる）。世界は変えない
 */
export function raidTenderCommand(a: RaidAlly, v: number, rule: RaidTenderRule, out: RaidTenderCmd): void {
  const st = a.state;
  const dx = a.tenderGoalX - st.x;
  const dy = a.tenderGoalY - st.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (!(d >= rule.arriveM)) {
    out.headingDeg = st.headingDeg;
    out.speedMps = 0;
    return;
  }
  // 今いる所が危うい間は全速（遅くすると輪の内に長く残る）
  let sp = d >= rule.slowM || a.tenderHurry ? v : (v * d) / rule.slowM;
  out.headingDeg = bearingDeg(st.x, st.y, a.tenderGoalX, a.tenderGoalY);
  if (d < rule.slowM) {
    // 近い点が艦首の向きに無ければ、向きの合いに比べて遅く（旋回の輪が arrive_m より大きいと点の周りを回り続けた）
    const c = Math.cos(((out.headingDeg - st.headingDeg) * Math.PI) / 180);
    sp *= c > rule.turnSpeedFactor ? c : rule.turnSpeedFactor;
  }
  out.speedMps = sp;
}

/** 母艦の走る速さ（世界の m/s）と点を置く縁の余白 m（縁を止める余白 ＋ edge_margin_m。点へ真っ直ぐ向かって止まる＝core/raid-edge の旋回半径は足さない） */
export function raidTenderSpeed(a: RaidAlly, tr: RaidAllyTier): number {
  return a.kit.ai.maxSpeedMps * tr.speedFactor;
}
export function raidTenderMargin(a: RaidAlly, tr: RaidAllyTier): number {
  return a.kit.boundsMarginM + tr.edgeMarginM;
}

/** 水上機母艦の 1 ステップ（撃たない。core/raid-ally の stayBack の段。index は味方の艦の番号）。友軍艦が尽きれば a.tenderAttack を立てて知らせる（次のステップから撃ちに行く） */
export function stepRaidTender(w: RaidWorld, a: RaidAlly, index: number, tr: RaidAllyTier, dt: number): void {
  const su = w.setup;
  const rule = su.rules.allies.refits.av;
  const anchor = w.scratch.tenderAnchor;
  if (!raidTenderAnchor(w, anchor)) {
    a.tenderAttack = true;
    w.fx?.onTenderAttack?.(index);
    return;
  }
  const v = raidTenderSpeed(a, tr);
  const margin = raidTenderMargin(a, tr);
  if (w.nowS >= a.tenderPlanS) {
    raidTenderPlan(w, a, anchor, v, margin, rule);
    a.tenderPlanS = w.nowS + rule.replanS;
  }
  const cmd = w.scratch.tenderCmd;
  raidTenderCommand(a, v, rule, cmd);
  const kit = a.kit;
  // v0.13.20 IP1: 点へ回り込む途中で縁へ押し付けられた（回る輪が縁の余白より大きい）＝今の速さの旋回半径で、縁に沿うか内側を回る
  const st = a.state;
  const to = raidEdgeCruise(st, cmd.headingDeg, su.bounds, kit.boundsMarginM, kit.ai.turnRateDegS);
  // 縁を避けて大きく回る間は遅く（回る速さは速さに依らない）: 内側を小さく回り、敵の側へ出ない
  if (to !== cmd.headingDeg && Math.abs(wrapDeg180(to - st.headingDeg)) > EDGE_TURN_DEG) cmd.speedMps = Math.min(cmd.speedMps, v * EDGE_TURN_SPEED);
  cmd.headingDeg = to;
  steerShip(a.state, cmd.headingDeg, cmd.speedMps, kit.ai.turnRateDegS, kit.ai.accelMps2, dt);
  clampToBounds(a.state, su.bounds, kit.boundsMarginM);
}
