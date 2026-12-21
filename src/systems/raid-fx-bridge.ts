// 殴り込みモード（v0.10.1 S1a）の世界の見た目と音の口（core/raid-types の RaidFx）: 世界（core/raid-*）が出来事の瞬間に呼ぶのを、絵の層（out＝systems/raid-art が渡す。水柱・砲口・爆発・
// 沈没・魚雷への射撃の水中爆発）と HUD の出来事の記録（core/raid-events）へ配る。世界の状態は読むだけ（書かない＝模擬の fx null の夜と同じ世界）。乱数を引かない。
// Phaser 非依存（out は構造の型。tests/raid-battle が偽物で回す）。確保は作る時だけ。
// v0.10.1 IP1（ユーザーの実機の感想「射出元が艦の中心から全部出ているため不自然」）: 砲口の閃光は艦の絵の砲座から（aim＝systems/raid-ships-view の muzzleOf が撃った艦を位置で見分けて
//   出たばかりの弾に砲座を当てる。無い間＝作る途中・tests の偽物は艦の中心から）。
// v0.10.1 IP2（ユーザーの要望 2026-12-05「…主砲、副砲、敵の駆逐艦の魚雷から集中砲火…」）: 味方の駆逐艦がいる夜の砲の組（1＝priority の副砲・護衛の主砲・2＝main の扶桑型・最上の主砲）の
//   発射と着弾（主砲は大きい閃光と水柱）・護衛の雷撃の知らせ（RAID_LAUNCH_EVENT_GAP_S の内に重ねない）・敵の魚雷が味方の駆逐艦に当たった（魚雷の命中の見た目と知らせ）。
// v0.10.1 IP3（ユーザーの要望 2026-12-06「戦艦の主砲の水柱はもっと大きく差別化してください。」）: 主砲の着弾は撃った砲の id（組の params の guns[gunIndex]）を絵へ渡す（絵が砲で水柱と直撃の大きさを選ぶ）。
import { RAID_LAUNCH_EVENT_GAP_S } from '../config/raid-hud-config';
import {
  RAID_EV_AIR_BOMB_HIT, RAID_EV_AIR_DOWN, RAID_EV_AIR_FLARE, RAID_EV_AIR_FLARE_ME, RAID_EV_AIR_GROUNDED, RAID_EV_AIR_LAUNCH, RAID_EV_AIR_RUN_ME, RAID_EV_ALLY_SUNK, RAID_EV_ALLY_TORPEDOED, RAID_EV_BOAT_SUNK, RAID_EV_CAT_ARRIVE, RAID_EV_CAT_RECALL, RAID_EV_TENDER_ATTACK, RAID_EV_ENEMY_TORPEDO, RAID_EV_ESCORT_DUD, RAID_EV_ESCORT_HIT, RAID_EV_ESCORT_SUNK, RAID_EV_FLAG_DUD, RAID_EV_FLAG_HIT, RAID_EV_FLAG_SUNK,
  RAID_EV_LAUNCH, RAID_EV_SHOT_DOWN, pushRaidEvent, type RaidEventLog,
} from '../core/raid-events';
import type { RaidAirFx } from '../core/raid-air';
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
  /** v0.10.1 IP2: 主砲の発射（大きい閃光）と着弾（IP3: gunId＝砲の id で外れは高い水柱・直撃は爆発） */
  bigMuzzle(x: number, y: number): void;
  bigSplash(x: number, y: number, hit: boolean, gunId: string): void;
}

/**
 * v0.10.4 S2: 水上機の絵の口（systems/raid-air-view が満たす。機・照明弾・落ちる爆弾は絵が状態を読む＝ここは出来事の瞬間だけ）。hits は当たった艇の数（0 なら水柱）。
 * v0.10.4 S2b: 照明弾と投下の音・撃墜の見た目
 */
export interface RaidAirOut {
  bombImpact(x: number, y: number, hits: number): void;
  flare(x: number, y: number): void;
  bombRelease(x: number, y: number): void;
  planeDown(x: number, y: number): void;
}

/** v0.13.1 S2（U-A20）: ブラックキャットの絵の口（systems/raid-cat-view が満たす。機の位置は絵が状態を読む＝ここは発進と投下の瞬間だけ） */
export interface RaidCatOut {
  catLaunch(cat: number): void;
  /** 的の艦 ship の上で照明弾と爆弾を落とした（(x, y) は機の位置） */
  catDrop(cat: number, ship: number, x: number, y: number): void;
  /** v0.13.1 IP2: 爆弾 bomb が着いた（hit＝的の艦に当たった） */
  catBomb(cat: number, ship: number, bomb: number, hit: boolean): void;
}

