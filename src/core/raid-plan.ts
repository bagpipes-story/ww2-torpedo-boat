// 殴り込みの作戦図（v0.13.11。編成の画面と一時停止の画面の、方針の攻め方の線）: 全体方針と隊の数から、どの隊がどの役でどちらの側から寄るか。割り振りの元は core/raid-doctrine（夜の世界）で、
// ここは出撃の前に分かる形だけ＝図は見本（夜は敵の見つけ方・照明弾・締め切りで変わる）。自動の最初の選びは夜の世界と同じ関数（raidAutoPick）を呼ぶ＝図と夜が食い違わない。Phaser 非依存・乱数なし。
import { RAID_DOCTRINE_ASSAULT, RAID_DOCTRINE_AUTO, RAID_DOCTRINE_DECOY_STEALTH, RAID_DOCTRINE_ENVELOP, RAID_DOCTRINE_WAVES } from './raid-data';
import { RAID_TIER_CA, RAID_TIER_CL } from './raid-refit';
import { raidWaveWidth } from './raid-waves';
import { ktToMps } from './units';

/** 自動の選びに要る data の値（doctrines.auto の一部） */
export interface RaidAutoRule {
  readonly assaultBelowS: number;
  readonly envelopMinEscorts: number;
  readonly wavesMinSquads: number;
  readonly wavesMinFleetKt: number;
  readonly wavesMaxEscorts: number;
  readonly wavesCruiserFrom: number;
  readonly wavesCruiserMaxEscorts: number;
  readonly wavesMinLeftS: number;
}
/**
 * 自動の最初の選び（戦力と、出撃の前に分かる状況から）: 夜明けまで assault_below_s を切っていれば回り込む間が無いので強襲・夜明けまで waves_min_left_s 以上あって隊が waves_min_squads 以上
 * で、艦隊が waves_min_fleet_kt 以上の速さで（遅い艦隊は回り込める）護衛が waves_max_escorts 隻まで（大艦隊は一方からでは崩れない）
 * なら波状攻撃（v0.13.14）。友軍の軽巡・重巡（cruisers）が waves_cruiser_from 隻以上いて戦艦（battleships）がいなければ、回り込む間に護衛が減る包囲連携の方がよいので waves_cruiser_max_escorts 隻まで（戦艦がいれば 1 波目でも旗艦が弱り、波状攻撃が同じか上）・2 隊以上で護衛が envelop_min_escorts 隻以上（厚い護衛）なら包囲連携・ほかは陽動＋奇襲（1 隊なら奇襲）
 */
export function raidAutoPick(leftS: number, squads: number, escorts: number, fleetSpeedMps: number, cruisers: number, battleships: number, au: RaidAutoRule): number {
  if (leftS < au.assaultBelowS) return RAID_DOCTRINE_ASSAULT;
  const maxEscorts = battleships === 0 && cruisers >= au.wavesCruiserFrom ? au.wavesCruiserMaxEscorts : au.wavesMaxEscorts;
  if (leftS >= au.wavesMinLeftS && squads >= au.wavesMinSquads && fleetSpeedMps >= ktToMps(au.wavesMinFleetKt) && escorts <= maxEscorts) return RAID_DOCTRINE_WAVES;
  return squads >= 2 && escorts >= au.envelopMinEscorts ? RAID_DOCTRINE_ENVELOP : RAID_DOCTRINE_DECOY_STEALTH;
}

/** 友軍の巡洋艦の段か（軽巡・重巡） */
export const raidCruiserTier = (tier: number): boolean => tier === RAID_TIER_CL || tier === RAID_TIER_CA;

/** 線の役: 強襲・陽動・奇襲（反対の側から静かに）・側面（左右の正横）・波の 1 列目（遠めで撃ち、そろって斜めに煙を引いて離れる）・後ろの波（煙の間を抜けて扇に開き、近くで撃つ） */
export type RaidLaneRole = 'assault' | 'decoy' | 'stealth' | 'flank' | 'front' | 'fan';
/** 波状攻撃の線に要る data の値（doctrines.waves の一部） */
export interface RaidWaveRule {
  readonly waveSize: number;
  readonly frontLaneDeg: number;
  readonly spreadDeg: number;
  readonly frontFireRangeM: number;
  readonly fireRangeM: number;
}
export interface RaidLane {
  /** 隊の番号（0 から） */
  readonly squad: number;
  readonly role: RaidLaneRole;
  /** 寄る側: 手前（味方の出発点の側）か、艦隊の向こう側 */
  readonly far: boolean;
  /** 波の番号＝撃つ順（0 から。波状攻撃だけ・ほかはみな 0） */
  readonly order: number;
  /** 波の線だけ: 撃つ方位（旗艦から見て味方の側の真ん中から。度・右が正）と撃つ距離 m */
  readonly offDeg: number;
  readonly rangeM: number;
}

/**
 * 波状攻撃の線（core/raid-waves の割り振りと同じ形。番号の小さい隊ほど旗艦に近い所から出る＝前の波）: 1 列目は front_lane_deg・後ろの波は spread_deg おき。後ろの波が 1 隊なら半分だけ開く（夜は今いる側・図は右）
 */
function waveLanes(squads: number, wv: RaidWaveRule): RaidLane[] {
  const width = raidWaveWidth(squads, wv.waveSize);
  return Array.from({ length: squads }, (_, i): RaidLane => {
    const order = Math.floor(i / width);
    const n = Math.min(width, squads - order * width);
    const deg = order === 0 ? wv.frontLaneDeg : wv.spreadDeg;
    const offDeg = n === 1 && order > 0 ? deg / 2 : ((i % width) - (n - 1) / 2) * deg;
    return { squad: i, role: order === 0 ? 'front' : 'fan', far: false, order, offDeg, rangeM: order === 0 ? wv.frontFireRangeM : wv.fireRangeM };
  });
}

/** 隊ごとの線（番号の順）。doctrine は効いている方針（自動は raidAutoPick の後）・decoyMinSquads は陽動を出す隊の数（data の doctrines.auto）・waves は data の doctrines.waves */
export function raidPlanLanes(doctrine: number, squads: number, decoyMinSquads: number, waves: RaidWaveRule): RaidLane[] {
  if (doctrine === RAID_DOCTRINE_WAVES && squads > 1) return waveLanes(squads, waves);
  const lane = (squad: number, role: RaidLaneRole, far: boolean): RaidLane => ({ squad, role, far, order: 0, offDeg: 0, rangeM: 0 });
  const out: RaidLane[] = [];
  for (let i = 0; i < squads; i++) {
    if (doctrine === RAID_DOCTRINE_DECOY_STEALTH || doctrine === RAID_DOCTRINE_AUTO || doctrine === RAID_DOCTRINE_WAVES) {
      const decoy = i === 0 && squads >= decoyMinSquads; // 番号の小さい隊が陽動（波状攻撃の 1 隊は重ねる波が無い＝奇襲。core/raid-doctrine と同じ）
      out.push(lane(i, decoy ? 'decoy' : 'stealth', !decoy));
    } else if (doctrine === RAID_DOCTRINE_ENVELOP) out.push(lane(i, 'flank', i % 2 === 1)); // 左右の数をそろえる
    else out.push(lane(i, 'assault', false));
  }
  return out;
}
