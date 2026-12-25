// 殴り込みの作戦図（v0.13.11。編成の画面と一時停止の画面の、方針の攻め方の線）: 全体方針と隊の数から、どの隊がどの役でどちらの側から寄るか。割り振りの元は core/raid-doctrine（夜の世界）で、
// ここは出撃の前に分かる形だけ＝図は見本（夜は敵の見つけ方・照明弾・締め切りで変わる）。自動の最初の選びは夜の世界と同じ関数（raidAutoPick）を呼ぶ＝図と夜が食い違わない。Phaser 非依存・乱数なし。
import { RAID_DOCTRINE_ASSAULT, RAID_DOCTRINE_AUTO, RAID_DOCTRINE_DECOY_STEALTH, RAID_DOCTRINE_ENVELOP, RAID_DOCTRINE_WAVES } from './raid-data';

/** 自動の選びに要る data の値（doctrines.auto の一部） */
export interface RaidAutoRule {
  readonly assaultBelowS: number;
  readonly envelopMinEscorts: number;
}
/**
 * 自動の最初の選び（戦力と、出撃の前に分かる状況から）: 夜明けまで assault_below_s を切っていれば回り込む間が無いので強襲・2 隊以上で護衛が envelop_min_escorts 隻以上（厚い護衛）なら包囲連携・
 * ほかは陽動＋奇襲（1 隊なら奇襲）
 */
export function raidAutoPick(leftS: number, squads: number, escorts: number, au: RaidAutoRule): number {
  if (leftS < au.assaultBelowS) return RAID_DOCTRINE_ASSAULT;
  return squads >= 2 && escorts >= au.envelopMinEscorts ? RAID_DOCTRINE_ENVELOP : RAID_DOCTRINE_DECOY_STEALTH;
}

/** 線の役: 強襲・陽動・奇襲（反対の側から静かに）・側面（左右の正横） */
export type RaidLaneRole = 'assault' | 'decoy' | 'stealth' | 'flank';
export interface RaidLane {
  /** 隊の番号（0 から） */
  readonly squad: number;
  readonly role: RaidLaneRole;
  /** 寄る側: 手前（味方の出発点の側）か、艦隊の向こう側 */
  readonly far: boolean;
  /** 撃つ順（0 から。波状攻撃だけ 1 隊ずつ・ほかはみな 0） */
  readonly order: number;
}

/** 隊ごとの線（番号の順）。doctrine は効いている方針（自動は raidAutoPick の後）・decoyMinSquads は陽動を出す隊の数（data の doctrines.auto） */
export function raidPlanLanes(doctrine: number, squads: number, decoyMinSquads: number): RaidLane[] {
  const out: RaidLane[] = [];
  for (let i = 0; i < squads; i++) {
    if (doctrine === RAID_DOCTRINE_DECOY_STEALTH || doctrine === RAID_DOCTRINE_AUTO) {
      const decoy = i === 0 && squads >= decoyMinSquads; // 番号の小さい隊が陽動
      out.push({ squad: i, role: decoy ? 'decoy' : 'stealth', far: !decoy, order: 0 });
    } else if (doctrine === RAID_DOCTRINE_ENVELOP || doctrine === RAID_DOCTRINE_WAVES) {
      out.push({ squad: i, role: 'flank', far: i % 2 === 1, order: doctrine === RAID_DOCTRINE_WAVES ? i : 0 }); // 左右の数をそろえる
    } else out.push({ squad: i, role: 'assault', far: false, order: 0 });
  }
  return out;
}