/** 砲口の点の口（systems/raid-ships-view が満たす）: (x, y) にいる艦の出たばかりの弾の砲口を out へ（無ければ (x, y)） */
export interface RaidMuzzleAim {
  muzzleOf(x: number, y: number, out: { x: number; y: number }): { x: number; y: number };
  /** v0.10.1 IP2: 艦 ship の砲の組 group（1＝priority・2＝main）の出たばかりの弾の砲口を out へ（無ければ (x, y)） */
  muzzleOfGroup(ship: number, group: number, x: number, y: number, out: { x: number; y: number }): { x: number; y: number };
}

export class RaidFxBridge implements RaidFx, RaidAirFx {
  /** 世界（createRaidWorld の後に書く） */
  w: RaidWorld | null = null;
  out: RaidFxOut | null = null;
  /** 砲口の点（v0.10.1 IP1。raid-scene が艦の絵の後に置く。無い間は艦の中心） */
  aim: RaidMuzzleAim | null = null;
  /** v0.10.4 S2: 水上機の絵（水上機のいる面だけ raid-scene が置く） */
  airOut: RaidAirOut | null = null;
  /** v0.13.1 S2: ブラックキャットの絵（水上機母艦のいる夜だけ raid-scene が置く） */
  catOut: RaidCatOut | null = null;
  /** v0.10.4 S2b: 乗っている隊（systems/raid-battle が乗るたびに書く。-1 は無い）＝水上機の警告「照明弾！」「爆撃進路！ 転舵でかわせ」はこの隊だけ */
  boarded = -1;
  private readonly pt = { x: 0, y: 0 };
  /** 隊ごと（最後は味方の駆逐艦）の最後の「雷撃」の知らせの秒 */
  private readonly lastLaunchS: Float64Array;
  /** v0.10.1 IP2: 護衛の雷撃の最後の知らせの秒（どの護衛でも 1 つ） */
  private lastEnemyLaunchS = -Infinity;
  private catArrived = false; // v0.13.1 S2: ブラックキャットの知らせは夜に 1 回
  /** v0.13.1 IP4: 基地へ帰る知らせを出した母艦（味方の艦の番号のビット。母艦ごとに 1 回） */
  private catRecalled = 0;
  private tenderAttacked = false; // v0.13.1 IP5: 水上機母艦が砲撃に向かう知らせは夜に 1 回（母艦がいくつでも同じステップに向かう）

  constructor(private readonly events: RaidEventLog, squads: number) {
    this.lastLaunchS = new Float64Array(squads + 1).fill(-Infinity);
  }

  onShellFire(x: number, y: number): void {
    const p = this.aim ? this.aim.muzzleOf(x, y, this.pt) : null;
    this.out?.muzzle(p ? p.x : x, p ? p.y : y);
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
    else pushRaidEvent(this.events, dud ? RAID_EV_ESCORT_DUD : RAID_EV_ESCORT_HIT, shipIndex, s.kit.classCode, w.nowS);
  }

  onShipSinking(shipIndex: number, magazine: boolean): void {
    const w = this.w;
    if (w === null) return;
    const mag = magazine ? 1 : 0;
    // v0.10.4 S0: 護衛は艦種を a に重ねる（駆逐艦は 0＝今までと同じ値）
    pushRaidEvent(this.events, shipIndex === RAID_FLAGSHIP ? RAID_EV_FLAG_SUNK : RAID_EV_ESCORT_SUNK, shipIndex === RAID_FLAGSHIP ? mag : mag + 2 * w.ships[shipIndex]!.kit.classCode, shipIndex, w.nowS);
  }

  onUnitSunk(unit: number): void {
    this.out?.unitSunk(unit);
    const w = this.w;
    if (w === null) return;
    if (unit < w.boats.length) {
      const sq = w.squads[w.boats[unit]!.squad]!;
      pushRaidEvent(this.events, RAID_EV_BOAT_SUNK, sq.index, raidSquadActive(sq), w.nowS);
    } else {
      const al = w.allies[unit - w.boats.length]!;
      pushRaidEvent(this.events, RAID_EV_ALLY_SUNK, al.dock - 1, al.tier, w.nowS); // v0.13.1 S1: a＋1 がドックの番号・S2: b は段
    }
  }

