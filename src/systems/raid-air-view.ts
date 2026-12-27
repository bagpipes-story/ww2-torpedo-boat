// 殴り込みモードの夜の水上機の絵（v0.10.4 S2。ユーザーの決め U-A12。core/raid-air の状態を読むだけ＝世界は 1 ビットも変えない・乱数を引かない）。
// 任務の水上機（systems/enemy-seaplane）と同じ部品: 機（TEXTURE_KEYS.enemyAircraft を水上機の形で 1 回描き直す＝assets/aircraft-art の paintMissionAircraft）・照明弾の光（星弾の絵を
// 照明弾の色で。濃さは config/raid-art-config の RAID_FLARE_ALPHA_FACTOR 倍）・落ちる爆弾（爆発の輪の絵を灰色で）。発進ごとに 1 組を作る時だけ確保し、毎フレームは位置・向き・濃さと
// 見える・見えないが変わった時だけ setVisible。機は凍結の seaplanePose（狙っている隊長艇からの相対）。着弾は systems/raid-fx-bridge の airOut の口で（当たれば小さめの爆発・外れは大きい水柱）。
// 水上機のいない面は何も作らない。
// v0.13.9（重巡の追加装備 VT 信管）: 射程の内を飛ぶ機の近くに小さな炸裂の煙（systems/raid-vt-puffs。持っている重巡のいる夜だけ作る）。
import type Phaser from 'phaser';
import { paintMissionAircraft } from '../assets/aircraft-art';
import { DEPTH, RENDER_SCALE, TEXTURE_KEYS } from '../config/game-config';
import { RAID_FLARE_ALPHA_FACTOR } from '../config/raid-art-config';
import { BOMB_SCALE_FROM, BOMB_SCALE_TO, BOMB_TINT, SEAPLANE_FLARE_TINT, STARSHELL_ALPHA, STARSHELL_TEX_RADIUS_UNITS } from '../config/ui-config';
import type { AircraftPose } from '../core/friendly';
import type { RaidWorld } from '../core/raid-types';
import { seaplaneActive, seaplanePose } from '../core/seaplane';
import type { RaidAirOut } from './raid-fx-ports';
import { RaidVtPuffs } from './raid-vt-puffs';
import { dressPool } from './sea-light';

/** 着弾の見た目の口（systems/raid-art） */
export interface RaidAirArt {
  bombSplash(x: number, y: number): void;
  bombBurst(x: number, y: number): void;
  planeBurst(x: number, y: number): void;
  /** v0.10.4 S2b: 照明弾と爆弾の落ちる音（音へ届く道は許可表の systems/raid-art だけ＝tests/sfx-rules の R14） */
  flareSound(x: number, y: number): void;
  bombFallSound(x: number, y: number): void;
}

export class RaidAirView implements RaidAirOut {
  private readonly planes: Phaser.GameObjects.Image[] = [];
  private readonly flares: Phaser.GameObjects.Image[] = [];
  /** 発進 × 爆弾の数 */
  private readonly bombs: Phaser.GameObjects.Image[] = [];
  private readonly planeShown: Uint8Array;
  private readonly flareShown: Uint8Array;
  private readonly bombShown: Uint8Array;
  private readonly pose: AircraftPose = { dx: 0, dy: 0, headingDeg: 0, alpha: 0 };
  /** v0.13.9: 重巡の VT 信管の炸裂（持っていない夜は null） */
  private readonly vt: RaidVtPuffs | null;

  constructor(scene: Phaser.Scene, private readonly w: RaidWorld, private readonly art: RaidAirArt) {
    const air = w.air;
    const n = air ? air.sorties.length : 0;
    const per = air ? air.setup.plane.bombCount : 0;
    this.planeShown = new Uint8Array(n);
    this.flareShown = new Uint8Array(n);
    this.bombShown = new Uint8Array(n * per);
    this.vt = RaidVtPuffs.of(scene, w);
    if (air === null) return;
    paintMissionAircraft(scene, w.setup.rules.enemy.air.planeId);
    const p = air.setup.plane;
    const flareScale = Math.sqrt(p.flareRadius2) / STARSHELL_TEX_RADIUS_UNITS / RENDER_SCALE;
    for (let i = 0; i < n; i++) {
      this.planes.push(scene.add.image(0, 0, TEXTURE_KEYS.enemyAircraft).setScale(1 / RENDER_SCALE).setDepth(DEPTH.aircraft).setVisible(false));
      this.flares.push(scene.add.image(0, 0, TEXTURE_KEYS.starshell).setTint(SEAPLANE_FLARE_TINT).setAlpha(STARSHELL_ALPHA * RAID_FLARE_ALPHA_FACTOR).setDepth(DEPTH.light).setScale(flareScale).setVisible(false));
      dressPool(scene, this.flares[i]!, STARSHELL_ALPHA * RAID_FLARE_ALPHA_FACTOR);
      for (let k = 0; k < per; k++) this.bombs.push(scene.add.image(0, 0, TEXTURE_KEYS.explosionRing).setTint(BOMB_TINT).setDepth(DEPTH.shell).setVisible(false));
    }
  }

