// 殴り込みの水上機母艦（v0.13.1 IP5。core/raid-tender）の危うさの物差し（Phaser 非依存・乱数なし・毎ステップ確保しない）: 艦の先の位置・艦の脅威の輪（砲の夜の有効射程と雷撃の撃つ距離）・
// 点の選びの前の艦と味方の艦の速度の写し・母艦が点へ向かう道の上の余裕（どの点も輪の外なら安全）・海の角の重み。ユーザーの要望（2026-12-21）「敵の砲撃を受けない距離感で」。
import type { BoatState } from './boat-motion';
import type { RaidTenderRule } from './raid-refit';
import type { RaidAlly, RaidShip, RaidWorld } from './raid-types';

/** 艦 st の tS 実秒先の位置（今の速さと向きのまま。世界の秒は実秒 × timeScale＝core/raid-world と同じ）を out へ */
export function raidShipAhead(st: BoatState, tS: number, timeScale: number, out: { x: number; y: number }): void {
  const r = (st.headingDeg * Math.PI) / 180;
  const d = st.speedMps * tS * timeScale;
  out.x = st.x + Math.sin(r) * d;
  out.y = st.y - Math.cos(r) * d;
}

/** 艦 s の砲（艇へ撃つ組・味方の艦を撃つ組）の夜の有効射程の最大 m */
export function raidShipGunReachM(s: RaidShip): number {
  let r = 0;
  const g = s.gunParams.guns;
  for (let k = 0; k < g.length; k++) if (g[k]!.effectiveM > r) r = g[k]!.effectiveM;
  if (s.priority !== null && s.priority.reachM > r) r = s.priority.reachM;
  if (s.main !== null && s.main.reachM > r) r = s.main.reachM;
  return r;
}

/** 艦 s の雷撃の撃つ距離 m（雷撃の残る艦だけ。core/raid-enemy-torpedoes と同じ値。無ければ 0） */
export function raidShipTorpedoReachM(w: RaidWorld, s: RaidShip): number {
  return s.torpedoesLeft > 0 ? w.setup.rules.enemy.torpedoAttack.fireRangeM : 0;
}

/** 艦 s の脅威の輪の半径 m（砲と雷撃の大きい方。探りと tests の物差し） */
export function raidShipThreatM(w: RaidWorld, s: RaidShip): number {
  return Math.max(raidShipGunReachM(s), raidShipTorpedoReachM(w, s));
}

/**
 * 艦ごとの世界の速度（× time_scale＝実秒あたり m）・砲の輪・雷撃の輪を w.scratch.tenderShips へ、母艦 self のほかの浮いている味方の艦の位置と速度を w.scratch.tenderAllies へ
 * （いない艦は x が NaN。点の選びの前に 1 回）
 */
export function raidTenderPrepShips(w: RaidWorld, self: RaidAlly): void {
  const ts = w.setup.timeScale;
  const out = w.scratch.tenderShips;
  for (let i = 0; i < w.ships.length; i++) {
    const s = w.ships[i]!;
    const r = (s.state.headingDeg * Math.PI) / 180;
    out[4 * i] = Math.sin(r) * s.state.speedMps * ts;
    out[4 * i + 1] = -Math.cos(r) * s.state.speedMps * ts;
    out[4 * i + 2] = raidShipGunReachM(s);
    out[4 * i + 3] = raidShipTorpedoReachM(w, s);
  }
  const al = w.scratch.tenderAllies;
  for (let k = 0; k < w.allies.length; k++) {
    const o = w.allies[k]!;
    if (o === self || !o.afloat || o.gone) {
      al[4 * k] = NaN;
      continue;
    }
    const r = (o.state.headingDeg * Math.PI) / 180;
    al[4 * k] = o.state.x;
    al[4 * k + 1] = o.state.y;
    al[4 * k + 2] = Math.sin(r) * o.state.speedMps * ts;
    al[4 * k + 3] = -Math.cos(r) * o.state.speedMps * ts;
  }
}

