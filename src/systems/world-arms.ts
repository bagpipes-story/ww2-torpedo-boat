// 世界の兵装（v0.6.8。spec-v068 §3.2）: systems/arms-step の ArmsStep（Phaser 非依存の段）を継ぎ、絵を足す: 艦への機銃の曳光弾（弾の状態に合わせる。barge-hunt の syncShells）・
// 砲口の閃光・対空の曳光弾（AA_TRACER_POOL 本を使い回し、行き先のずれは決まった表＝乱数なし）・撃墜した機の落ちる絵（ARMS_WRECK_POOL 枚。火の尾と一緒に回りながら小さく落ち、着いた所に水柱）。
// 艦への弾の水柱と撃墜の水柱は世界の SplashPool、撃墜の爆発と命中スローは世界の onSunk（大発の撃破と同じ。固定ステップの中で呼ぶ）。
// MissionWorld が敵の側・危険の後に 1 回だけ作る（+24・+25 の系列は ArmsStep が使う任務だけで作る）。§7: 絵は constructor で作り、毎フレームは transform/alpha/visible だけ。
// ?debug&aa=<p>（config/game-config の DEBUG_AA_CHANCE）は 1 発の撃墜の確率を上書きする（実機で撃墜を見るため）。
// v0.10.1 IP1（ユーザーの実機の感想「射出元が艦の中心から全部出ているため不自然」）: 艦への機銃の閃光と弾・対空の閃光と曳光弾は艇の絵の銃座から（機・艦の側を向く銃座を順に。
//   jp_03 は撃つ隊の艇ごと。systems/mount-shells・core/shell-muzzles）。世界の弾と対空の判定は今のまま。
import type Phaser from 'phaser';
import { AA_TRACER_OFFSETS_M, AA_TRACER_POOL, AA_TRACER_S, ARMS_SHELL_POOL_SIZE, ARMS_WRECK_POOL, ARMS_WRECK_S, ARMS_WRECK_SCALE_TO, ARMS_WRECK_SPIN_DEG } from '../config/arms-config';
import { FX_DEPTH } from '../config/fx-depth-config';
import { DEBUG_AA_CHANCE, DEPTH, RENDER_SCALE, TEXTURE_KEYS } from '../config/game-config';
import type { GameData } from '../config/game-data';
import { GUN_FLASH_LIFETIME_S, GUN_FLASH_SCALE, GUN_TRACER_TINT } from '../config/hunt-config';
import { getBoatShipEffective, getLoadout } from '../config/loadout-data';
import type { BlindKind } from '../core/arms-cue';
import type { BoatState } from '../core/boat-motion';
import { evacGunVariants } from '../core/evac-sim-aa';
import type { GunMounts, MountPoint } from '../core/gun-mounts';
import { ShellMuzzles } from '../core/shell-muzzles';
import { transportGunfireParamsFromData } from '../core/transport-gunfire';
import { radToDeg } from '../core/units';
import { ArmsStep, type ArmsKit } from './arms-step';
import type { MissionWorld } from './mission-world';
import { dressTracers, gunMountsForSprite, syncShellSprites } from './mount-shells';
import { PLANE_FALL_S, planeFallInto } from './plane-fall';
import type { SplashPool } from './splash-pool';
import type { ExplosionLook } from './world-events';

export class WorldArms extends ArmsStep {
  private readonly shellImgs: Phaser.GameObjects.Image[] = [];
  private readonly flashImg: Phaser.GameObjects.Image | null;
  private flashAge = Infinity;
  private readonly aaImgs: Phaser.GameObjects.Image[] = [];
  /** 対空の曳光弾ごとの始点・終点（世界の座標）と経過の実秒（Infinity は使っていない） */
  private readonly aaFrom: Float32Array;
  private readonly aaTo: Float32Array;
  private readonly aaAge: Float32Array;
  private aaNext = 0;
  private aaOffset = 0;
  private readonly wrecks: Phaser.GameObjects.Image[] = [];
  private readonly wreckAge: Float32Array;
  private readonly wreckAngle: Float32Array;
  /** 撃たれた点（枠 × x, y） */
  private readonly wreckAt: Float64Array;
  private wreckNext = 0;
  /** 銃座（v0.10.1 IP1。無ければ艇の中心から）: 艦への機銃の弾の口・対空に使う組（速い組＝最後の組）・自艇の姿勢・砲口の点 */
  private readonly shipMuzzles: ShellMuzzles;
  private readonly aaGun: number;
  private readonly boatPose: BoatState;
  private readonly pt: MountPoint = { x: 0, y: 0 };

