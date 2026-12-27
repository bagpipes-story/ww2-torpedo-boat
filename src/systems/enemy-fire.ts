// 駆逐艦の反撃の見た目（v0.2.1）: 探照灯の扇・星弾の照明・砲弾/曳光弾・着弾の水柱・砲口の閃光。
// 判断と運動は core/gunnery.ts。§7: すべて起動時にプールし、毎フレームは transform/alpha だけ触る。
// v0.8.0 実機 1 回目: 岸の線のある任務（us_04）だけ、探照灯の絵を岸で切る（setBeamLand。長さが変わった時だけ setCrop。照らす判定は変えない）。
// v0.8.4: 煙幕への乱射（史実モードだけ。systems/smoke-barrage-fire・core/smoke-barrage）。setBarrage で付けた艦だけ、普段の砲の発射の前に乱射の発射・砲の段の後に着弾の数え（無い艦は null＝普段の道そのまま）。
// v0.10.1 IP1（ユーザーの実機の感想「射出元が艦の中心から全部出ているため不自然」）: 砲口の閃光・火花と弾の絵は艦の絵の砲座から（useMounts で隊が 1 回。core/shell-muzzles・systems/mount-shells）。
//   世界の弾（state.shells）は今のまま艦の中心から飛ぶ（着弾の点と秒も同じ）。絵の弾のずれは残りの飛ぶ秒で 0 へ。砲座の無い艦（useMounts の無い道具）は今のまま中心から。
import Phaser from 'phaser';
import { FX_DEPTH } from '../config/fx-depth-config';
import { DEPTH, RENDER_SCALE, TEXTURE_KEYS } from '../config/game-config';
import {
  MUZZLE_FLASH_LIFETIME_S,
  MUZZLE_FLASH_SCALE,
  MUZZLE_FLASH_TINT,
  SEARCHLIGHT_ALPHA,
  SEARCHLIGHT_BLOCKED_ALPHA_FACTOR,
  SEARCHLIGHT_TEX_LENGTH_UNITS,
  SHELL_POOL_SIZE,
  STARSHELL_ALPHA,
  STARSHELL_TEX_RADIUS_UNITS,
} from '../config/ui-config';
import type { BoatState } from '../core/boat-motion';
import { createGunneryState, updateGuns, updateIllumination, type GunneryParams, type GunneryState, type ShellEvents } from '../core/gunnery';
import { pointIlluminated, updateGunsPair, type GunTarget, type PairShellEvents } from '../core/gunnery-pair';
import type { MountPoint } from '../core/gun-mounts';
import type { SeededRng } from '../core/rng';
import { ShellMuzzles } from '../core/shell-muzzles';
import { beamLengthToLand, type LandLine } from '../core/strait-geometry';
import { gunMountsForSprite, syncShellSprites, type HullSprite, type ShellRetexture } from './mount-shells';
import { TRACER_GLOW_KEY, gunCaliberMm, shellScale } from '../config/fire-art-config';
import type { ShipBarrage } from './smoke-barrage-fire';
import { dressBeam, dressPool } from './sea-light';
import type { SplashPool } from './splash-pool';

/** 命中の通知（引数はプリミティブ） */
export type ShellHitHandler = (gunIndex: number, x: number, y: number) => void;