  /** 着弾（systems/raid-fx-bridge から）: 艇に当たれば小さめの爆発・外れは大きい水柱 */
  bombImpact(x: number, y: number, hits: number): void {
    if (hits > 0) this.art.bombBurst(x, y);
    else this.art.bombSplash(x, y);
  }

  /** v0.10.4 S2b（ユーザーの答え「照明弾と爆弾の音…お願いします」）: 照明弾の音（任務と同じ flare_pop。照明弾が開いた点で） */
  flare(x: number, y: number): void {
    this.art.flareSound(x, y);
  }

  /** v0.10.4 S2b: 爆弾の落ちる音（任務と同じ bomb_fall。落とした点で） */
  bombRelease(x: number, y: number): void {
    this.art.bombFallSound(x, y);
  }

  /** v0.10.4 S2b: 撃墜（空中の小さめの爆発。機の絵は世界の段が終わりになって消える） */
  planeDown(x: number, y: number): void {
    this.art.planeBurst(x, y);
  }

  /** 毎フレーム（世界の後）: 機の位置・向き・濃さ、照明弾の薄れ、落ちる爆弾の位置と大きさ */
  update(): void {
    const air = this.w.air;
    if (air === null) return;
    this.vt?.update();
    const p = air.setup.plane;
    for (let i = 0; i < air.sorties.length; i++) {
      const o = air.sorties[i]!;
      const s = o.state;
      const show = o.launched && seaplaneActive(s);
      const plane = this.planes[i]!;
      if ((show ? 1 : 0) !== this.planeShown[i]) {
        this.planeShown[i] = show ? 1 : 0;
        plane.setVisible(show);
      }
      if (show) {
        const q = seaplanePose(s, p, this.pose);
        plane.setPosition(o.check.boat.x + q.dx, o.check.boat.y + q.dy).setAngle(q.headingDeg).setAlpha(q.alpha);
        if (q.alpha > 0) this.vt?.plane(i, plane.x, plane.y);
      }
      const f = s.ordnance.flare;
      const lit = o.launched && f.leftS > 0;
      const flare = this.flares[i]!;
      if ((lit ? 1 : 0) !== this.flareShown[i]) {
        this.flareShown[i] = lit ? 1 : 0;
        flare.setVisible(lit);
        if (lit) flare.setPosition(f.x, f.y);
      }
      if (lit) {
        const k = Math.min(1, f.leftS / p.flareDurationS + 0.3);
        flare.setAlpha(STARSHELL_ALPHA * RAID_FLARE_ALPHA_FACTOR * k);
      }
      const bombs = s.ordnance.bombs;
      for (let k = 0; k < bombs.length; k++) {
        const b = bombs[k]!;
        const j = i * bombs.length + k;
        const img = this.bombs[j]!;
        if ((b.active ? 1 : 0) !== this.bombShown[j]) {
          this.bombShown[j] = b.active ? 1 : 0;
          img.setVisible(b.active);
        }
        if (!b.active) continue;
        const t = 1 - Math.max(0, b.leftS) / p.bombFallFeelS;
        img.setPosition(b.fromX + (b.aimX - b.fromX) * t, b.fromY + (b.aimY - b.fromY) * t).setScale((BOMB_SCALE_FROM + (BOMB_SCALE_TO - BOMB_SCALE_FROM) * t) / RENDER_SCALE);
      }
    }
  }

  destroy(): void {
    this.vt?.destroy();
    for (const x of this.planes) x.destroy();
    for (const x of this.flares) x.destroy();
    for (const x of this.bombs) x.destroy();
    this.planes.length = 0;
    this.flares.length = 0;
    this.bombs.length = 0;
  }
}