  constructor(
    scene: Phaser.Scene,
    kind: BlindKind,
    kit: ArmsKit,
    private readonly splashes: SplashPool,
    /** 撃墜（世界の命中スローと Scene の爆発・揺れ。大発の撃破と同じ） */
    private readonly onSunk: (x: number, y: number, look?: ExplosionLook) => void,
    /** 艇の絵の銃座（v0.10.1 IP1。buildArms が自艇の絵から。無ければ今のまま中心から） */
    private readonly mounts: GunMounts | null = null,
  ) {
    super(kind, kit);
    this.shipMuzzles = new ShellMuzzles(ARMS_SHELL_POOL_SIZE, mounts);
    this.aaGun = kit.gun ? kit.gun.groups.length - 1 : 0;
    this.boatPose = kit.world.boat.state;
    if (this.shipGun) for (let i = 0; i < ARMS_SHELL_POOL_SIZE; i++) this.shellImgs.push(scene.add.image(0, 0, TEXTURE_KEYS.gunTracer).setScale(1 / RENDER_SCALE).setTint(GUN_TRACER_TINT).setDepth(DEPTH.shell).setVisible(false));
    dressTracers(this.shellImgs);
    const aa = this.aa !== null;
    this.aaFrom = new Float32Array(aa ? AA_TRACER_POOL * 2 : 0);
    this.aaTo = new Float32Array(aa ? AA_TRACER_POOL * 2 : 0);
    this.aaAge = new Float32Array(aa ? AA_TRACER_POOL : 0).fill(Infinity);
    this.wreckAge = new Float32Array(aa ? ARMS_WRECK_POOL : 0).fill(Infinity);
    this.wreckAngle = new Float32Array(aa ? ARMS_WRECK_POOL : 0);
    this.wreckAt = new Float64Array(aa ? ARMS_WRECK_POOL * 2 : 0);
    if (aa) {
      for (let i = 0; i < AA_TRACER_POOL; i++) this.aaImgs.push(scene.add.image(0, 0, TEXTURE_KEYS.gunTracer).setScale(1 / RENDER_SCALE).setTint(GUN_TRACER_TINT).setDepth(DEPTH.aircraft).setVisible(false));
      for (let i = 0; i < ARMS_WRECK_POOL; i++) this.wrecks.push(scene.add.image(0, 0, TEXTURE_KEYS.enemyAircraft).setScale(1 / RENDER_SCALE).setDepth(DEPTH.aircraft).setVisible(false));
    }
    this.flashImg = this.shipGun || aa ? scene.add.image(0, 0, TEXTURE_KEYS.muzzleFlash).setTint(GUN_TRACER_TINT).setScale(GUN_FLASH_SCALE / RENDER_SCALE).setDepth(FX_DEPTH.muzzle).setVisible(false) : null;
  }

  /** 艦への機銃の閃光（x, y は艇の中心）: 出たばかりの弾に銃座を当てた砲口（v0.10.1 IP1） */
  protected override fxMuzzle(x: number, y: number): void {
    const p = this.shipGun ? this.shipMuzzles.fire(this.pt, this.shipGun.battery.shells, x, y, 0, this.boatPose) : this.at(x, y);
    this.flashAt(p.x, p.y, this.shipGun ? this.shipMuzzles.lastDeg : NaN);
  }

  /** 対空の閃光（v0.10.1 IP1。機の側を向く銃座から） */
  protected override fxAaMuzzle(from: BoatState, toX: number, toY: number): void {
    const p = this.mounts ? this.mounts.muzzle(this.pt, 0, this.aaGun, from, toX, toY) : this.at(from.x, from.y);
    this.flashAt(p.x, p.y, radToDeg(Math.atan2(toX - p.x, -(toY - p.y))));
  }