/** 道の危うさ（raidTenderPathRisk の出口。w.scratch.tenderRisk） */
export interface RaidTenderRisk {
  /** 余裕（距離 − 輪 − threat_margin_m）の一番小さい値 m（0 以上が安全。艦がいなければ Infinity） */
  min: number;
  /** 点ごとの一番危うい艦の足りない分（砲の輪と雷撃の輪の足りない分の和）の平均 m（0 が安全。輪の内へ深く・長くいるほど大きい） */
  exposure: number;
}

/**
 * 母艦が (x, y) から点 (px, py) へ速さ v（世界の m/s）で真っ直ぐ向かう（着けば止まる）間、先の lookahead_s 実秒の samples 点で、今の速さと向きのまま進む敵の艦（沈み始めていない全部）との
 * 余裕を out へ。砲の輪はいつも・雷撃の輪は、その艦が見ているほかの味方の艦が母艦より近くない時だけ数える（護衛は見ていて撃つ距離の内の一番近い味方の艦へ撃つ＝core/raid-enemy-torpedoes。
 * 錨の艦が母艦より近ければその艦が的になる＝後ろに着く意味）。raidTenderPrepShips の後に呼ぶ
 */
export function raidTenderPathRisk(w: RaidWorld, x: number, y: number, px: number, py: number, v: number, rule: RaidTenderRule, out: RaidTenderRisk): void {
  const ts = w.setup.timeScale;
  const sh = w.scratch.tenderShips;
  const al = w.scratch.tenderAllies;
  let ux = px - x;
  let uy = py - y;
  const L = Math.sqrt(ux * ux + uy * uy);
  if (L > 1e-9) {
    ux /= L;
    uy /= L;
  }
  let best = Infinity;
  let exp = 0;
  for (let j = 1; j <= rule.samples; j++) {
    const t = (rule.lookaheadS * j) / rule.samples;
    const go = Math.min(L, v * t * ts);
    const tx = x + ux * go;
    const ty = y + uy * go;
    let ej = 0;
    for (let i = 0; i < w.ships.length; i++) {
      const s = w.ships[i]!;
      if (s.sinking) continue;
      const sx = s.state.x + sh[4 * i]! * t;
      const sy = s.state.y + sh[4 * i + 1]! * t;
      const d = Math.sqrt((sx - tx) * (sx - tx) + (sy - ty) * (sy - ty));
      const cg = d - sh[4 * i + 2]! - rule.threatMarginM;
      let e = cg < 0 ? -cg : 0;
      if (cg < best) best = cg;
      const tr = sh[4 * i + 3]!;
      if (tr > 0 && d < tr + rule.threatMarginM) {
        // その艦が見ているほかの味方の艦が母艦より近ければ雷撃はその艦へ（見えていない艦は守りにならない。母艦は大きく先に見つかる）
        let nearer = false;
        for (let k = 0; k < w.allies.length && !nearer; k++) {
          const ox = al[4 * k]!;
          if (Number.isNaN(ox) || !(s.seenLeftS[w.allies[k]!.unit]! > 0)) continue;
          const dx = ox + al[4 * k + 2]! * t - sx;
          const dy = al[4 * k + 1]! + al[4 * k + 3]! * t - sy;
          if (dx * dx + dy * dy < d * d) nearer = true;
        }
        if (!nearer) {
          const ct = d - tr - rule.threatMarginM;
          e -= ct;
          if (ct < best) best = ct;
        }
      }
      if (e > ej) ej = e;
    }
    exp += ej;
  }
  out.min = best;
  out.exposure = exp / rule.samples;
}

/** 縁の内の長方形（縁から m の内・幅 w・高さ h）の一番近い角から cornerM の内の点の重み m（角へ 1 m 寄るごとに cornerWeight） */
export function raidTenderCornerCost(x: number, y: number, w: number, h: number, m: number, cornerM: number, cornerWeight: number): number {
  const cx = Math.max(0, Math.min(x - m, w - m - x));
  const cy = Math.max(0, Math.min(y - m, h - m - y));
  const d = Math.sqrt(cx * cx + cy * cy);
  return d >= cornerM ? 0 : cornerWeight * (cornerM - d);
}