export class EnemyFire {
  readonly state: GunneryState;
  private readonly shellSprites: Phaser.GameObjects.Image[] = [];
  /** 各スプライトが今どの砲のテクスチャか（-1 = 未設定）。同じフレーム内でスロットが別の砲に使い回されても正しく描く */
  private readonly shellTexGun: Int8Array;
  /** 探照灯を止める岸の線（v0.8.0 実機 1 回目。無い任務は null＝絵は今のまま）と、今の切り取りの行数（-1 は切っていない） */
  private beamLand: readonly LandLine[] | null = null;
  private beamRows = -1;
  private readonly light: Phaser.GameObjects.Image;
  private readonly star: Phaser.GameObjects.Image;
  private readonly flash: Phaser.GameObjects.Image;
  private flashAge = Infinity;
  /** 煙幕に遮られている（探照灯を薄く描く）。変わったときだけ alpha を触る */
  private blocked = false;
  private blockedDrawn = false;
  private onHit: ShellHitHandler = () => {};
  /** 僚艇への命中（v0.4.4。僚艇のいる任務だけ） */
  private onHitEscort: ShellHitHandler = () => {};
  /** 2 目標の砲撃の材料（v0.4.4）。起動時に 1 回作り、stepPair で中身だけ書く */
  private readonly targetA: GunTarget = { state: { x: 0, y: 0, headingDeg: 0, speedMps: 0 }, halfLengthM: 0, halfBeamM: 0, afloat: true, lit: false };
  private readonly targetB: GunTarget = { state: { x: 0, y: 0, headingDeg: 0, speedMps: 0 }, halfLengthM: 0, halfBeamM: 0, afloat: true, lit: false };
  private readonly pairEvents: PairShellEvents = {
    onFire: (gunIndex, x, y) => this.events.onFire(gunIndex, x, y),
    onImpact: (gunIndex, x, y, target) => {
      this.splashes.impact(x, y, target >= 0, this.cals[gunIndex]);
      if (target === 0) this.onHit(gunIndex, x, y);
      else if (target === 1) this.onHitEscort(gunIndex, x, y);
    },
  };
  /** 累計の発砲数（Result の KPI。水上機の照明弾の間の砲撃を数える。v0.4.1。v0.8.4 の乱射の弾も数える） */
  shotsFired = 0;
  /** 煙幕への乱射（v0.8.4。史実モードで煙幕のある艇と艦の隊のいる世界だけ world-enemies が付ける）。無ければ null */
  private barrage: ShipBarrage | null = null;
  /** 砲座からの弾の絵（v0.10.1 IP1。useMounts の前は砲座なし＝中心から）・今のステップの艦（発射の知らせの中で砲座の向きを読む）・砲口の点 */
  private readonly muzzles = new ShellMuzzles(SHELL_POOL_SIZE);
  /** 砲ごとの口径 mm（砲口の火・弾・命中の大きさ。v0.13.16） */
  private readonly cals: readonly number[];
  private pose: BoatState = { x: 0, y: 0, headingDeg: 0, speedMps: 0 };
  private readonly pt: MountPoint = { x: 0, y: 0 };
  /** 主砲（index 0）は点、ほかは曳光弾（枠の砲が変わった時だけ） */
  private readonly retex: ShellRetexture = (img, gun) => {
    const main = gun === 0;
    img.setTexture(main ? TEXTURE_KEYS.shell : TRACER_GLOW_KEY).setScale((main ? shellScale(this.cals[gun]!) : 1) / RENDER_SCALE);
  };

  private readonly events: ShellEvents = {
    onFire: (_gunIndex, x, y) => {
      this.shotsFired++;
      const p = this.muzzles.fire(this.pt, this.state.shells, x, y, 0, this.pose); // 出たばかりの弾に砲座を当てた砲口（v0.10.1 IP1。砲座が無ければ (x, y)）
      this.flash.setPosition(p.x, p.y).setAlpha(1).setVisible(true);
      this.flashAge = 0;
      this.splashes.muzzle(p.x, p.y, true, this.muzzles.lastDeg, this.cals[Math.max(0, this.muzzles.lastGun)]); // 砲口の火と煙（v0.13.16 から撃つ向きと口径で。見た目だけ）
    },
    onImpact: (gunIndex, x, y, hit) => {
      this.splashes.impact(x, y, hit, this.cals[gunIndex]);
      if (hit) this.onHit(gunIndex, x, y);
    },
  };

  constructor(
    scene: Phaser.Scene,
    private readonly params: GunneryParams,
    private readonly rng: SeededRng,
    shipHeadingDeg: number,
    /** 水柱（世界の SplashPool を借りる。v0.4.2 で EnemyFire から出した） */
    private readonly splashes: SplashPool,
  ) {
    this.cals = params.guns.map((g) => gunCaliberMm(g.id));
    this.state = createGunneryState(params, SHELL_POOL_SIZE, shipHeadingDeg);
    this.shellTexGun = new Int8Array(SHELL_POOL_SIZE).fill(-1);
    for (let i = 0; i < SHELL_POOL_SIZE; i++) {
      this.shellSprites.push(scene.add.image(0, 0, TRACER_GLOW_KEY).setScale(1 / RENDER_SCALE).setDepth(DEPTH.shell).setVisible(false));
    }
    this.light = scene.add
      .image(0, 0, TEXTURE_KEYS.searchlight)
      .setOrigin(0.5, 1) // 光源（テクスチャ下端）を艦の位置に。角度 0 で北へ伸びる
      .setAlpha(SEARCHLIGHT_ALPHA)
      .setDepth(DEPTH.light)
      .setScale(params.searchlight.rangeM / SEARCHLIGHT_TEX_LENGTH_UNITS / RENDER_SCALE)
      .setVisible(false);
    dressBeam(scene, this.light); // 光の筋と照らされた海（systems/sea-light。位置・向き・射程・濃さは今のまま）
    this.star = scene.add
      .image(0, 0, TEXTURE_KEYS.starshell)
      .setAlpha(STARSHELL_ALPHA)
      .setDepth(DEPTH.light)
      .setScale(params.starshell.illumRadiusM / STARSHELL_TEX_RADIUS_UNITS / RENDER_SCALE)
      .setVisible(false);
    dressPool(scene, this.star);
    this.flash = scene.add
      .image(0, 0, TEXTURE_KEYS.muzzleFlash)
      .setTint(MUZZLE_FLASH_TINT)
      .setScale(MUZZLE_FLASH_SCALE / RENDER_SCALE)
      .setDepth(FX_DEPTH.muzzle)
      .setVisible(false);
  }

