// T-14 の 13mm 機銃（v0.6.3 実機 1 回目。docs/02 §6.4、boats.json の jp_t14.gun_battery）の世界側: core/pt-gun（弾倉のある艇の砲）を固定ステップで進め、
// 生きた PT への命中ごとに seed+20 から 1 回引いて core/pt-damage の hitPt（撃退・撃沈）へ渡し、曳光弾・砲口の閃光・標的の輪・命中と外れの水柱を描く（barge-hunt の艇の砲と同じ形）。
// 撃退・撃沈の PT の見た目（色・沈み込み・世界の命中スローと爆発）は PT の絵を持つ呼ぶ側（PtSquadron）へ onFate で知らせる。
// §7: 曳光弾 PT_GUN_SHELL_POOL_SIZE 枚・閃光 1 枚・輪 1 枚を起動時に作り、毎フレームは transform/alpha/visible だけ触る。events は 1 個だけ作る（閉包を毎ステップ作らない）。
// 乱数: seed+20（PT_GUN_SEED_OFFSET）の 1 系列だけ（1 発 2 回・生きた PT への命中 1 回。模擬 core/pt-pass-sim と同じ）。艇に砲のある米PT の任務（jp_05）だけ PtSquadron が作る。押さなければ引かない。
// v0.6.6（隼艇の 25mm。jp_01 のハード）: 任意の見た目 PtGunLook（系列 seed+22・曳光弾と閃光の色・標的の輪なし）と updateVisuals の shown（偽なら曳光弾・閃光・輪を隠す＝隼艇の絵が見えない間）。既定は自艇の砲のまま。
// v0.10.1 IP1（ユーザーの実機の感想「射出元が艦の中心から全部出ているため不自然」）: 閃光と曳光弾は艇の絵の銃座から（setMounts で 1 回。自艇は world-enemies・隼艇は systems/gunboat）。
import Phaser from 'phaser';
import { FX_DEPTH } from '../config/fx-depth-config';
import { DEPTH, RENDER_SCALE, TEXTURE_KEYS } from '../config/game-config';
import { GUN_FLASH_LIFETIME_S, GUN_FLASH_SCALE, GUN_TRACER_TINT, TARGET_RING_ALPHA, TARGET_RING_SCALE, TARGET_RING_TINT } from '../config/hunt-config';
import { PT_GUN_SHELL_POOL_SIZE } from '../config/pt-config';
import type { BoatState, SpeedStep } from '../core/boat-motion';
import { GUN_FIRING, type GunBatteryParams, type GunEvents } from '../core/gun-battery';
import type { GunMounts } from '../core/gun-mounts';
import { PT_GUN_SEED_OFFSET, type PtEvents, type PtParams, type PtSection } from '../core/pt-boats';
import { hitPt } from '../core/pt-damage';
import { createPtGun, stepPtGun, type PtGunState } from '../core/pt-gun';
import { SeededRng } from '../core/rng';
import { ShellMuzzles } from '../core/shell-muzzles';
import { dressTracers, syncShellSprites } from './mount-shells';
import type { SplashPool } from './splash-pool';

/** 砲の見た目と乱数の系列（v0.6.6）: 系列は seed + seedOffset、曳光弾と砲口の閃光の色、撃っている PT に標的の輪を重ねるか */
export interface PtGunLook { seedOffset: number; tint: number; ring: boolean }
const OWN_GUN_LOOK: PtGunLook = { seedOffset: PT_GUN_SEED_OFFSET, tint: GUN_TRACER_TINT, ring: true };

export class PtGun {
  /** 砲の本体と弾倉（HUD・Result が読む） */
  readonly state: PtGunState;
  /** 散布と PT への命中の結末（seed+20） */
  readonly rng: SeededRng;
  private readonly tracers: Phaser.GameObjects.Image[] = [];
  private readonly flash: Phaser.GameObjects.Image;
  private readonly ring: Phaser.GameObjects.Image | null;
  private flashAge = Infinity;
  /** 銃座からの曳光弾（v0.10.1 IP1。setMounts の前は中心から）と砲口の点 */
  private readonly muzzles = new ShellMuzzles(PT_GUN_SHELL_POOL_SIZE);
  private readonly pt = { x: 0, y: 0 };