  private at(x: number, y: number): MountPoint {
    this.pt.x = x;
    this.pt.y = y;
    return this.pt;
  }

  private flashAt(x: number, y: number, deg: number): void {
    if (!this.flashImg) return;
    this.flashImg.setPosition(x, y).setAlpha(1).setVisible(true);
    this.flashAge = 0;
    this.splashes.muzzle(x, y, false, deg, 20); // 砲口の火花（v0.7.0 IP1b。見た目だけ）
  }

  protected override fxSplash(x: number, y: number, hit: boolean): void {
    this.splashes.impact(x, y, hit, 30);
  }

  /** 対空の 1 発（撃つ艇 from の機の側を向く銃座から。jp_03 は隊の艇ごと） */
  protected override fxAaRound(from: BoatState, toX: number, toY: number): void {
    const p = this.mounts ? this.mounts.muzzle(this.pt, 0, this.aaGun, from, toX, toY) : this.at(from.x, from.y);
    const fromX = p.x;
    const fromY = p.y;
    const i = this.aaNext;
    this.aaNext = (i + 1) % AA_TRACER_POOL;
    const o = this.aaOffset;
    this.aaOffset = (o + 2) % AA_TRACER_OFFSETS_M.length;
    const tx = toX + AA_TRACER_OFFSETS_M[o]!;
    const ty = toY + AA_TRACER_OFFSETS_M[o + 1]!;
    this.aaFrom[i * 2] = fromX;
    this.aaFrom[i * 2 + 1] = fromY;
    this.aaTo[i * 2] = tx;
    this.aaTo[i * 2 + 1] = ty;
    this.aaAge[i] = 0;
    this.aaImgs[i]!.setPosition(fromX, fromY).setAngle(radToDeg(Math.atan2(tx - fromX, -(ty - fromY)))).setVisible(true);
  }

  protected override fxDown(_src: number, x: number, y: number, headingDeg: number): void {
    const i = this.wreckNext;
    this.wreckNext = (i + 1) % ARMS_WRECK_POOL;
    this.wreckAge[i] = 0;
    this.wreckAngle[i] = headingDeg;
    this.wreckAt[i * 2] = x;
    this.wreckAt[i * 2 + 1] = y;
    this.wrecks[i]!.setPosition(x, y).setAngle(headingDeg).setScale(1 / RENDER_SCALE).setAlpha(1).setVisible(true);
    this.onSunk(x, y, 'plane'); // 火を引いて落ちる（v0.13.16）
  }

  /** 毎フレーム（mission-world の updateFrame の最後）: 艦への弾・閃光・対空の曳光弾・落ちる機（変わるものだけ触る） */
  updateVisuals(realDt: number, _w: MissionWorld): void {
    if (this.shipGun) syncShellSprites(this.shipGun.battery.shells, this.shellImgs, this.shipMuzzles, 0, this.boatPose, this.pt); // 銃座からのずれは着弾までに 0 へ
    if (this.flashImg && this.flashAge !== Infinity) {
      this.flashAge += realDt;
      if (this.flashAge >= GUN_FLASH_LIFETIME_S) {
        this.flashAge = Infinity;
        this.flashImg.setVisible(false);
      } else this.flashImg.setAlpha(1 - this.flashAge / GUN_FLASH_LIFETIME_S);
    }
    for (let i = 0; i < this.aaImgs.length; i++) {
      const age = this.aaAge[i]!;
      if (age === Infinity) continue;
      const a = age + realDt;
      const img = this.aaImgs[i]!;
      if (a >= AA_TRACER_S) {
        this.aaAge[i] = Infinity;
        img.setVisible(false);
        continue;
      }
      this.aaAge[i] = a;
      const u = a / AA_TRACER_S;
      img.setPosition(this.aaFrom[i * 2]! + (this.aaTo[i * 2]! - this.aaFrom[i * 2]!) * u, this.aaFrom[i * 2 + 1]! + (this.aaTo[i * 2 + 1]! - this.aaFrom[i * 2 + 1]!) * u);
    }
    for (let i = 0; i < this.wrecks.length; i++) {
      const age = this.wreckAge[i]!;
      if (age === Infinity) continue;
      const a = age + realDt;
      const img = this.wrecks[i]!;
      const p = this.pt;
      planeFallInto(p, this.wreckAt[i * 2]!, this.wreckAt[i * 2 + 1]!, a); // 火の尾と同じ道（systems/plane-fall）
      if (a >= ARMS_WRECK_S) {
        this.wreckAge[i] = Infinity;
        this.splashes.bomb(p.x, p.y, 0.55); // 落ちた所に水柱
        continue;
      }
      this.wreckAge[i] = a;
      const u = Math.min(1, a / PLANE_FALL_S);
      if (u >= 1) {
        if (img.visible) img.setVisible(false); // 海に着いた
        continue;
      }
      img.setPosition(p.x, p.y).setAngle(this.wreckAngle[i]! + ARMS_WRECK_SPIN_DEG * u).setScale((1 - (1 - ARMS_WRECK_SCALE_TO) * u) / RENDER_SCALE);
    }
  }

