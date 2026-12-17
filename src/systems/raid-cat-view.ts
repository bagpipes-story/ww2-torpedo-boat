// 殴り込みの水上機母艦のブラックキャットの絵（v0.13.1 S2。ユーザーの決め U-A20「照明弾と嫌がらせ（推奨）」。core/raid-blackcat の状態を読むだけ＝世界は 1 ビットも変えない・乱数を引かない）。
// 機（黒い PBY の絵 1 枚＝assets/ally-tier-art。母艦の上で待つ間は隠す）・投下の瞬間（systems/raid-fx-bridge の catOut の口）に落下傘の照明弾の光（敵の水上機の照明弾と同じ星弾の絵を
// 白っぽい色で。芯の小さな光が機の向きへ漂い、flare_s の間に薄れる）と的の艦の脇の水柱 2 つ（爆弾は当てない）と照明弾の音。照明弾の枠は機 1 機に 2 つを作る時だけ確保し、
// 投下では古い枠から使い回す。毎フレームは位置・向き・濃さと、見える・見えないが変わった時だけ setVisible。水上機母艦のいない夜は作らない（raid-scene）。
import type Phaser from 'phaser';
import { ensureBlackCatTexture } from '../assets/ally-tier-art';
import {
  BLACK_CAT_FLARE_CORE_ALPHA, BLACK_CAT_FLARE_CORE_M, BLACK_CAT_FLARE_DRIFT_MPS, BLACK_CAT_FLARE_RADIUS_M, BLACK_CAT_FLARE_TINT, BLACK_CAT_FLARES_PER_CAT, BLACK_CAT_SPLASH_OFFSETS_M, BLACK_CAT_TEX,
  BLACK_CAT_TEX_DENSITY,
} from '../config/ally-tier-art-config';
import { DEPTH, RENDER_SCALE, TEXTURE_KEYS } from '../config/game-config';
import { RAID_FLARE_ALPHA_FACTOR } from '../config/raid-art-config';
import { STARSHELL_ALPHA, STARSHELL_TEX_RADIUS_UNITS } from '../config/ui-config';
import { CAT_PH_WAIT } from '../core/raid-blackcat';
import type { RaidWorld } from '../core/raid-types';
import { degToRad } from '../core/units';
import type { RaidCatOut } from './raid-fx-bridge';

/** 投下の見た目と音の口（systems/raid-art） */
export interface RaidCatArt {
  splash(x: number, y: number, hit: boolean): void;
  flareSound(x: number, y: number): void;
}

export class RaidCatView implements RaidCatOut {
  private readonly planes: Phaser.GameObjects.Image[] = [];
  private readonly planeShown: Uint8Array;
  private readonly glows: Phaser.GameObjects.Image[] = [];
  private readonly cores: Phaser.GameObjects.Image[] = [];
  /** 照明弾の枠: 投下の世界の秒・落とした点・漂う向き（単位ベクトル）・点いているか */
  private readonly flareAt: Float64Array;
  private readonly flareX: Float64Array;
  private readonly flareY: Float64Array;
  private readonly flareUx: Float64Array;
  private readonly flareUy: Float64Array;
  private readonly flareOn: Uint8Array;
  private next = 0;
  private readonly flareS: number;
  private readonly glowAlpha = STARSHELL_ALPHA * RAID_FLARE_ALPHA_FACTOR;