  /** 岸の線を渡す（v0.8.0 実機 1 回目。起動時に 1 回。us_04 の両岸＝core/strait-geometry の landLinesFromShores） */
  setBeamLand(lines: readonly LandLine[]): void {
    this.beamLand = lines.length > 0 ? lines : null;
  }

  /** 砲座の表を付ける（v0.10.1 IP1。隊が艦の絵を作った後に 1 回。絵の鍵の形と大きさ・この艦の砲の id から） */
  useMounts(hull: HullSprite): void {
    this.muzzles.mounts = gunMountsForSprite(hull, this.params.guns);
  }

  /** 煙幕への乱射を付ける（v0.8.4。world-enemies が 1 回） */
  setBarrage(b: ShipBarrage): void {
    this.barrage = b;
  }

  /** 乱射の持ち物（v0.8.4。無ければ null。隊の HUD の数・ヘッドレスの道具が読む） */
  get barrageOf(): ShipBarrage | null {
    return this.barrage;
  }

  setHitHandler(h: ShellHitHandler): void {
    this.onHit = h;
  }

  setEscortHitHandler(h: ShellHitHandler): void {
    this.onHitEscort = h;
  }

  get illuminated(): boolean {
    return this.state.illuminated;
  }

  /**
   * 固定ステップ。dt は time_scale 込み、realDt は実時間。
   * canFire=false（艦か艇が沈没中）でも飛んでいる弾は着弾まで進める。detected=false なら探照灯は消え、星弾は撃たない。
   * losBlocked=true（煙幕が艦と艇の間にある）なら探照灯は向くが照らせず、星弾も照らせない → 砲撃が止まる（v0.2.2）。
   * externalLit=true（水上機の照明弾の光の中。v0.4.1）なら探照灯が無くても照らされた扱い（煙幕に遮られていれば撃てない）。
   */
  step(
    dt: number,
    realDt: number,
    ship: BoatState,
    player: BoatState,
    detected: boolean,
    canFire: boolean,
    playerHalfLengthM: number,
    playerHalfBeamM: number,
    losBlocked: boolean,
    externalLit: boolean = false,
  ): void {
    this.blocked = losBlocked;
    this.pose = ship;
    updateIllumination(this.state, ship, player, detected, this.params, realDt, losBlocked, externalLit);
    const br = this.barrage;
    if (br) br.fire(this.state, this.params, ship, player, detected, losBlocked, canFire, false, realDt, this.events);
    updateGuns(this.state, ship, player, canFire, playerHalfLengthM, playerHalfBeamM, this.params, this.rng, realDt, dt, this.events, detected && !losBlocked); // 見つけていて煙幕に遮られていない＝近くの機銃（v0.9.1 IP2。輸送船だけ）が撃てる
    if (br) br.settle(this.state.shells, this.params, player, playerHalfLengthM, playerHalfBeamM);
  }

