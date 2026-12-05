// 殴り込みモード（v0.10.1 S1a）の世界の絵の持ち主（systems/world-art の殴り込み版）: 夜の海（systems/sea-fx。data/raid.json の sea.moon）・航跡・火花・爆発・沈没の段・炎と煙・中破の煙・
// 弾薬庫の誘爆・魚雷への射撃の曳光弾と水中爆発を任務と同じ物で作り（読み口は systems/raid-art-views）、世界の見た目と音の口（systems/raid-fx-bridge の RaidFxOut）を受ける:
// 砲口（閃光のプール＋水柱のプールの砲口の火花と大砲の音）・着弾の水柱・魚雷の命中（魚雷の命中の見た目）・艇と味方の駆逐艦の沈み（大きい爆発）・魚雷への射撃で壊れた魚雷（曳光弾の絵が水中爆発）。
// カメラの近くの命中と沈みは揺らす。音の聞き手はカメラが追う点（乗っている隊の隊長艇＝systems/raid-battle の anchor）。乱数を引かない（絵の乱数は各演出の ART_SEED の物）。
// §7: 物は作る時だけ・毎フレームは位置と濃さだけ。世界は読むだけ（RaidFxOut の口は世界の出来事の瞬間に呼ばれる）。
// v0.10.1 IP2: 扶桑型・最上の主砲（味方の駆逐艦がいる夜の main の組）は閃光と水柱を config/raid-art-config の倍で大きく（閃光の大きさは置くたびに書く）。
import type Phaser from 'phaser';
import { DEPTH, RENDER_SCALE, TEXTURE_KEYS } from '../config/game-config';
import { RAID_MAIN_MUZZLE_SCALE, RAID_MAIN_SPLASH_SCALE, RAID_MUZZLE_POOL, RAID_SHAKE_NEAR_M, RAID_SPLASH_POOL } from '../config/raid-art-config';
import { HIT_SHAKE_INTENSITY, HIT_SHAKE_MS, MUZZLE_FLASH_LIFETIME_S, MUZZLE_FLASH_SCALE, MUZZLE_FLASH_TINT, SPLASH_SCALE_HIT, SPLASH_SCALE_MISS } from '../config/ui-config';
import type { RaidWorld } from '../core/raid-types';
import { DamageSmokeFx } from './damage-smoke-fx';
import { ExplosionFx } from './explosion-fx';
import { FireFx } from './fire-fx';
import { registerSparkFx } from './fx-bus';
import { MagazineFx } from './magazine-fx';
import { registerExplosionFx } from './mission-effects';
import type { RaidFxOut } from './raid-fx-bridge';
import { buildRaidArtViews, type RaidArtViews } from './raid-art-views';
import { SeaFx } from './sea-fx';
import { registerSfxListener, type SfxListenerPos } from './sfx-bus';
import { SinkFx } from './sink-fx';
import { SparkFx } from './spark-fx';
import { SplashPool } from './splash-pool';
import { TorpedoDefenseFx } from './torpedo-defense-fx';
import { WakeFx } from './wake-fx';

/** 絵の層が読む Image（systems/raid-ships-view・raid-boats-view が作った物） */
export interface RaidArtImages {
  readonly hulls: readonly Phaser.GameObjects.Image[];
  readonly allyHulls: readonly Phaser.GameObjects.Image[];
  readonly boatImgs: readonly Phaser.GameObjects.Image[];
}

