// 殴り込みモード（v0.10.1 S1a）の世界の見た目と音の口（core/raid-types の RaidFx）: 世界（core/raid-*）が出来事の瞬間に呼ぶのを、絵の層（out＝systems/raid-art が渡す。水柱・砲口・爆発・
// 沈没・魚雷への射撃の水中爆発）と HUD の出来事の記録（core/raid-events）へ配る。世界の状態は読むだけ（書かない＝模擬の fx null の夜と同じ世界）。乱数を引かない。
// Phaser 非依存（out は構造の型。tests/raid-battle が偽物で回す）。確保は作る時だけ。
import { RAID_LAUNCH_EVENT_GAP_S } from '../config/raid-hud-config';
import {
  RAID_EV_ALLY_SUNK, RAID_EV_BOAT_SUNK, RAID_EV_ESCORT_DUD, RAID_EV_ESCORT_HIT, RAID_EV_ESCORT_SUNK, RAID_EV_FLAG_DUD, RAID_EV_FLAG_HIT, RAID_EV_FLAG_SUNK, RAID_EV_LAUNCH, RAID_EV_SHOT_DOWN,
  pushRaidEvent, type RaidEventLog,
} from '../core/raid-events';
import { RAID_FLAGSHIP, type RaidFx, type RaidWorld } from '../core/raid-types';
import { raidSquadActive } from '../core/raid-units';

/** 絵の層の口（systems/raid-art が満たす。無い間＝作る途中は何もしない） */
export interface RaidFxOut {
  /** 艦・味方の駆逐艦の砲の発射（砲口の閃光と大砲の音） */
  muzzle(x: number, y: number): void;
  /** 着弾の水柱（hit は艇・艦に当たった） */
  splash(x: number, y: number, hit: boolean): void;
  /** 魚雷が艦の船体に当たった（dud は不発＝小さい版） */
  torpedoHit(x: number, y: number, dud: boolean): void;
  /** 艇（unit が艇の数より小さい）か味方の駆逐艦が沈み始めた */
  unitSunk(unit: number): void;
  /** 魚雷への射撃で魚雷が壊れた（壊れた所） */
  shotDown(x: number, y: number): void;
}

export class RaidFxBridge implements RaidFx {
  /** 世界（createRaidWorld の後に書く） */
  w: RaidWorld | null = null;
  out: RaidFxOut | null = null;
  /** 隊ごと（最後は味方の駆逐艦）の最後の「雷撃」の知らせの秒 */
  private readonly lastLaunchS: Float64Array;

  constructor(private readonly events: RaidEventLog, squads: number) {
    this.lastLaunchS = new Float64Array(squads + 1).fill(-Infinity);
  }

  onShellFire(x: number, y: number): void {
    this.out?.muzzle(x, y);
  }

  onShellImpact(x: number, y: number, hit: boolean): void {
    this.out?.splash(x, y, hit);
  }

  /** 命中は呼ばれた後に数える（core/raid-torpedoes）＝旗艦への命中の数はここでは hitsTaken + 1 */
  onTorpedoHit(shipIndex: number, x: number, y: number, dud: boolean): void {
    this.out?.torpedoHit(x, y, dud);
    const w = this.w;
    if (w === null) return;
    const s = w.ships[shipIndex]!;
    if (shipIndex === RAID_FLAGSHIP) pushRaidEvent(this.events, dud ? RAID_EV_FLAG_DUD : RAID_EV_FLAG_HIT, s.hitsTaken + 1, s.kit.hitsToSink, w.nowS);
    else pushRaidEvent(this.events, dud ? RAID_EV_ESCORT_DUD : RAID_EV_ESCORT_HIT, shipIndex, 0, w.nowS);
  }

  onShipSinking(shipIndex: number, magazine: boolean): void {
    const w = this.w;
    if (w === null) return;
    pushRaidEvent(this.events, shipIndex === RAID_FLAGSHIP ? RAID_EV_FLAG_SUNK : RAID_EV_ESCORT_SUNK, magazine ? 1 : 0, shipIndex, w.nowS);
  }

  onUnitSunk(unit: number): void {
    this.out?.unitSunk(unit);
    const w = this.w;
    if (w === null) return;
    if (unit < w.boats.length) {
      const sq = w.squads[w.boats[unit]!.squad]!;
      pushRaidEvent(this.events, RAID_EV_BOAT_SUNK, sq.index, raidSquadActive(sq), w.nowS);
    } else pushRaidEvent(this.events, RAID_EV_ALLY_SUNK, unit - w.boats.length, 0, w.nowS);
  }

  /** 同じ隊の雷撃の知らせは RAID_LAUNCH_EVENT_GAP_S の内に重ねない（扇の 4 本 × 3 隻） */
  onTorpedoLaunch(unit: number): void {
    const w = this.w;
    if (w === null) return;
    const k = unit < w.boats.length ? w.boats[unit]!.squad : this.lastLaunchS.length - 1;
    if (w.nowS - this.lastLaunchS[k]! < RAID_LAUNCH_EVENT_GAP_S) return;
    this.lastLaunchS[k] = w.nowS;
    pushRaidEvent(this.events, RAID_EV_LAUNCH, unit < w.boats.length ? k : -1, 0, w.nowS);
  }

  onTorpedoShotDown(ship: number, _torpedo: number, x: number, y: number): void {
    this.out?.shotDown(x, y);
    const w = this.w;
    if (w !== null) pushRaidEvent(this.events, RAID_EV_SHOT_DOWN, ship, 0, w.nowS);
  }
}