  /**
   * 僚艇のいる任務（v0.4.4）の固定ステップ。探照灯・星弾は自艇で更新し（step と同じ）、砲は自艇と僚艇のうち「照らされていて・射程内で・近い方」を撃つ（core/gunnery-pair）。
   * 僚艇は探照灯の扇か星弾の中にいるか、自艇が照らされていて自艇から litNearM 以内なら照らされた扱い（escortBlocked=true＝艦と僚艇の線が煙幕に遮られていれば照らされない）
   */
  stepPair(dt: number, realDt: number, ship: BoatState, player: BoatState, escort: BoatState, escortAfloat: boolean, detected: boolean, canFire: boolean, playerHalfLengthM: number, playerHalfBeamM: number, escortHalfLengthM: number, escortHalfBeamM: number, litNearM: number, losBlocked: boolean, escortBlocked: boolean, externalLit: boolean = false): void {
    this.blocked = losBlocked;
    this.pose = ship;
    updateIllumination(this.state, ship, player, detected, this.params, realDt, losBlocked, externalLit);
    const a = this.targetA;
    a.state = player;
    a.halfLengthM = playerHalfLengthM;
    a.halfBeamM = playerHalfBeamM;
    a.lit = this.state.illuminated;
    const b = this.targetB;
    b.state = escort;
    b.halfLengthM = escortHalfLengthM;
    b.halfBeamM = escortHalfBeamM;
    b.afloat = escortAfloat;
    const ex = escort.x - player.x;
    const ey = escort.y - player.y;
    b.lit = escortAfloat && !escortBlocked && ((a.lit && ex * ex + ey * ey <= litNearM * litNearM) || pointIlluminated(this.state, ship, escort.x, escort.y, this.params));
    const br = this.barrage; // 乱射（v0.8.4）は自艇だけを狙う。照らされた僚艇がいれば普段の砲がそちらを撃つので乱射しない
    if (br) br.fire(this.state, this.params, ship, player, detected, losBlocked, canFire, b.lit, realDt, this.pairEvents);
    updateGunsPair(this.state, ship, a, b, canFire, this.params, this.rng, realDt, dt, this.pairEvents);
    if (br) br.settle(this.state.shells, this.params, player, playerHalfLengthM, playerHalfBeamM);
  }

  /** 毎フレーム: 探照灯の位置と向き、星弾の減衰、砲弾の位置、閃光のフェード（変わるものだけ触る。水柱は世界の SplashPool） */
  updateVisuals(realDt: number, ship: BoatState): void {
    const light = this.state.light;
    if (light.on) {
      this.light.setPosition(ship.x, ship.y).setAngle(light.bearingDeg);
      if (this.beamLand) this.clipBeam(ship, light.bearingDeg);
      if (!this.light.visible) this.light.setVisible(true);
      if (this.blocked !== this.blockedDrawn) {
        this.blockedDrawn = this.blocked;
        this.light.setAlpha(this.blocked ? SEARCHLIGHT_ALPHA * SEARCHLIGHT_BLOCKED_ALPHA_FACTOR : SEARCHLIGHT_ALPHA);
      }
    } else if (this.light.visible) {
      this.light.setVisible(false);
    }
    const star = this.state.star;
    if (star.leftS > 0) {
      this.star.setPosition(star.x, star.y).setAlpha(STARSHELL_ALPHA * Math.min(1, star.leftS / this.params.starshell.durationS + 0.3));
      if (!this.star.visible) this.star.setVisible(true);
    } else if (this.star.visible) {
      this.star.setVisible(false);
    }
    syncShellSprites(this.state.shells, this.shellSprites, this.muzzles, 0, ship, this.pt, this.shellTexGun, this.retex); // 砲座からのずれは着弾までに 0 へ（v0.10.1 IP1）
    if (this.flashAge !== Infinity) {
      this.flashAge += realDt;
      if (this.flashAge >= MUZZLE_FLASH_LIFETIME_S) {
        this.flashAge = Infinity;
        this.flash.setVisible(false);
      } else {
        this.flash.setAlpha(1 - this.flashAge / MUZZLE_FLASH_LIFETIME_S);
      }
    }
  }

  /** 探照灯の絵を岸の線で切る（光源＝絵の下端から長さの分の行だけ残す。行数が変わった時だけ setCrop） */
  private clipBeam(ship: BoatState, bearingDeg: number): void {
    const range = this.params.searchlight.rangeM;
    const len = beamLengthToLand(this.beamLand!, ship.x, ship.y, bearingDeg, range);
    const h = this.light.frame.height;
    const rows = len >= range ? h : Math.round((h * len) / range);
    if (rows === this.beamRows) return;
    this.beamRows = rows;
    if (rows >= h) this.light.setCrop();
    else this.light.setCrop(0, h - rows, this.light.frame.width, rows);
  }

  destroy(): void {
    for (const s of this.shellSprites) s.destroy();
    this.light.destroy();
    this.star.destroy();
    this.flash.destroy();
  }
}
