// 37mm・40mm で輸送船を沈める（v0.9.1 IP1。core/transport-gunfire の規則）の世界の側: 艦への機銃（systems/ship-gun）の弾が隊の輸送船に当たり、その弾が重い組（ship_effective）なら
// 溜まりに足し、炎上・燃料の誘爆・機関部炎上の出来事を数える（2 行目の「輸送船が炎上！」など＝ui/gunfire-lines が通し番号と種類を読む）。沈む時は呼ぶ側の sink（systems/world-arms の
// buildArms が作る: 魚雷で沈む時と同じ playSinking・隊がすべて出たら一斉発射を捨てる・撃破の爆発と命中スロー）。
// 作るのは ArmsStep が 1 回だけ（of）: 艦への機銃があり、隊に輸送船がいて、その記録に gun_sinking があり、艇の砲に重い組がある世界だけ。無い世界は null＝乱数の系列 seed+50 も作らない
// （us_02・us_06 のほかの任務と、重い組の無い Elco 77 の既定の us_01 は 1 ビットも変わらない）。Phaser 非依存・確保は作る時だけ。距離の平方根は重い組の命中の時だけ 1 回。
import type { BoatState } from '../core/boat-motion';
import { GUN_FIRING, type GunBatteryParams, type GunBatteryState } from '../core/gun-battery';
import { SeededRng } from '../core/rng';
import { TG_FIRE, TG_NONE, TRANSPORT_GUNFIRE_SEED_OFFSET, createTransportGunfire, hitTransportWithGun, type TransportGunfireParams, type TransportGunfireState } from '../core/transport-gunfire';

/** 隊の読む部分（systems/destroyer-group がそのまま満たす） */
export interface TransportGunfireGroup {
  readonly transportIndex?: number;
  readonly ships: readonly { readonly state: BoatState }[];
}

/** 沈める口（輸送船の隊の添字と着弾点） */
export type TransportSink = (i: number, x: number, y: number) => void;

/** 兵装の材料（systems/arms-step の ArmsKit.transportGun。p は輸送船の記録の gun_sinking＝無ければ null） */
export interface TransportGunKit {
  readonly p: TransportGunfireParams | null;
  /** 艇の砲の組ごとの重い組の印（config/loadout-data の getBoatShipEffective。組の順は砲の groups と同じ） */
  readonly effective: readonly boolean[];
  readonly sink: TransportSink;
}

export class TransportGunfire {
  readonly state: TransportGunfireState = createTransportGunfire();
  /** 重い組の命中ごとに 1 回（seed+50） */
  readonly rng: SeededRng;
  /** 出来事の通し番号と種類（core/transport-gunfire の TG_FIRE・TG_BLAST・TG_BURNT。2 行目） */
  evSeq = 0;
  evKind = TG_NONE;
  /** 撃っている標的が輸送船で、もう重い組が当たっている（右の兵装の上の文を「砲が効く」に。撃っていない間は前の値のまま） */
  onTransport = false;
  private readonly damage: number[] = [];
  private readonly effective: boolean[] = [];

  private constructor(
    readonly p: TransportGunfireParams,
    /** 隊の輸送船の添字 */
    readonly index: number,
    gun: GunBatteryParams,
    effective: readonly boolean[],
    seed: number,
    private readonly sink: TransportSink,
    /** 自艇と輸送船の状態（世界の物をそのまま持つ。命中の時の距離） */
    private readonly boat: BoatState,
    private readonly ship: BoatState,
  ) {
    this.rng = new SeededRng((seed + TRANSPORT_GUNFIRE_SEED_OFFSET) >>> 0);
    for (let i = 0; i < gun.groups.length; i++) {
      this.damage.push(gun.groups[i]!.damage);
      this.effective.push(effective[i] === true);
    }
  }

  /** 作れる世界だけ作る（kit.p は輸送船の記録の gun_sinking＝無ければ null・kit.effective に重い組が無ければ null。隊の transportIndex は輸送船の添字＝無ければ −1 か無い） */
  static of(kit: TransportGunKit, group: TransportGunfireGroup, boat: BoatState, gun: GunBatteryParams, seed: number): TransportGunfire | null {
    const i = group.transportIndex ?? -1;
    if (kit.p === null || i < 0 || !gun.groups.some((_g, k) => kit.effective[k] === true)) return null;
    return new TransportGunfire(kit.p, i, gun, kit.effective, seed, kit.sink, boat, group.ships[i]!.state);
  }

  /** 艦への機銃の弾が隊の艦 i に当たった（組 gi・着弾点）。輸送船でない艦と軽い組は何もしない（今どおり効かない） */
  hit(i: number, gi: number, x: number, y: number): void {
    if (i !== this.index || this.effective[gi] !== true) return;
    const boat = this.boat;
    const ship = this.ship;
    const k = hitTransportWithGun(this.state, this.p, this.damage[gi]!, Math.sqrt((ship.x - boat.x) * (ship.x - boat.x) + (ship.y - boat.y) * (ship.y - boat.y)), this.rng);
    if (k === TG_NONE) return;
    this.evKind = k;
    this.evSeq++;
    if (k !== TG_FIRE) this.sink(i, x, y);
  }

  /** 艦への機銃の段の後（毎ステップ）: 撃っている間だけ標的が輸送船か（重い組が 1 発でも当たった後）を覚える */
  track(b: GunBatteryState): void {
    if (b.status === GUN_FIRING) this.onTransport = b.target === this.index && this.state.hits > 0;
  }
}
