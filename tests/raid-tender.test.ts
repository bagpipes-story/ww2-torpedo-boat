// v0.13.1 IP5（ユーザーの要望 2026-12-21「水上機母艦が開始から右下隅へ向かい、隅でしばらく停止してその後敵が近づいてきたからか北上して敵に突っ込んで行きました。
// 出来るだけ友軍の後方に位置しつつ、敵の砲撃を受けない距離感で友軍にそれとなく着いていき最終的に友軍艦が全滅したら水上機母艦自身も主砲で攻撃しにいくようにしてください。」）:
// 水上機母艦は友軍の錨の斜め後ろを、敵の艦の脅威の輪の外を選んで着いていき（core/raid-tender・raid-tender-risk）、友軍艦が尽きたら 5 インチ砲で撃ちに行く（core/raid-ally）。
// - 艦の先の位置は世界と同じ秒（実秒 × time_scale）で進む（IP4 の探りでは time_scale を掛け忘れて 12 実秒しか見ていなかった）
// - 望む点は旗艦から見て錨の後ろ（斜め後ろの左右）・角の重み・雷撃の輪は見えているほかの味方の艦が近ければ数えない
// - 世界: 1・10・18 面 × 駆逐艦 3 隻 ＋ 母艦・軽巡・重巡・戦艦 ＋ 母艦（seed 1〜6）で、着いていく間に敵の艦へ 2 km の内まで寄らない・角の 1 km の内にいる時間は IP4 より短い・着いていく間に沈む夜は少ない
//   （艦隊が離れていく角は逃げ場＝角の重みは旗艦がその側へ進む時だけ。艦隊が真ん中にいる間は輪の外がほぼ角しか無い）
// - 砲撃に向かうのは友軍艦が尽きた時だけ・向かえば撃つ・知らせは夜に 1 回・母艦だけの夜は隊に着いていく
// v0.13.1 IP5b（ユーザーの決め U-A27「友軍の近くを優先」）: 望む点から leash_m より遠い点は選ばない（母艦が遠い間は今より leash_m 以上近づく点も選べる）＝輪の外が角しか無い夜も角で待たない。
// - 世界の着いていく試験の角の 1 km の内を 65% 未満 → CORNER_MAX 未満に・錨への距離の平均を足し、敵へ寄る下限（2 km → MIN_NEAR）と沈む夜の上限を測った値に合わせた（着いていく間に沈む母艦は増える＝ユーザーの決めの代わり）
// - 鏡の夜（10 面・駆逐艦 3 ＋ 母艦・seed 1・2）は角の 1 km の内に入らず、錨の follow_m ＋ leash_m の内に着いていく
import { describe, expect, it } from 'vitest';
import type { BoatState } from '../src/core/boat-motion';
import { RAID_EV_TENDER_ATTACK, createRaidEventLog, raidEventIndex, type RaidEventLog } from '../src/core/raid-events';
import { RAID_TIER_AV, RAID_TIER_BB, RAID_TIER_CA, RAID_TIER_CL, RAID_TIER_DD } from '../src/core/raid-refit';
import { raidTenderAnchor, raidTenderHasShips, raidTenderMargin, raidTenderWant } from '../src/core/raid-tender';
import { raidShipAhead, raidShipThreatM, raidTenderCornerCost, raidTenderPathRisk, raidTenderPrepShips } from '../src/core/raid-tender-risk';
import { RAID_END_NONE, type RaidSetup } from '../src/core/raid-types';
import { raidBoatActive, raidSinkAlly } from '../src/core/raid-units';
import { createRaidWorld, stepRaidWorld } from '../src/core/raid-world';
import { steerShip } from '../src/core/ship-ai';
import { RaidAllyEvents } from '../src/core/raid-ally';
import { RaidFxBridge } from '../src/systems/raid-fx-bridge';
import { raidForceOf } from '../src/systems/raid-setup';
import { raidEventJa } from '../src/ui/raid-lines';
import { raidEventEn } from '../src/ui/raid-lines-en';
import { RAID_RULES, RAID_SETUP, raidSimSetup } from './raid-kit';

