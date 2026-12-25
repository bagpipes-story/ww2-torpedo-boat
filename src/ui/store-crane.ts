// ストアの「艇の装備」の吊り（v0.13.7）: 天井の軌道を走る台車から木の台を吊り、選んだ品の大きい絵を載せる。後ろの暗がり・上からの灯りの筋・索・台・品は 1 つの Container（原点は台車の軌道の下の縁）で、
// 品を替えると台車が次の所へ滑り、品の絵は前と今の 2 枚が重なって替わる。台の高さは艇の上の輪の少し上まで（ui/store-gear-layout の hangSpot）。揺れは角だけを書く。
// 台の上は 3 通り: goods（まだ艇に付いていない品）・fitted（装着中の品＝艇の上に実物があるので、薄い見本だけ）・empty（いま艇へ降ろした＝空の台）。
import Phaser from 'phaser';
import { storeKey } from '../assets/store-art-queue';
import { TROLLEY_HOOK, TROLLEY_UP } from '../assets/store-pier-paint';
import { STAGE_MS, STORE_ART_NAME, type GearGeo } from '../config/store-stage-config';
import { HANG_HALF, type HangSpot } from './store-gear-layout';

/** 台の上: 付いていない品・装着中の品の見本・いま降ろした後の空の台 */
export type CraneLoad = 'goods' | 'fitted' | 'empty';
/** 見本の濃さと色（青 = 自分の物）・灯りの筋の濃さ */
const FITTED = { alpha: 0.5, tint: 0xa9d6ff, cone: 0.4 } as const;

/** 揺れの角（度） */
const SWAY_DEG = 0.8;
const SWAY = (SWAY_DEG * Math.PI) / 180;
/** 灯りの筋の絵の、床の光の幅の割合（assets/store-pier-paint の cone） */
const CONE_K = 0.47;

export class StoreCrane {
  private readonly root: Phaser.GameObjects.Container;
  private readonly halo: Phaser.GameObjects.Image;
  private readonly cone: Phaser.GameObjects.Image;
  private readonly sling: Phaser.GameObjects.Image;
  private readonly pallet: Phaser.GameObjects.Image;
  private readonly bigs: readonly [Phaser.GameObjects.Image, Phaser.GameObjects.Image];
  private now = 0;
  private artId = '';
  private load: CraneLoad = 'goods';
  /** 台の床の y と品の絵の幅（滑っている間は tween が書く） */
  floor = 0;
  w = 0;
  private readonly top: number;

  constructor(private readonly scene: Phaser.Scene, g: GearGeo, depth: number) {
    this.top = g.beamY + g.beamH;
    const add = (name: string, oy: number): Phaser.GameObjects.Image => scene.add.image(0, 0, storeKey(name)).setOrigin(0.5, oy);
    this.halo = add('halo', 0.5);
    this.cone = add('cone', 0).setBlendMode(Phaser.BlendModes.ADD);
    this.sling = add('sling', 0).setY(TROLLEY_HOOK);
    this.pallet = add('pallet', 0);
    const trolley = add('trolley', 0).setY(-TROLLEY_UP).setDisplaySize(60, 40);
    const big = (): Phaser.GameObjects.Image => add('halo', 0.85).setVisible(false);
    this.bigs = [big(), big()];
    this.root = scene.add.container(0, this.top, [this.halo, this.cone, trolley, this.sling, this.pallet, ...this.bigs]).setDepth(depth).setName(STORE_ART_NAME);
  }

  /** 品を替える（絵 tex-store-big-… はもうある）。now は動かさずに置く（開いた時・作り直しの後） */
  show(artId: string, at: HangSpot, load: CraneLoad, now: boolean): void {
    this.scene.tweens.killTweensOf([this, this.root]);
    this.load = load;
    this.cone.setAlpha(load === 'goods' ? 1 : FITTED.cone);
    if (artId !== this.artId) {
      const old = this.bigs[this.now]!;
      this.now = 1 - this.now;
      const b = this.big;
      this.scene.tweens.killTweensOf([old, b]);
      this.artId = artId;
      b.setTexture(storeKey(`big-${artId}`)).setVisible(true).setAlpha(now ? this.full : 0);
      this.dye(b);
      if (now) old.setVisible(false);
      else {
        this.scene.tweens.add({ targets: old, alpha: 0, duration: STAGE_MS.slide * 0.7, onComplete: () => old.setVisible(false) });
        this.lay();
        this.scene.tweens.add({ targets: b, alpha: this.full, duration: STAGE_MS.slide, ease: 'Cubic.easeOut' });
      }
    } else if (load !== 'empty') {
      this.big.setVisible(true).setAlpha(this.full);
      this.dye(this.big);
    }
    if (load === 'empty') this.big.setVisible(false);
    if (now) {
      this.root.x = at.x;
      this.floor = at.floor;
      this.w = at.w;
      this.lay();
      return;
    }
    this.scene.tweens.add({ targets: this.root, x: at.x, duration: STAGE_MS.slide, ease: 'Cubic.easeOut' });
    this.scene.tweens.add({ targets: this, floor: at.floor, w: at.w, duration: STAGE_MS.slide, ease: 'Cubic.easeOut', onUpdate: this.lay, callbackScope: this });
  }

  /** 台の上の品の濃さと色（見本は薄い青） */
  private get full(): number {
    return this.load === 'goods' ? 1 : FITTED.alpha;
  }
  private dye(b: Phaser.GameObjects.Image): void {
    if (this.load === 'goods') b.clearTint();
    else b.setTint(FITTED.tint);
  }

  /** 台の上の品 */
  get big(): Phaser.GameObjects.Image {
    return this.bigs[this.now]!;
  }

  sway(u: number): void {
    this.root.rotation = SWAY * u;
  }

  destroy(): void {
    this.scene.tweens.killTweensOf([this, this.root, ...this.bigs]);
    this.root.destroy();
  }

  /** 床の高さと品の幅から、暗がり・灯りの筋・索・台・品の y と大きさ */
  private lay(): void {
    const y = this.floor - this.top;
    const k = this.w / 760;
    const half = this.w * HANG_HALF;
    this.halo.setDisplaySize(this.w * 1.24, 2 * (190 * k + 40)).y = y - 150 * k;
    this.cone.setDisplaySize((half + 30) / CONE_K, y + 6);
    this.sling.setDisplaySize(2 * half, y + 1 - TROLLEY_HOOK);
    this.pallet.setDisplaySize(2 * half + 16, 16).y = y;
    for (const b of this.bigs) b.setDisplaySize(this.w, 400 * k).y = y;
  }
}