  private readonly events: GunEvents = {
    onFire: (x, y) => {
      const p = this.muzzles.fire(this.pt, this.state.battery.shells, x, y, 0, this.boat); // 出たばかりの弾に銃座を当てた砲口（v0.10.1 IP1）
      this.flash.setPosition(p.x, p.y).setAlpha(1).setVisible(true);
      this.flashAge = 0;
      this.splashes.muzzle(p.x, p.y, false, this.muzzles.lastDeg, 20); // 砲口の火花（v0.7.0 IP1b。見た目だけ）
    },
    // 生きた PT に当たった（gun-battery は ptLive の PT にだけ当てる）: 1 回引いて撃退・撃沈を決め、結末が変わったら絵を持つ側へ
    onHit: (i, group, x, y) => {
      const before = this.q.boats[i]!.fate;
      const fate = hitPt(this.q, this.p, i, this.g.groups[group]!.damage, this.rng.next(), this.ptEvents);
      this.splashes.impact(x, y, true, 20);
      if (fate !== before) this.onFate(i, fate);
    },
    onMiss: (x, y) => this.splashes.splash(x, y, false),
  };

  constructor(
    scene: Phaser.Scene,
    readonly g: GunBatteryParams,
    seed: number,
    private readonly boat: BoatState,
    private readonly q: PtSection,
    private readonly p: PtParams,
    /** 隊の知らせ（撃退で航過の外の PT がすぐ去る onLeave） */
    private readonly ptEvents: PtEvents,
    private readonly splashes: SplashPool,
    /** PT i の結末が変わった（PT_FATE_*。撃退か撃沈） */
    private readonly onFate: (i: number, fate: number) => void,
    /** 系列・色・輪（v0.6.6。省略は自艇の砲＝seed+20・黄・輪あり） */
    look: PtGunLook = OWN_GUN_LOOK,
  ) {
    this.rng = new SeededRng((seed + look.seedOffset) >>> 0);
    this.state = createPtGun(g, PT_GUN_SHELL_POOL_SIZE);
    for (let i = 0; i < PT_GUN_SHELL_POOL_SIZE; i++) this.tracers.push(scene.add.image(0, 0, TEXTURE_KEYS.gunTracer).setScale(1 / RENDER_SCALE).setTint(look.tint).setDepth(DEPTH.shell).setVisible(false));
    dressTracers(this.tracers);
    this.flash = scene.add.image(0, 0, TEXTURE_KEYS.muzzleFlash).setTint(look.tint).setScale(GUN_FLASH_SCALE / RENDER_SCALE).setDepth(FX_DEPTH.muzzle).setVisible(false);
    this.ring = look.ring ? scene.add.image(0, 0, TEXTURE_KEYS.explosionRing).setTint(TARGET_RING_TINT).setAlpha(TARGET_RING_ALPHA).setScale(TARGET_RING_SCALE / RENDER_SCALE).setDepth(FX_DEPTH.mark).setVisible(false) : null;
  }

  /** 艇の絵の銃座を付ける（v0.10.1 IP1。作った後に 1 回。無ければ今のまま艇の中心から） */
  setMounts(m: GunMounts | null): void {
    this.muzzles.mounts = m;
  }

  /**
   * 固定ステップ（米PT の隊の前。模擬と同じ順）: 弾倉 → 標的 → 発射 → 着弾 → 撃退・撃沈。held は射撃ボタン、canFire は艇が浮いていて帰投の輪の外。
   * 撃ったか（このステップは閃光で PT が見つける）を返す
   */
  step(band: SpeedStep, held: boolean, canFire: boolean, visRange2: number, feelDt: number, dt: number): boolean {
    stepPtGun(this.state, this.g, this.boat, band, held, canFire, this.q, this.p, visRange2, this.rng, feelDt, dt, this.events);
    return this.state.battery.fired;
  }

  /** 毎フレーム: 曳光弾、閃光、標的の輪（撃っている間だけ。変わるものだけ触る）。shown が偽（隼艇の絵が自艇の視程の外。v0.6.6）なら曳光弾・閃光・輪を隠す */
  updateVisuals(realDt: number, shown = true): void {
    const b = this.state.battery;
    if (shown) syncShellSprites(b.shells, this.tracers, this.muzzles, 0, this.boat, this.pt); // 2 つ目の組の弾（知らせ無し）もここで銃座へ
    else for (let i = 0; i < this.tracers.length; i++) if (this.tracers[i]!.visible) this.tracers[i]!.setVisible(false);
    if (this.flashAge !== Infinity) {
      this.flashAge += realDt;
      if (this.flashAge >= GUN_FLASH_LIFETIME_S || !shown) {
        this.flashAge = Infinity;
        this.flash.setVisible(false);
      } else this.flash.setAlpha(1 - this.flashAge / GUN_FLASH_LIFETIME_S);
    }
    if (!this.ring) return;
    const t = shown && b.status === GUN_FIRING ? this.q.boats[b.target] : undefined;
    if (t) this.ring.setPosition(t.x, t.y);
    if (!!t !== this.ring.visible) this.ring.setVisible(!!t);
  }

  destroy(): void {
    for (const s of this.tracers) s.destroy();
    this.flash.destroy();
    this.ring?.destroy();
  }
}