const AV = RAID_RULES.allies.refits.av;
const W = RAID_SETUP.bounds.width;
const H = RAID_SETUP.bounds.height;

describe('艦の先の位置と脅威の輪（core/raid-tender-risk）', () => {
  it('今の速さと向きのまま進む艦は lookahead_s 実秒の後に予測の位置にいる（世界の秒＝実秒 × time_scale）', () => {
    const su = RAID_SETUP;
    const st: BoatState = { x: 3000, y: 4000, headingDeg: 117, speedMps: su.stage.fleetSpeedMps };
    const pred = { x: 0, y: 0 };
    raidShipAhead(st, AV.lookaheadS, su.timeScale, pred);
    const steps = Math.round(AV.lookaheadS / su.stepS);
    for (let i = 0; i < steps; i++) steerShip(st, st.headingDeg, st.speedMps, 1, 1, su.stepS * su.timeScale);
    expect(Math.hypot(st.x - pred.x, st.y - pred.y)).toBeLessThan(1e-6);
    // time_scale を掛け忘れた予測は 12 実秒先（60 ÷ 5）にしか届かない
    const wrong = { x: 0, y: 0 };
    raidShipAhead({ x: 3000, y: 4000, headingDeg: 117, speedMps: su.stage.fleetSpeedMps }, AV.lookaheadS, 1, wrong);
    expect(Math.hypot(st.x - wrong.x, st.y - wrong.y)).toBeGreaterThan(1000);
  });
  it('脅威の輪は砲の夜の有効射程の最大（旗艦は主砲の組）と、雷撃の残る護衛は撃つ距離', () => {
    const w = createRaidWorld(RAID_SETUP, raidForceOf(2, 2, 'auto', [1, 2], [RAID_TIER_DD, RAID_TIER_AV]), 1);
    const fire = RAID_RULES.enemy.torpedoAttack.fireRangeM;
    for (const s of w.ships) {
      let gun = Math.max(...s.gunParams.guns.map((g) => g.effectiveM));
      if (s.main) gun = Math.max(gun, s.main.reachM);
      expect(raidShipThreatM(w, s)).toBe(Math.max(gun, s.torpedoesLeft > 0 ? fire : 0));
    }
    expect(w.ships.some((s) => s.torpedoesLeft > 0 && raidShipThreatM(w, s) === fire)).toBe(true);
    // 点の選びの速度の写し（raidTenderPrepShips）で進めた艦の位置は raidShipAhead と同じ（実秒 × time_scale）
    for (let i = 0; i < 60 / RAID_SETUP.stepS; i++) stepRaidWorld(w);
    raidTenderPrepShips(w, w.allies[1]!);
    const sh = w.scratch.tenderShips;
    const p = { x: 0, y: 0 };
    for (const s of w.ships) {
      raidShipAhead(s.state, AV.lookaheadS, RAID_SETUP.timeScale, p);
      expect(Math.hypot(s.state.x + sh[4 * s.index]! * AV.lookaheadS - p.x, s.state.y + sh[4 * s.index + 1]! * AV.lookaheadS - p.y)).toBeLessThan(1e-6);
    }
  });
});