  /** 同じ隊の雷撃の知らせは RAID_LAUNCH_EVENT_GAP_S の内に重ねない（扇の 4 本 × 3 隻） */
  onTorpedoLaunch(unit: number): void {
    const w = this.w;
    if (w === null) return;
    const k = unit < w.boats.length ? w.boats[unit]!.squad : this.lastLaunchS.length - 1;
    if (w.nowS - this.lastLaunchS[k]! < RAID_LAUNCH_EVENT_GAP_S) return;
    this.lastLaunchS[k] = w.nowS;
    // v0.13.1 IP1: 味方の艦の雷撃は b に段（軽巡・重巡も撃つ。駆逐艦は 0＝今までの知らせ）
    pushRaidEvent(this.events, RAID_EV_LAUNCH, unit < w.boats.length ? k : -1, unit < w.boats.length ? 0 : w.allies[unit - w.boats.length]!.tier, w.nowS);
  }

  /** v0.10.1 IP2: 砲の組の発射（主砲は大きい閃光）。砲口は艦の絵の砲座から */
  onGroupFire(ship: number, group: number, x: number, y: number): void {
    const p = this.aim ? this.aim.muzzleOfGroup(ship, group, x, y, this.pt) : null;
    const mx = p ? p.x : x;
    const my = p ? p.y : y;
    if (group === 2) this.out?.bigMuzzle(mx, my);
    else this.out?.muzzle(mx, my);
  }

  onGroupImpact(ship: number, group: number, gunIndex: number, x: number, y: number, hit: boolean): void {
    if (group !== 2) {
      this.out?.splash(x, y, hit);
      return;
    }
    const gun = this.w?.ships[ship]?.main?.params.guns[gunIndex];
    this.out?.bigSplash(x, y, hit, gun ? gun.id : '');
  }

  /** v0.10.1 IP2: 護衛の雷撃（RAID_LAUNCH_EVENT_GAP_S の内に重ねない） */
  onEnemyTorpedoLaunch(ship: number): void {
    const w = this.w;
    if (w === null || w.nowS - this.lastEnemyLaunchS < RAID_LAUNCH_EVENT_GAP_S) return;
    this.lastEnemyLaunchS = w.nowS;
    let mixed = 0; // v0.13.1 S2: 駆逐艦でない味方の艦がいる夜は「味方の艦へ」
    for (let i = 0; i < w.allies.length; i++) if (w.allies[i]!.tier !== 0) mixed = 1;
    pushRaidEvent(this.events, RAID_EV_ENEMY_TORPEDO, ship, mixed, w.nowS);
  }

  /** v0.10.1 IP2: 敵の魚雷が味方の駆逐艦に当たった（不発は小さい版） */
  onAllyTorpedoed(ally: number, x: number, y: number, dud: boolean): void {
    this.out?.torpedoHit(x, y, dud);
    const w = this.w;
    if (w !== null) pushRaidEvent(this.events, RAID_EV_ALLY_TORPEDOED, w.allies[ally]!.dock - 1, (dud ? 1 : 0) + w.allies[ally]!.tier * 2, w.nowS);
  }

  /** v0.13.1 S2（U-A20）: ブラックキャットが母艦から飛び立った（絵だけ） */
  onCatLaunch(cat: number): void {
    this.catOut?.catLaunch(cat);
  }

  /** v0.13.1 S2（U-A20）: 航過で照明弾と爆弾を落とした（落下傘の照明弾の光と落ちていく爆弾＝絵だけ。当たりは onCatBomb） */
  onCatDrop(cat: number, ship: number, x: number, y: number): void {
    this.catOut?.catDrop(cat, ship, x, y);
  }

  /** v0.13.1 IP2: ブラックキャットの爆弾が着いた（当たれば爆発・外れは水柱＝絵だけ） */
  onCatBomb(cat: number, ship: number, bomb: number, hit: boolean): void {
    this.catOut?.catBomb(cat, ship, bomb, hit);
  }

  /** v0.13.1 S2（U-A20）: 最初のブラックキャットが敵艦隊の上空に着いた（夜に 1 回の知らせ。どの機でも最初の 1 機＝1 番目の母艦が発進の前に沈んでも出る） */
  onCatArrive(_cat: number): void {
    const w = this.w;
    if (w === null || this.catArrived) return;
    this.catArrived = true;
    pushRaidEvent(this.events, RAID_EV_CAT_ARRIVE, 0, 0, w.nowS);
  }

