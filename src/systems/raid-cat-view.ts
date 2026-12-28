// 殴り込みの水上機母艦のブラックキャットの絵（v0.13.1 S2。ユーザーの決め U-A20「照明弾と嫌がらせ（推奨）」。core/raid-blackcat の状態を読むだけ＝世界は 1 ビットも変えない・乱数を引かない）。
// 機（黒い PBY の絵 1 枚＝assets/ally-tier-art。母艦の上で待つ間は隠す）・投下の瞬間（systems/raid-fx-bridge の catOut の口）に落下傘の照明弾の光（敵の水上機の照明弾と同じ星弾の絵を
// 白っぽい色で。芯の小さな光が機の向きへ漂い、flare_s の間に薄れる）と照明弾の音。v0.13.1 IP2（ユーザーの言葉「爆撃するように」）: 投下で爆弾が機の点から的の艦の脇へ落ちていき
// （敵の水上機の爆弾と同じ灰色の輪が大きくなる・落ちる音）、着いた時（core の onCatBomb）に当たれば艦の上で爆発・外れは艦の脇の白い水柱（v0.13.1 IP3。前は水柱のプールの橙の
// 命中の飛沫＝爆発に見えた）。照明弾と爆弾の枠は機 1 機ぶんを作る時だけ確保し、
// 投下では古い枠から使い回す。毎フレームは位置・向き・濃さと、見える・見えないが変わった時だけ setVisible。水上機母艦のいない夜は作らない（raid-scene）。
// v0.13.1 IP4（ユーザーの要望「水上機母艦がいなくなったら画面外にフェードアウト（基地に帰投）」）: 基地へ帰る機（段 RTB）は行き先までの残りが rtb_out_m を切ると薄れ始め、
// 行き先で消える（濃さは 4% 刻みで変わった時だけ setAlpha）。帰った機（段 GONE）は隠す。
// v0.13.9（追加装備）: 1,000 ポンド爆弾は爆弾の絵・外れの水柱・当たりの爆発を大きく（夜の設定の爆弾の被害から＝config/raid-art-config の raidCatBombSize。買っていなければ 1 倍＝今と同じ）。
import type Phaser from 'phaser';
import { dressFlareCore, dressPool } from './sea-light';
import { ensureBlackCatTexture } from '../assets/ally-tier-art';
import {
  BLACK_CAT_BOMB_HIT_SPREAD, BLACK_CAT_FLARE_CORE_ALPHA, BLACK_CAT_FLARE_CORE_M, BLACK_CAT_FLARE_DRIFT_MPS, BLACK_CAT_FLARE_RADIUS_M, BLACK_CAT_FLARE_TINT, BLACK_CAT_FLARES_PER_CAT, BLACK_CAT_SPLASH_OFFSETS_M, BLACK_CAT_TEX,
  BLACK_CAT_TEX_DENSITY, RAID_CAT_FADE_STEPS,
} from '../config/ally-tier-art-config';
import { DEPTH, RENDER_SCALE, TEXTURE_KEYS } from '../config/game-config';
import { RAID_CAT_BOMB_COLUMN, RAID_FLARE_ALPHA_FACTOR, raidCatBombSize } from '../config/raid-art-config';
import { BOMB_SCALE_FROM, BOMB_SCALE_TO, BOMB_TINT, STARSHELL_ALPHA, STARSHELL_TEX_RADIUS_UNITS } from '../config/ui-config';
import { CAT_PH_GONE, CAT_PH_RTB, CAT_PH_WAIT, raidCatFade } from '../core/raid-blackcat';
import type { RaidWorld } from '../core/raid-types';
import { degToRad } from '../core/units';
import type { RaidCatOut } from './raid-fx-ports';