describe('望む点と角の重み（core/raid-tender）', () => {
  it('望む点は旗艦から見て錨の後ろ follow_m（斜め後ろ follow_side_deg の左右）', () => {
    const out = { x: 0, y: 0 };
    for (let deg = 0; deg < 360; deg += 30) {
      const ux = Math.sin((deg * Math.PI) / 180);
      const uy = -Math.cos((deg * Math.PI) / 180);
      const fx = 6000;
      const fy = 5000;
      const ax = fx + ux * 4000;
      const ay = fy + uy * 4000;
      for (const side of [AV.followSideDeg, -AV.followSideDeg, 0]) {
        raidTenderWant(fx, fy, ax, ay, 0, 0, AV.followM, side, out);
        expect(Math.hypot(out.x - ax, out.y - ay)).toBeCloseTo(AV.followM, 6);
        // 錨から望む点への向きは旗艦から錨への向きと side 度（後ろ＝内積が正）
        const dot = ((out.x - ax) * ux + (out.y - ay) * uy) / AV.followM;
        expect(dot).toBeCloseTo(Math.cos((side * Math.PI) / 180), 6);
        expect(Math.hypot(out.x - fx, out.y - fy)).toBeGreaterThan(4000);
      }
    }
    // 錨が旗艦に重なれば旗艦から母艦への向き
    raidTenderWant(100, 100, 100, 100, 100, 600, 1000, 0, out);
    expect([out.x, out.y]).toEqual([100, 1100]);
  });
  it('角の重みは角から corner_m の内だけ・角へ寄るほど大きい・辺の中は 0', () => {
    const m = 500;
    const c = (x: number, y: number): number => raidTenderCornerCost(x, y, W, H, m, AV.cornerM, AV.cornerWeight);
    expect(c(m, m)).toBeCloseTo(AV.cornerM * AV.cornerWeight, 6);
    expect(c(W / 2, m)).toBe(0);
    expect(c(m + AV.cornerM, m)).toBe(0);
    expect(c(m + 500, m + 500)).toBeLessThan(c(m + 100, m + 100));
  });
  it('雷撃の輪は、その艦が見ているほかの味方の艦が母艦より近ければ数えない（護衛は一番近い味方の艦へ撃つ）', () => {
    const w = createRaidWorld(RAID_SETUP, raidForceOf(2, 2, 'auto', [1, 2], [RAID_TIER_DD, RAID_TIER_AV]), 1);
    const k = w.ships.findIndex((s) => s.torpedoesLeft > 0);
    const s = w.ships[k]!;
    for (let i = 0; i < w.ships.length; i++) if (i !== k) w.ships[i]!.sinking = true;
    s.state.speedMps = 0;
    const tender = w.allies[1]!;
    const dd = w.allies[0]!;
    tender.state.x = s.state.x + 4500;
    tender.state.y = s.state.y;
    tender.state.speedMps = 0;
    dd.state.x = s.state.x + 2000;
    dd.state.y = s.state.y;
    dd.state.speedMps = 0;
    const risk = { min: 0, exposure: 0 };
    const at = (seen: boolean): number => {
      s.seenLeftS[dd.unit] = seen ? 5 : 0;
      raidTenderPrepShips(w, tender);
      raidTenderPathRisk(w, tender.state.x, tender.state.y, tender.state.x, tender.state.y, 0, AV, risk);
      return risk.exposure;
    };
    const gunDeficit = Math.max(0, Math.max(...s.gunParams.guns.map((g) => g.effectiveM)) + AV.threatMarginM - 4500);
    expect(at(true)).toBeCloseTo(gunDeficit, 6);
    expect(at(false)).toBeCloseTo(gunDeficit + RAID_RULES.enemy.torpedoAttack.fireRangeM + AV.threatMarginM - 4500, 6);
  });
});

/** 着いていく間の母艦の数え */
interface FollowStats { nights: number; followSunk: number; minNear: number; minClear: number; cornerSteps: number; steps: number; attacks: number; ancSum: number; ancSteps: number }

function followStats(su: RaidSetup, tiers: readonly number[], seedList: readonly number[]): FollowStats {
  const st: FollowStats = { nights: 0, followSunk: 0, minNear: Infinity, minClear: Infinity, cornerSteps: 0, steps: 0, attacks: 0, ancSum: 0, ancSteps: 0 };
  const ti = tiers.indexOf(RAID_TIER_AV);
  const anc = { x: 0, y: 0 };
  for (const seed of seedList) {
    const w = createRaidWorld(su, raidForceOf(8, tiers.length, 'auto', tiers.map((_, i) => i + 1), [...tiers]), seed);
    const a = w.allies[ti]!;
    const m = raidTenderMargin(a, su.allyTiers[RAID_TIER_AV]!);
    while (stepRaidWorld(w) === RAID_END_NONE) {
      if (!a.afloat || a.tenderAttack) continue;
      st.steps++;
      for (const s of w.ships) {
        if (s.sinking) continue;
        const d = Math.hypot(s.state.x - a.state.x, s.state.y - a.state.y);
        st.minNear = Math.min(st.minNear, d);
        st.minClear = Math.min(st.minClear, d - raidShipThreatM(w, s));
      }
      const cx = Math.max(0, Math.min(a.state.x - m, W - m - a.state.x));
      const cy = Math.max(0, Math.min(a.state.y - m, H - m - a.state.y));
      if (Math.hypot(cx, cy) < 1000) st.cornerSteps++;
      if (raidTenderAnchor(w, anc)) {
        st.ancSum += Math.hypot(anc.x - a.state.x, anc.y - a.state.y);
        st.ancSteps++;
      }
    }
    st.nights++;
    if (a.tenderAttack) st.attacks++;
    else if (!a.afloat) st.followSunk++;
  }
  return st;
}