  /** v0.13.1 IP4: 母艦が沈んで、飛んでいた機が基地へ帰り始めた（母艦ごとに 1 回の知らせ「ブラックキャットが基地へ帰投」。絵の薄れは systems/raid-cat-view が状態を読む） */
  onCatRecall(cat: number): void {
    const w = this.w;
    const c = w?.cats?.cats[cat];
    if (w === null || c === undefined) return;
    const bit = 1 << c.tender;
    if ((this.catRecalled & bit) !== 0) return;
    this.catRecalled |= bit;
    pushRaidEvent(this.events, RAID_EV_CAT_RECALL, w.allies[c.tender]!.dock - 1, 0, w.nowS);
  }

  /** v0.13.1 IP5: 友軍艦が尽きて水上機母艦が砲撃に向かった（夜に 1 回の知らせ「水上機母艦が砲撃に向かう」） */
  onTenderAttack(ally: number): void {
    const w = this.w;
    if (w === null || this.tenderAttacked) return;
    this.tenderAttacked = true;
    pushRaidEvent(this.events, RAID_EV_TENDER_ATTACK, w.allies[ally]!.dock - 1, 0, w.nowS);
  }

  onTorpedoShotDown(ship: number, _torpedo: number, x: number, y: number): void {
    this.out?.shotDown(x, y);
    const w = this.w;
    if (w !== null) pushRaidEvent(this.events, RAID_EV_SHOT_DOWN, ship, 0, w.nowS);
  }

  // v0.10.4 S2: 夜の水上機（core/raid-air の RaidAirFx。出来事の行へ: 最初の発進・照明弾・爆弾の命中・積む艦が沈んで飛べない機。機・照明弾・爆弾の絵は systems/raid-air-view が状態を読む）
  onAirLaunch(_sortie: number, _ship: number): void {
    const w = this.w;
    if (w?.air && w.air.launched === 1) pushRaidEvent(this.events, RAID_EV_AIR_LAUNCH, 0, 0, w.nowS);
  }

  onAirFound(_sortie: number, _squad: number): void {}

  onAirLost(_sortie: number, _squad: number): void {}

  /** 照明弾: 乗っている隊なら「照明弾！」・ほかの隊は「照明弾！ 第 N 隊が照らされた」（v0.10.4 S2b）。音は絵の口 */
  onFlare(sortie: number, x: number, y: number): void {
    this.airOut?.flare(x, y);
    const w = this.w;
    if (!w?.air) return;
    const q = w.air.sorties[sortie]!.squad;
    pushRaidEvent(this.events, q >= 0 && q === this.boarded ? RAID_EV_AIR_FLARE_ME : RAID_EV_AIR_FLARE, q, 0, w.nowS);
  }

  onBombRelease(_sortie: number, _bomb: number, x: number, y: number): void {
    this.airOut?.bombRelease(x, y);
  }

  /** v0.10.4 S2b: 乗っている隊が爆撃進路に入られた（ほかの隊は知らせない） */
  onAirRun(_sortie: number, squad: number): void {
    const w = this.w;
    if (w && squad >= 0 && squad === this.boarded) pushRaidEvent(this.events, RAID_EV_AIR_RUN_ME, squad, 0, w.nowS);
  }

  /** v0.10.4 S2b: 乗っている隊の機銃が水上機を撃墜した */
  onAirDown(_sortie: number, x: number, y: number): void {
    this.airOut?.planeDown(x, y);
    const w = this.w;
    if (w) pushRaidEvent(this.events, RAID_EV_AIR_DOWN, 0, 0, w.nowS);
  }

  onBombImpact(sortie: number, x: number, y: number, hits: number): void {
    this.airOut?.bombImpact(x, y, hits);
    const w = this.w;
    if (hits > 0 && w?.air) pushRaidEvent(this.events, RAID_EV_AIR_BOMB_HIT, w.air.sorties[sortie]!.squad, hits, w.nowS);
  }

  onAirGrounded(_ship: number, planes: number): void {
    const w = this.w;
    if (w) pushRaidEvent(this.events, RAID_EV_AIR_GROUNDED, planes, 0, w.nowS);
  }
}
