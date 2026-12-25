// 殴り込みの戦艦の両用砲指揮装置（v0.13.9 の追加装備。値は data/raid.json の allies.fittings の second_battery）: 主砲とは別の 5 インチの組が、自分の的を撃つ。
// 的は駆逐艦の段が撃てる護衛（ユーザーの決め U-A19 の口径の段＝5 インチは駆逐艦まで）のうち、見えている一番近い 1 隻。旗艦は撃たない（番号 0 を走査しない）。
// 今の砲の組（記録の砲と主砲の目標）には触らない＝主砲の邪魔をせず、近い駆逐艦の相手が増える（今の 5 インチ砲の的を付け替える形は、模擬で勝ちが下がった）。
// 散布はブラックキャットの観測と軽巡の星弾の光で主砲と同じだけ締まる（tier の batteryLit の写し）。砲の時計は傷みの倍率込み（gunDt）・開戦の open_fire_s 秒は撃たない（open）。乱数は seed+67（この組の散布だけ）。買っていない夜は a.battery が null＝1 ビットも同じ。
// core/raid-ally と互いに import する（関数だけ＝core/raid-blackcat と同じ形）。Phaser 非依存・毎ステップ確保しない。
import { createGunneryState, updateGuns, type GunneryParams, type GunneryState, type ShellEvents } from './gunnery';
import { raidAllyDamageShip } from './raid-ally';
import { RAID_TIER_DD } from './raid-refit';
import type { RaidAlly, RaidShip, RaidWorld } from './raid-types';

/** 組 1 つの持ち物（砲 1 種の値・弾と時計・出来事・今の的の艦の番号〔-1 は無し〕） */
export interface RaidSecondBattery {
  readonly params: GunneryParams;
  readonly state: GunneryState;
  readonly events: RaidBatteryEvents;
  target: number;
}
/** この組の砲の出来事（1 夜に 1 回作る。w は世界を作った後に付ける＝core/raid-world）。着弾が当たれば今の的の艦へ被害（core/raid-ally の raidAllyDamageShip） */
export class RaidBatteryEvents implements ShellEvents {
  w: RaidWorld | null = null;
  constructor(private readonly allyIndex: number) {}
  onFire(_g: number, x: number, y: number): void {
    this.w!.fx?.onAllyBatteryFire?.(this.allyIndex, x, y);
  }
  onImpact(g: number, x: number, y: number, hit: boolean): void {
    const w = this.w!;
    w.fx?.onShellImpact(x, y, hit);
    const a = w.allies[this.allyIndex]!;
    const b = a.battery!;
    if (!hit || b.target < 0) return;
    const s = w.ships[b.target]!;
    if (s.sinking) return;
    a.gunHits++;
    raidAllyDamageShip(w, s, b.params.guns[g]!.damage);
  }
}
/** 段の値（setup.allyTiers の battery。無ければ null）から 1 隻ぶんを作る */
export function createRaidSecondBattery(params: GunneryParams | null, pool: number, headingDeg: number, allyIndex: number): RaidSecondBattery | null {
  return params === null ? null : { params, state: createGunneryState(params, pool, headingDeg), events: new RaidBatteryEvents(allyIndex), target: -1 };
}
/** 今の的 s へ撃つ散布の写しの番号（tier の batteryLit: 0 そのまま・1 ブラックキャットの観測・2 星弾の光・3 どちらも） */
export function raidBatteryLit(w: RaidWorld, s: RaidShip): number {
  return (w.cats !== null && w.cats.onStation > 0 ? 1 : 0) + (s.starUntilS > w.nowS ? 2 : 0);
}
/** 戦艦 1 隻の 1 ステップ: 見えている的（見る距離の内・探照灯を点けている・撃ったばかり）を選び直して撃つ。的が無い間も時計と飛んでいる弾は進む */
export function stepRaidSecondBattery(w: RaidWorld, a: RaidAlly, b: RaidSecondBattery, open: boolean, gunDt: number, dt: number): void {
  const tr = w.setup.allyTiers[a.tier]!;
  const mask = w.setup.stage.allyTargetMask;
  const reach = b.params.guns[0]!.effectiveM;
  const flashS = w.setup.rules.doctrines.decoy.flashHoldS;
  const sight2 = tr.sightM * tr.sightM;
  let best = -1;
  let best2 = reach * reach;
  if (open) {
    for (let i = 1; i < w.ships.length; i++) {
      const s = w.ships[i]!;
      if (s.sinking || (mask[i]! & (1 << RAID_TIER_DD)) === 0) continue;
      const dx = s.state.x - a.state.x;
      const dy = s.state.y - a.state.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= best2 || !(d2 <= sight2 || s.gunnery.light.on || w.nowS - s.firedS <= flashS)) continue;
      best = i;
      best2 = d2;
    }
  }
  b.target = best;
  b.state.illuminated = best >= 0;
  if (best < 0) {
    updateGuns(b.state, a.state, w.scratch.far, false, 0, 0, b.params, w.rng.allyBattery, gunDt, dt, b.events);
    return;
  }
  const s = w.ships[best]!;
  updateGuns(b.state, a.state, s.state, true, s.kit.lengthM / 2, s.kit.beamM / 2, tr.batteryLit[raidBatteryLit(w, s)]!, w.rng.allyBattery, gunDt, dt, b.events);
}