  destroy(): void {
    for (const s of this.shellImgs) s.destroy();
    for (const s of this.aaImgs) s.destroy();
    for (const s of this.wrecks) s.destroy();
    this.flashImg?.destroy();
  }
}

/**
 * 任務の兵装を作る（艇が魚雷も砲も積まなければ null。遊べる任務ではいつも作る）。狙う艦の無い魚雷の文は任務の敵から: 大発の隊（us_03）・米PT の隊（jp_01・jp_05）・それ以外（艦なし）。
 * 砲は艇の gun_battery（主兵装に関わらず）、対空と閃光は hit_rate_model.json（?debug&aa で 1 発の確率だけ上書き）。空襲下の退避（v0.6.11 S4。jp_03）は隊の砲（n = 1〜group_size 隻。模擬と同じ）
 */
export function buildArms(scene: Phaser.Scene, w: MissionWorld, data: GameData, seed: number, onSunk: (x: number, y: number, look?: ExplosionLook) => void): WorldArms | null {
  const lo = getLoadout(data, w.setup.mission);
  if (lo.torpedoes <= 0 && lo.gun === null) return null;
  const kind: BlindKind = w.hunt ? 'barge' : w.pts ? 'pt' : 'noship';
  const aa = Number.isFinite(DEBUG_AA_CHANCE) ? { ...lo.aa, hitChancePerRound: Math.min(1, DEBUG_AA_CHANCE) } : lo.aa;
  const ev = w.setup.evac;
  const tr = w.setup.transport;
  const transportGun = tr && w.destroyers ? { p: transportGunfireParamsFromData((data.enemies.enemies.find((e) => e.id === tr.enemyId) as Record<string, unknown> | undefined)?.['gun_sinking'], tr.enemyId), effective: getBoatShipEffective(data, w.setup.mission.playerBoatId), sink: (i: number, x: number, y: number) => sinkTransportByGun(w, i, x, y, onSunk) } : null;
  const mounts = lo.gun ? gunMountsForSprite(w.boat.sprite, lo.gun.groups) : null; // 艇の絵の銃座（v0.10.1 IP1。jp_03 の隊の艇も同じ絵）
  return new WorldArms(scene, kind, { gun: lo.gun, aa, seed, world: w, evacGuns: ev && lo.gun ? evacGunVariants(lo.gun, ev.params.groupSize) : null, transportGun }, w.splashes, onSunk, mounts);
}

/**
 * 重い組で輸送船が沈む（v0.9.1 IP1。systems/transport-gunfire の sink）: 魚雷で沈む時と同じ道（systems/torpedo-hits）＝playSinking（隊の最後の演出が終われば onDestroyerSunk）・
 * 隊がすべて出たら残りの一斉発射を捨てる。爆発と命中スローは撃破（大発と同じ onSunk）。魚雷の記録（命中・KPI）には入れない
 */
function sinkTransportByGun(w: MissionWorld, i: number, x: number, y: number, onSunk: (x: number, y: number, look?: ExplosionLook) => void): void {
  const g = w.destroyers!;
  g.ships[i]!.playSinking(w.stepTimeS, () => {
    if (g.allSettled) w.events.onDestroyerSunk();
  });
  if (g.allOut) w.launcher.clearQueue();
  onSunk(x, y, 'ship');
}
