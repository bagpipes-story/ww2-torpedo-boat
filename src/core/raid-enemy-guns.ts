// 殴り込みモード（v0.10.1 IP2。ユーザーの要望 2026-12-05「駆逐艦が優遇されているというか、実際に敵艦と距離詰めると主砲、副砲、敵の駆逐艦の魚雷から集中砲火浴びると思うんだよね」）の
// 味方の駆逐艦がいる夜の艦の砲の組（core/raid-world の split の夜だけ。いない夜は呼ばれない）: priority（data の enemy.ship_fire.priority_gun_ids＝扶桑型の副砲・護衛の主砲）は照らされた
// 味方の駆逐艦を先に撃ち、いなければ今の目標（light の組＝gunnery が照らす艇か艦）を撃つ。main（記録の ship_guns＝扶桑型・最上の主砲）は照らされた味方の駆逐艦だけを撃つ（艇は撃たない）。
// 照らされた（どれかの艦の探照灯か星弾の中＝a.lit。core/raid-enemy が組の前に付ける）味方の駆逐艦は、見えていて組の届く距離の内で煙幕に遮られなければ、どの艦も撃つ（照らした的にみなが
// 撃ち込む夜戦の型。照らされていない駆逐艦は撃たない＝見えた途端の一斉射撃にしない）。今の目標へは light の組の照らしに従う（今の規則のまま）。
// 乱数は seed+60（priority → main の順に core/gunnery の updateGuns が引く）。Phaser 非依存・確保しない（距離は二乗で比べる）。
import { updateGuns } from './gunnery';
import { raidShipSuppressed } from './raid-rockets';
import type { RaidGunGroup, RaidShip, RaidWorld } from './raid-types';
import { raidSmokeBlocked, raidUnitState } from './raid-units';

/** 艦 s が見ていて reachM の内の最も近い浮いている味方の駆逐艦の unit（litOnly なら照らされた艦だけ。無ければ -1） */
export function raidNearestSeenAlly(w: RaidWorld, s: RaidShip, reachM: number, litOnly = false): number {
  const r2 = reachM * reachM;
  let best = -1;
  let best2 = Infinity;
  for (let i = 0; i < w.allies.length; i++) {
    const a = w.allies[i]!;
    if (!a.afloat || a.gone || (litOnly && !a.lit) || !(s.seenLeftS[a.unit]! > 0)) continue;
    const dx = a.state.x - s.state.x;
    const dy = a.state.y - s.state.y;
    const d2 = dx * dx + dy * dy;
    if (d2 <= r2 && d2 < best2) {
      best = a.unit;
      best2 = d2;
    }
  }
  return best;
}

function stepGroup(w: RaidWorld, s: RaidShip, gr: RaidGunGroup, dt: number, realDt: number): void {
  const su = w.setup;
  // v0.14.0: 魚雷艇のロケット弾で止まっている艦は priority の組も撃たない（main＝戦艦と重巡の主砲塔は 5 インチのロケット弾では黙らない）
  const hushed = gr.fallback && raidShipSuppressed(w, s.index);
  const ally = hushed ? -1 : raidNearestSeenAlly(w, s, gr.reachM, true);
  const u = ally >= 0 ? ally : gr.fallback && !hushed ? s.target : -1;
  gr.target = u;
  const g = gr.state;
  const st = u >= 0 ? raidUnitState(w, u) : null;
  if (st === null) {
    g.illuminated = false;
    updateGuns(g, s.state, w.scratch.far, false, 0, 0, gr.params, w.rng.shipGun, realDt, dt, gr.events);
    return;
  }
  g.illuminated = ally >= 0 ? !raidSmokeBlocked(w, s.state.x, s.state.y, st.x, st.y) : s.gunnery.illuminated;
  const isBoat = u < w.boats.length;
  const al = isBoat ? null : w.allies[u - w.boats.length]!; // v0.13.1 S2: 段の船体の大きさ（駆逐艦は今の値）
  // v0.13.9: 軽巡の無閃光火薬は当たりの半長 × fit.shellLength（買っていなければ × 1。core/raid-enemy の light の組と同じ）
  updateGuns(g, s.state, st, true, al === null ? su.boatHalfLengthM : (al.kit.lengthM / 2) * su.allyTiers[al.tier]!.fit.shellLength, al === null ? su.boatHalfBeamM : al.kit.beamM / 2, gr.params, w.rng.shipGun, realDt, dt, gr.events);
}

/**
 * 艦 s の砲の組（priority → main）の 1 ステップ（艦の light の組の後）。4 つ目の引数は砲の時計の実秒＝次の 1 発までの秒だけが読む
 * （v0.13.1 IP7-2: 呼ぶ側の core/raid-enemy が中破・大破の艦の倍率を掛けた後の値。本当の実秒ではない）
 */
export function stepRaidShipGroups(w: RaidWorld, s: RaidShip, dt: number, realDt: number): void {
  if (s.priority !== null) stepGroup(w, s, s.priority, dt, realDt);
  if (s.main !== null) stepGroup(w, s, s.main, dt, realDt);
}