export class RaidArt implements RaidFxOut {
  readonly splashes: SplashPool;
  private readonly sea: SeaFx;
  private readonly wake: WakeFx;
  private readonly sparks: SparkFx;
  private readonly explosions: ExplosionFx;
  private readonly sink: SinkFx;
  private readonly fire: FireFx;
  private readonly damageSmoke: DamageSmokeFx | null;
  private readonly magazine: MagazineFx | null;
  private readonly tdef: TorpedoDefenseFx | null;
  private readonly views: RaidArtViews;
  private readonly flashes: Phaser.GameObjects.Image[] = [];
  private readonly flashAge = new Float32Array(RAID_MUZZLE_POOL).fill(Infinity);
  private nextFlash = 0;
  /** 魚雷への射撃で壊れた魚雷の数（views.killed の次の番号） */
  private kills = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly w: RaidWorld, img: RaidArtImages, private readonly listener: SfxListenerPos) {
    this.splashes = new SplashPool(scene, RAID_SPLASH_POOL, SPLASH_SCALE_MISS, SPLASH_SCALE_HIT);
    this.views = buildRaidArtViews(w, img.hulls, img.allyHulls, img.boatImgs, this.splashes);
    this.sea = new SeaFx(scene, w.setup.rules.sea.moon, false, w.setup.bounds);
    this.wake = new WakeFx(scene, this.views.wake);
    this.sparks = new SparkFx(scene);
    registerSparkFx(this.sparks);
    this.explosions = new ExplosionFx(scene, this.sparks);
    registerExplosionFx(this.explosions);
    this.sink = new SinkFx(scene, this.explosions, this.sparks);
    this.damageSmoke = DamageSmokeFx.of(scene, this.views.damageSmoke);
    this.fire = new FireFx(scene, this.views.fire, this.sink);
    this.magazine = MagazineFx.of(this.explosions, this.views.magazine);
    this.tdef = TorpedoDefenseFx.of(scene, this.explosions, this.views.tdef);
    for (let i = 0; i < RAID_MUZZLE_POOL; i++) this.flashes.push(scene.add.image(0, 0, TEXTURE_KEYS.muzzleFlash).setTint(MUZZLE_FLASH_TINT).setScale(MUZZLE_FLASH_SCALE / RENDER_SCALE).setDepth(DEPTH.effects).setVisible(false));
    registerSfxListener(this.listener); // 音の聞き手はカメラが追う点（乗っている隊の隊長艇。読むだけ）
  }

  muzzle(x: number, y: number): void {
    this.flash(x, y, 1);
  }

  /** v0.10.1 IP2: 扶桑型・最上の主砲（大きい閃光） */
  bigMuzzle(x: number, y: number): void {
    this.flash(x, y, RAID_MAIN_MUZZLE_SCALE);
  }

  private flash(x: number, y: number, scale: number): void {
    const i = this.nextFlash;
    this.nextFlash = (i + 1) % this.flashes.length;
    this.flashAge[i] = 0;
    this.flashes[i]!.setPosition(x, y).setScale((MUZZLE_FLASH_SCALE * scale) / RENDER_SCALE).setAlpha(1).setVisible(true);
    this.splashes.muzzle(x, y, true);
  }

  splash(x: number, y: number, hit: boolean): void {
    this.splashes.splash(x, y, hit);
  }

  /** v0.10.1 IP2: 主砲の着弾（大きい水柱） */
  bigSplash(x: number, y: number, hit: boolean): void {
    this.splashes.splash(x, y, hit, RAID_MAIN_SPLASH_SCALE);
  }

  torpedoHit(x: number, y: number, dud: boolean): void {
    this.explosions.play(x, y, dud, true);
    if (!dud) this.shakeNear(x, y);
  }

  unitSunk(unit: number): void {
    const w = this.w;
    const st = unit < w.boats.length ? w.boats[unit]!.state : w.allies[unit - w.boats.length]!.state;
    this.explosions.play(st.x, st.y, false);
    this.shakeNear(st.x, st.y);
  }

  shotDown(x: number, y: number): void {
    const k = this.kills;
    if (k >= this.views.killed.length) return;
    this.kills = k + 1;
    this.views.killX[k] = x;
    this.views.killY[k] = y;
    this.views.killed[k] = 1;
  }

  /** カメラが追う点から RAID_SHAKE_NEAR_M の内なら揺らす（任務と同じ強さ。ズームの 2 乗で弱まる分を戻す） */
  private shakeNear(x: number, y: number): void {
    const dx = x - this.listener.x;
    const dy = y - this.listener.y;
    if (dx * dx + dy * dy > RAID_SHAKE_NEAR_M * RAID_SHAKE_NEAR_M) return;
    const cam = this.scene.cameras.main;
    const z = cam.zoom;
    cam.shake(HIT_SHAKE_MS, HIT_SHAKE_INTENSITY / (z * z), true);
  }

  /** 毎フレーム（艦・艇・魚雷の絵の同期の後。realDt は見た目の秒） */
  update(realDt: number): void {
    this.splashes.updateVisuals(realDt);
    this.sea.update(realDt, 0);
    this.wake.update(realDt, this.views.wake);
    this.explosions.update(realDt);
    this.magazine?.update(realDt);
    this.tdef?.update(realDt);
    this.damageSmoke?.update(realDt);
    this.fire.update(realDt);
    this.sink.update(realDt);
    this.sparks.update(realDt);
    for (let i = 0; i < this.flashes.length; i++) {
      const a = this.flashAge[i]!;
      if (a === Infinity) continue;
      const next = a + realDt;
      if (next >= MUZZLE_FLASH_LIFETIME_S) {
        this.flashAge[i] = Infinity;
        this.flashes[i]!.setVisible(false);
        continue;
      }
      this.flashAge[i] = next;
      this.flashes[i]!.setAlpha(1 - next / MUZZLE_FLASH_LIFETIME_S);
    }
  }

  destroy(): void {
    registerExplosionFx(null);
    registerSparkFx(null);
    registerSfxListener(null);
    this.splashes.destroy();
    this.sea.destroy();
    this.wake.destroy();
    this.explosions.destroy();
    this.damageSmoke?.destroy();
    this.fire.destroy();
    this.sink.destroy();
    this.sparks.destroy();
    this.tdef?.destroy();
    for (const f of this.flashes) f.destroy();
    this.flashes.length = 0;
  }
}