  /** spriteScale は data の hit_rate_model.world.sprite_scale（機の絵の寸法＝翼幅 × 全長 × これ） */
  constructor(scene: Phaser.Scene, private readonly w: RaidWorld, private readonly art: RaidCatArt, spriteScale: number) {
    const cats = w.cats?.cats ?? [];
    const nf = cats.length * BLACK_CAT_FLARES_PER_CAT;
    this.planeShown = new Uint8Array(cats.length);
    this.flareAt = new Float64Array(nf);
    this.flareX = new Float64Array(nf);
    this.flareY = new Float64Array(nf);
    this.flareUx = new Float64Array(nf);
    this.flareUy = new Float64Array(nf);
    this.flareOn = new Uint8Array(nf);
    this.flareS = w.setup.blackCat.flareS;
    if (cats.length === 0) return;
    ensureBlackCatTexture(scene, spriteScale);
    const planeScale = 1 / (RENDER_SCALE * BLACK_CAT_TEX_DENSITY);
    for (let i = 0; i < cats.length; i++) this.planes.push(scene.add.image(0, 0, BLACK_CAT_TEX).setScale(planeScale).setDepth(DEPTH.aircraft).setVisible(false));
    const glowScale = BLACK_CAT_FLARE_RADIUS_M / STARSHELL_TEX_RADIUS_UNITS / RENDER_SCALE;
    const coreScale = BLACK_CAT_FLARE_CORE_M / STARSHELL_TEX_RADIUS_UNITS / RENDER_SCALE;
    for (let k = 0; k < nf; k++) {
      this.glows.push(scene.add.image(0, 0, TEXTURE_KEYS.starshell).setTint(BLACK_CAT_FLARE_TINT).setAlpha(this.glowAlpha).setDepth(DEPTH.light).setScale(glowScale).setVisible(false));
      this.cores.push(scene.add.image(0, 0, TEXTURE_KEYS.starshell).setTint(BLACK_CAT_FLARE_TINT).setAlpha(BLACK_CAT_FLARE_CORE_ALPHA).setDepth(DEPTH.aircraft).setScale(coreScale).setVisible(false));
    }
  }

  /** 発進（systems/raid-fx-bridge から）: 絵は毎フレームの update が段を見て出す */
  catLaunch(_cat: number): void {}

  /** 投下: 落下傘の照明弾（古い枠から）・的の艦の脇の水柱 2 つ・照明弾の音 */
  catDrop(cat: number, ship: number, x: number, y: number): void {
    const n = this.flareOn.length;
    if (n === 0) return;
    const c = this.w.cats?.cats[cat];
    const h = degToRad(c ? c.headingDeg : 0);
    const ux = Math.sin(h);
    const uy = -Math.cos(h);
    const k = this.next;
    this.next = (k + 1) % n;
    this.flareAt[k] = this.w.nowS;
    this.flareX[k] = x;
    this.flareY[k] = y;
    this.flareUx[k] = ux;
    this.flareUy[k] = uy;
    if (this.flareOn[k] === 0) {
      this.flareOn[k] = 1;
      this.glows[k]!.setVisible(true);
      this.cores[k]!.setVisible(true);
    }
    const s = this.w.ships[ship];
    const sx = s ? s.state.x : x;
    const sy = s ? s.state.y : y;
    for (const [fwd, right] of BLACK_CAT_SPLASH_OFFSETS_M) this.art.splash(sx + ux * fwd - uy * right, sy + uy * fwd + ux * right, false);
    this.art.flareSound(x, y);
  }

  /** 毎フレーム（世界の後）: 機の位置と向き（母艦の上で待つ間は隠す）・照明弾の漂いと薄れ */
  update(): void {
    const cs = this.w.cats;
    if (cs === null) return;
    for (let i = 0; i < cs.cats.length; i++) {
      const c = cs.cats[i]!;
      const show = c.phase !== CAT_PH_WAIT;
      const img = this.planes[i]!;
      if ((show ? 1 : 0) !== this.planeShown[i]) {
        this.planeShown[i] = show ? 1 : 0;
        img.setVisible(show);
      }
      if (show) img.setPosition(c.x, c.y).setAngle(c.headingDeg);
    }
    const now = this.w.nowS;
    for (let k = 0; k < this.flareOn.length; k++) {
      if (this.flareOn[k] === 0) continue;
      const age = now - this.flareAt[k]!;
      if (age >= this.flareS) {
        this.flareOn[k] = 0;
        this.glows[k]!.setVisible(false);
        this.cores[k]!.setVisible(false);
        continue;
      }
      const d = BLACK_CAT_FLARE_DRIFT_MPS * Math.max(0, age);
      const px = this.flareX[k]! + this.flareUx[k]! * d;
      const py = this.flareY[k]! + this.flareUy[k]! * d;
      const f = Math.min(1, (this.flareS - age) / this.flareS + 0.3);
      this.glows[k]!.setPosition(px, py).setAlpha(this.glowAlpha * f);
      this.cores[k]!.setPosition(px, py).setAlpha(BLACK_CAT_FLARE_CORE_ALPHA * f);
    }
  }

  destroy(): void {
    for (const x of this.planes) x.destroy();
    for (const x of this.glows) x.destroy();
    for (const x of this.cores) x.destroy();
    this.planes.length = 0;
    this.glows.length = 0;
    this.cores.length = 0;
  }
}