/** 投下の見た目と音の口（systems/raid-art） */
export interface RaidCatArt {
  bombColumn(x: number, y: number, size: number): void;
  bombBurst(x: number, y: number, size: number): void;
  flareSound(x: number, y: number): void;
  bombFallSound(x: number, y: number): void;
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
  /** v0.13.1 IP2: 機ごとの落ちていく爆弾（機 × bombs 枚）・落とした点・機の向き（単位ベクトル）・落とした世界の秒 */
  private readonly bombs: Phaser.GameObjects.Image[] = [];
  private readonly perCat: number;
  private readonly fallS: number;
  private readonly dropX: Float64Array;
  private readonly dropY: Float64Array;
  private readonly dropUx: Float64Array;
  private readonly dropUy: Float64Array;
  private readonly dropAt: Float64Array;
  private readonly bombShip: Int32Array;
  private readonly glowAlpha = STARSHELL_ALPHA * RAID_FLARE_ALPHA_FACTOR;
  private readonly rtbOutM: number;
  /** v0.13.9: 爆弾の大きさの倍（1,000 ポンド爆弾だけ 1 より大きい） */
  private readonly bombSize: number;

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
    this.perCat = Math.min(w.setup.blackCat.bombs, BLACK_CAT_SPLASH_OFFSETS_M.length);
    this.fallS = w.setup.blackCat.bombFallS;
    this.rtbOutM = w.setup.blackCat.rtbOutM;
    this.bombSize = raidCatBombSize(w.setup.blackCat.bombDamage);
    this.dropX = new Float64Array(cats.length);
    this.dropY = new Float64Array(cats.length);
    this.dropUx = new Float64Array(cats.length);
    this.dropUy = new Float64Array(cats.length);
    this.dropAt = new Float64Array(cats.length).fill(NaN);
    this.bombShip = new Int32Array(cats.length).fill(-1);
    if (cats.length === 0) return;
    ensureBlackCatTexture(scene, spriteScale);
    const planeScale = 1 / (RENDER_SCALE * BLACK_CAT_TEX_DENSITY);
    for (let i = 0; i < cats.length; i++) this.planes.push(scene.add.image(0, 0, BLACK_CAT_TEX).setScale(planeScale).setDepth(DEPTH.aircraft).setVisible(false));
    const glowScale = BLACK_CAT_FLARE_RADIUS_M / STARSHELL_TEX_RADIUS_UNITS / RENDER_SCALE;
    const coreScale = BLACK_CAT_FLARE_CORE_M / STARSHELL_TEX_RADIUS_UNITS / RENDER_SCALE;
    for (let k = 0; k < nf; k++) {
      this.glows.push(scene.add.image(0, 0, TEXTURE_KEYS.starshell).setTint(BLACK_CAT_FLARE_TINT).setAlpha(this.glowAlpha).setDepth(DEPTH.light).setScale(glowScale).setVisible(false));
      this.cores.push(scene.add.image(0, 0, TEXTURE_KEYS.starshell).setTint(BLACK_CAT_FLARE_TINT).setAlpha(BLACK_CAT_FLARE_CORE_ALPHA).setDepth(DEPTH.aircraft).setScale(coreScale).setVisible(false));
      dressPool(scene, this.glows[k]!, this.glowAlpha, false); // 照らされた海と光の玉（systems/sea-light）
      dressFlareCore(scene, this.cores[k]!, BLACK_CAT_FLARE_CORE_ALPHA);
    }
    for (let k = 0; k < cats.length * this.perCat; k++) this.bombs.push(scene.add.image(0, 0, TEXTURE_KEYS.explosionRing).setTint(BOMB_TINT).setDepth(DEPTH.shell).setVisible(false));
  }

  /** 爆弾 bomb の落ちる先（的の艦の今の点 ＋ 機の向きで回した脇のずれ × spread） */
  private aim(cat: number, ship: number, bomb: number, spread: number, out: { x: number; y: number }): void {
    const s = this.w.ships[ship];
    const [fwd, right] = BLACK_CAT_SPLASH_OFFSETS_M[bomb] ?? [0, 0];
    const ux = this.dropUx[cat]!;
    const uy = this.dropUy[cat]!;
    const sx = s ? s.state.x : this.dropX[cat]!;
    const sy = s ? s.state.y : this.dropY[cat]!;
    out.x = sx + (ux * fwd - uy * right) * spread;
    out.y = sy + (uy * fwd + ux * right) * spread;
  }

  private readonly pt = { x: 0, y: 0 };

  /** v0.13.1 IP2: 爆弾が着いた（当たれば艦の上で爆発・外れは艦の脇の白い水柱＝v0.13.1 IP3）。落ちていく絵を隠す */
  catBomb(cat: number, ship: number, bomb: number, hit: boolean): void {
    this.aim(cat, ship, bomb, hit ? BLACK_CAT_BOMB_HIT_SPREAD : 1, this.pt);
    if (hit) this.art.bombBurst(this.pt.x, this.pt.y, this.bombSize);
    else this.art.bombColumn(this.pt.x, this.pt.y, RAID_CAT_BOMB_COLUMN * this.bombSize);
    const img = this.bombs[cat * this.perCat + bomb];
    if (img) img.setVisible(false);
    if (bomb === this.perCat - 1) this.dropAt[cat] = NaN;
  }

  /** 発進（systems/raid-fx-bridge から）: 絵は毎フレームの update が段を見て出す */
  catLaunch(_cat: number): void {}

  /** 投下: 落下傘の照明弾（古い枠から）・爆弾が落ち始める（着弾は catBomb）・照明弾と落ちる音 */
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
    // v0.13.1 IP2: 爆弾が機の点から落ち始める（着弾は catBomb）
    this.dropX[cat] = x;
    this.dropY[cat] = y;
    this.dropUx[cat] = ux;
    this.dropUy[cat] = uy;
    this.dropAt[cat] = this.w.nowS;
    this.bombShip[cat] = ship;
    for (let b = 0; b < this.perCat; b++) this.bombs[cat * this.perCat + b]?.setVisible(true);
    this.art.flareSound(x, y);
    if (this.perCat > 0) this.art.bombFallSound(x, y);
  }

  /** 毎フレーム（世界の後）: 機の位置と向き（母艦の上で待つ間は隠す）・照明弾の漂いと薄れ */
  update(): void {
    const cs = this.w.cats;
    if (cs === null) return;
    for (let i = 0; i < cs.cats.length; i++) {
      const c = cs.cats[i]!;
      const show = c.phase !== CAT_PH_WAIT && c.phase !== CAT_PH_GONE;
      const img = this.planes[i]!;
      if ((show ? 1 : 0) !== this.planeShown[i]) {
        this.planeShown[i] = show ? 1 : 0;
        img.setVisible(show);
      }
      if (show) {
        img.setPosition(c.x, c.y).setAngle(c.headingDeg);
        if (c.phase === CAT_PH_RTB) {
          const al = Math.round(RAID_CAT_FADE_STEPS * raidCatFade(c, this.rtbOutM)) / RAID_CAT_FADE_STEPS;
          if (al !== img.alpha) img.setAlpha(al);
        }
      }
      // v0.13.1 IP2: 落ちていく爆弾（落とした点から的の艦の脇へ・輪が大きくなる）
      const at = this.dropAt[i]!;
      if (at === at) {
        const t = Math.min(1, Math.max(0, (this.w.nowS - at) / this.fallS));
        const ship = this.bombShip[i]!;
        for (let b = 0; b < this.perCat; b++) {
          const bimg = this.bombs[i * this.perCat + b];
          if (!bimg || !bimg.visible || ship < 0) continue;
          this.aim(i, ship, b, 1, this.pt);
          const x0 = this.dropX[i]!;
          const y0 = this.dropY[i]!;
          bimg.setPosition(x0 + (this.pt.x - x0) * t, y0 + (this.pt.y - y0) * t).setScale(((BOMB_SCALE_FROM + (BOMB_SCALE_TO - BOMB_SCALE_FROM) * t) * this.bombSize) / RENDER_SCALE);
        }
      }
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
    for (const x of this.bombs) x.destroy();
    this.bombs.length = 0;
    this.planes.length = 0;
    this.glows.length = 0;
    this.cores.length = 0;
  }
}
