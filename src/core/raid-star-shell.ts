// 殴り込みの軽巡の星弾（v0.13.9 の追加装備。値は data/raid.json の allies.fittings の star_shell）: 軽巡 1 隻が gap_s おきに敵の艦 1 隻を duration_s の間照らす。
// 照らす艦は、旗艦を砲で撃てる友軍艦（面の allyTargetMask＝U-A19 の口径の段）が浮いていて旗艦が届く内なら旗艦を先に、ほかは自分が撃てる艦のうち一番近い 1 隻（もう照らされた艦は飛ばす）。
// 照らされた艦へ撃つ友軍艦の砲はみな散布 × dispersion_factor（core/raid-ally が setup の allyStarred の写しを選ぶ）で、その艦は gun_range_m の内なら見える＝軽巡を戦艦のそばに残すわけになる。
// 開戦の open_fire_s 秒は撃たない（ユーザーの決め U-A26 と同じ）。買っていない夜は呼ばれない＝1 ビットも同じ。Phaser 非依存・乱数なし・確保しない。
import { RAID_FLAGSHIP, type RaidAlly, type RaidWorld } from './raid-types';

/** 旗艦を砲で撃てる友軍艦が浮いている（後ろに残る水上機母艦は数えない） */
function flagshipWanted(w: RaidWorld): boolean {
  const m = w.setup.stage.allyTargetMask[RAID_FLAGSHIP]!;
  for (let i = 0; i < w.allies.length; i++) {
    const a = w.allies[i]!;
    if (a.afloat && (m & (1 << a.tier)) !== 0 && !w.setup.allyTiers[a.tier]!.stayBack) return true;
  }
  return false;
}

/** 軽巡 1 隻の 1 ステップ（starGapS は次を撃つまでの実秒。照らす艦がいなければ毎ステップ探す） */
export function stepRaidStarShell(w: RaidWorld, a: RaidAlly, realDt: number): void {
  if (w.nowS < w.setup.rules.enemy.openFireS) return;
  if (a.starGapS > 0) {
    a.starGapS -= realDt;
    return;
  }
  const st = w.setup.rules.allies.fittings.star;
  const mask = w.setup.stage.allyTargetMask;
  const r2 = st.rangeM * st.rangeM;
  let best = -1;
  let best2 = r2;
  for (let i = 0; i < w.ships.length; i++) {
    const s = w.ships[i]!;
    if (s.sinking || s.starUntilS > w.nowS) continue;
    const flag = i === RAID_FLAGSHIP && flagshipWanted(w);
    if (!flag && (mask[i]! & (1 << a.tier)) === 0) continue;
    const dx = s.state.x - a.state.x;
    const dy = s.state.y - a.state.y;
    const d2 = dx * dx + dy * dy;
    if (d2 > r2) continue;
    if (flag) {
      best = i;
      break;
    }
    if (d2 < best2) {
      best2 = d2;
      best = i;
    }
  }
  if (best < 0) return;
  w.ships[best]!.starUntilS = w.nowS + st.durationS;
  a.starGapS = st.gapS;
  w.starShells++;
  w.fx?.onStarShell?.(a.unit - w.boats.length, best);
}