/** 着いていく間の敵の艦への一番近い距離の下限 m（IP5 は 2,000〔一番近いのは出発の時の 3,394／2,683 m〕。IP5b は輪の内でも友軍の近く＝艦隊の脇を艦が抜ける夜がある。seed 1〜6 で 732〜2,844 m） */
const MIN_NEAR = 500;
/** 着いていく間の角の 1 km の内の時間の上限（IP5 は 65% 未満〔21〜59%〕。IP5b の U-A27 で角で待たない。seed 1〜6 で 0%・探り N 100 で 0〜9.4%） */
const CORNER_MAX = 0.1;
/** 錨への距離の平均の上限 m（v0.13.20 IP1 で海を 16 km に広げ、母艦〔18 kt の 0.9 倍〕より速い戦艦と巡洋艦が艦隊の反対側まで回れる＝follow_m ＋ leash_m の 4,500 m から離される夜がある。seed 1〜6 で 2,900〜4,669 m） */
const ANCHOR_MAX = 5000;
/** seed 1〜6 で着いていく間に沈む母艦の上限（IP5 は 1 以下〔0〕。IP5b は友軍のすぐ後ろ＝九三式の的になりやすい。seed 1〜6 で 0〜3 隻・探り N 100 で 0〜15%） */
const FOLLOW_SUNK_MAX = 3;

describe('世界: 着いていく（v0.13.1 IP5・IP5b）', () => {
  // 12 × 10 km の海で、艦隊が真ん中にいる間は主砲（6 km）と九三式（5 km）の輪の外はほぼ角しか無い＝IP5b（U-A27）は輪の内でも友軍の近くを選ぶ（一番近い艦への距離と輪への余裕を数えて見る）
  for (const stage of [1, 10, 18]) {
    for (const [name, tiers] of [['dd,dd,dd,av', [RAID_TIER_DD, RAID_TIER_DD, RAID_TIER_DD, RAID_TIER_AV]], ['cl,ca,bb,av', [RAID_TIER_CL, RAID_TIER_CA, RAID_TIER_BB, RAID_TIER_AV]]] as const) {
      it(`${stage} 面・8 隊・${name}・seed 1〜6: 着いていく間に敵の艦へ ${MIN_NEAR} m の内まで寄らない・角の 1 km の内は ${100 * CORNER_MAX}% 未満・錨への距離の平均は ${ANCHOR_MAX} m 未満・沈む夜は ${FOLLOW_SUNK_MAX} 以下`, () => {
        const st = followStats(raidSimSetup(stage), tiers, [1, 2, 3, 4, 5, 6]);
        const anc = st.ancSum / st.ancSteps;
        console.log(`IP5b follow ${stage} ${name}: near ${st.minNear.toFixed(0)} m · clear ${st.minClear.toFixed(0)} m · corner ${((100 * st.cornerSteps) / st.steps).toFixed(1)}% · anchor ${anc.toFixed(0)} m · follow-sunk ${st.followSunk}/${st.nights} · attack ${st.attacks}`);
        expect(st.minNear).toBeGreaterThan(MIN_NEAR);
        expect(st.cornerSteps / st.steps).toBeLessThan(CORNER_MAX);
        expect(anc).toBeLessThan(ANCHOR_MAX);
        expect(st.followSunk).toBeLessThanOrEqual(FOLLOW_SUNK_MAX);
      });
    }
  }
  it('鏡の夜（10 面・駆逐艦 3 ＋ 母艦・seed 1・2）: 角の 1 km の内に入らない・錨の follow_m ＋ leash_m の内に着いていく（IP5 は南東の角の近くで止まって待った）', () => {
    for (const seed of [1, 2]) {
      const st = followStats(raidSimSetup(10), [RAID_TIER_DD, RAID_TIER_DD, RAID_TIER_DD, RAID_TIER_AV], [seed]);
      const anc = st.ancSum / st.ancSteps;
      console.log(`IP5b mirror seed ${seed}: corner ${st.cornerSteps}/${st.steps} · anchor ${anc.toFixed(0)} m · near ${st.minNear.toFixed(0)} m`);
      expect(st.cornerSteps).toBe(0);
      expect(anc).toBeLessThan(AV.followM + AV.leashM);
    }
  });
  it('点を選び直すたび、向かう点は望む点から leash_m の内（母艦が遠い間は今より leash_m 以上近い点も）＝角で待たない（IP5b・1／10 面・3 つの編成・seed 1〜3）', () => {
    let plans = 0;
    for (const stage of [1, 10]) {
      for (const tiers of [[RAID_TIER_DD, RAID_TIER_DD, RAID_TIER_DD, RAID_TIER_AV], [RAID_TIER_CL, RAID_TIER_CA, RAID_TIER_BB, RAID_TIER_AV], [RAID_TIER_AV]]) {
        for (let seed = 1; seed <= 3; seed++) {
          const su = raidSimSetup(stage);
          const w = createRaidWorld(su, raidForceOf(8, tiers.length, 'auto', tiers.map((_, i) => i + 1), tiers), seed);
          const a = w.allies[tiers.indexOf(RAID_TIER_AV)]!;
          const want = w.scratch.tenderWant;
          let x0 = a.state.x;
          let y0 = a.state.y;
          let planS = a.tenderPlanS;
          while (stepRaidWorld(w) === RAID_END_NONE && a.afloat && !a.tenderAttack) {
            if (a.tenderPlanS !== planS) {
              // 点は母艦がこのステップの初めにいた所 (x0, y0) で選んだ
              const dn = Math.min(Math.hypot(x0 - want[0]!, y0 - want[1]!), Math.hypot(x0 - want[2]!, y0 - want[3]!));
              const dg = Math.min(Math.hypot(a.tenderGoalX - want[0]!, a.tenderGoalY - want[1]!), Math.hypot(a.tenderGoalX - want[2]!, a.tenderGoalY - want[3]!));
              expect(dg).toBeLessThanOrEqual(Math.max(AV.leashM, dn - AV.leashM) + 1e-6);
              plans++;
            }
            planS = a.tenderPlanS;
            x0 = a.state.x;
            y0 = a.state.y;
          }
        }
      }
    }
    expect(plans).toBeGreaterThan(1000);
  });
});

/** 砲撃に向かう知らせを数える本当の口 */
class AttackSpy extends RaidFxBridge {
  readonly calls: number[] = [];
  constructor(readonly log: RaidEventLog) {
    super(log, 8);
  }
  override onTenderAttack(ally: number): void {
    this.calls.push(ally);
    super.onTenderAttack(ally);
  }
}

describe('世界: 友軍艦が尽きたら砲撃に向かう（v0.13.1 IP5）', () => {
  it('友軍艦が浮いている間は向かわない・沈めれば次のステップで向かい（知らせは夜に 1 回）、5 インチ砲で護衛の駆逐艦を撃つ', () => {
    const spy = new AttackSpy(createRaidEventLog(256));
    const su = raidSimSetup(1);
    const w = createRaidWorld(su, raidForceOf(8, 4, 'auto', [1, 2, 3, 4], [RAID_TIER_DD, RAID_TIER_DD, RAID_TIER_DD, RAID_TIER_AV]), 3, spy);
    spy.w = w;
    const a = w.allies[3]!;
    let fired = 0;
    const ev = a.events as RaidAllyEvents;
    const orig = ev.onFire.bind(ev);
    ev.onFire = (g: number, x: number, y: number): void => {
      fired++;
      orig(g, x, y);
    };
    for (let i = 0; i < 20 / su.stepS; i++) stepRaidWorld(w);
    expect(a.tenderAttack).toBe(false);
    expect(fired).toBe(0);
    for (let k = 0; k < 3; k++) raidSinkAlly(w, w.allies[k]!);
    stepRaidWorld(w);
    expect(a.tenderAttack).toBe(true);
    expect(spy.calls).toEqual([3]);
    const targets = new Set<number>();
    while (stepRaidWorld(w) === RAID_END_NONE && a.afloat) if (a.target >= 0) targets.add(a.target);
    expect(spy.calls).toEqual([3]);
    expect(fired).toBeGreaterThan(0);
    // 撃つのは駆逐艦の段と同じ艦（allies.gun_target_ids の護衛の駆逐艦。旗艦は撃たない＝U-A19 の口径）
    expect([...targets].every((i) => su.stage.allyGunTargets[i])).toBe(true);
    let shown = 0;
    for (let q = 1; q <= spy.log.seq; q++) {
      const i = raidEventIndex(spy.log, q);
      if (i >= 0 && spy.log.kind[i] === RAID_EV_TENDER_ATTACK) shown++;
    }
    expect(shown).toBe(1);
    expect(raidEventJa(RAID_EV_TENDER_ATTACK, 3, 0)).toBe('水上機母艦が砲撃に向かう');
    expect(raidEventEn(RAID_EV_TENDER_ATTACK, 3, 0)).toBe('Seaplane tender moves in to fire');
  });
  it('どの夜も、砲撃に向かった母艦の夜は母艦でない味方の艦がもう浮いていない（10 面・seed 1〜4）', () => {
    const su = raidSimSetup(10);
    for (let seed = 1; seed <= 4; seed++) {
      const w = createRaidWorld(su, raidForceOf(8, 4, 'auto', [1, 2, 3, 4], [RAID_TIER_DD, RAID_TIER_DD, RAID_TIER_DD, RAID_TIER_AV]), seed);
      const a = w.allies[3]!;
      while (stepRaidWorld(w) === RAID_END_NONE) {
        if (a.tenderAttack) expect(w.allies.slice(0, 3).some((x) => x.afloat)).toBe(false);
      }
    }
  });
  it('母艦だけの夜（av,av,av,av）は戦える艇の隊長艇の重心に着いていき、艇が尽きるまで向かわない', () => {
    const su = raidSimSetup(1);
    const w = createRaidWorld(su, raidForceOf(8, 4, 'auto', [1, 2, 3, 4], [RAID_TIER_AV, RAID_TIER_AV, RAID_TIER_AV, RAID_TIER_AV]), 2);
    expect(raidTenderHasShips(w)).toBe(false);
    const anc = { x: 0, y: 0 };
    let n = 0;
    let dSum = 0;
    const x0 = w.allies.map((a) => a.state.x);
    while (stepRaidWorld(w) === RAID_END_NONE) {
      if (w.boats.some(raidBoatActive)) expect(w.allies.some((a) => a.tenderAttack)).toBe(false);
      if (!raidTenderAnchor(w, anc)) continue;
      let sx = 0;
      let sy = 0;
      let k = 0;
      for (const sq of w.squads) {
        const b = sq.leader >= 0 ? sq.boats[sq.leader]! : null;
        if (b === null || !raidBoatActive(b)) continue;
        sx += b.state.x;
        sy += b.state.y;
        k++;
      }
      expect(anc.x).toBeCloseTo(sx / k, 6);
      expect(anc.y).toBeCloseTo(sy / k, 6);
      for (const a of w.allies) {
        if (!a.afloat) continue;
        dSum += Math.hypot(a.state.x - anc.x, a.state.y - anc.y);
        n++;
      }
    }
    expect(w.allies.some((a, i) => a.afloat && Math.abs(a.state.x - x0[i]!) > 500)).toBe(true);
    // 隊の後ろ（follow_m の斜め後ろ）に着く＝隊の重心から海の幅ほど離れない
    expect(dSum / n).toBeLessThan(6000);
  });
});
