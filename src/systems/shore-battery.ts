// 沿岸砲の世界側（docs/02 §6.8、v0.4.3）: core/shore-battery を固定ステップで進め、砲台・射界の半円（起動時 1 回の Graphics）・砲弾・砲口の閃光を描く。
// 着弾の水柱は世界の SplashPool（駆逐艦の砲と同じ大きさ）。被害は世界の hitBoat（終了理由 shore_battery）。§7: 砲弾 6 枚と閃光 1 枚を起動時に作り、毎フレームは transform/alpha/visible だけ。
// v0.7.0 IP1b（U4「沿岸砲もリメイク」）: 平らな赤い四角と線の砲身をやめ、真上から見た砲台の絵（assets/battery-art: 擬装・土嚢・床・敵の赤の輪と印）と回る砲の絵に。砲は気づいて射界の中なら艇へ向き、
//   ふだんは海へゆっくり首を振る（assets/battery-shape。論理の状態は読むだけ）。撃つと砲身が反動で下がり、閃光は砲口に、火花と硝煙（SplashPool の muzzle）。射界の半円・ラベルはそのまま。
// v0.13.17（ユーザー 2026-12-28「海岸と森の絵とついでに沿岸砲も描き直してください」）: 絵は砲の記録の id で 2 種類（config/battery-art-config: us_03 の 75 mm の丸太の砲座・us_07 の 21 cm のコンクリートの砲座。
//   大きさは v0.8.5 IP5 の倍率のまま）。地面・砲台・砲架・砲身の 4 枚＝撃つと砲身だけが下がる。砲弾の絵は砲口を出るまで隠す。射界の輪は systems/battery-arc。
// v0.8.5 IP5: fireCount（撃った数＝自艇へも生存者の海へも。HUD の端の印の「撃った」の合図。見た目だけ＝論理は読まない）。
import Phaser from 'phaser';
import { FX_DEPTH } from '../config/fx-depth-config';
import { DEPTH, RENDER_SCALE, TEXTURE_KEYS } from '../config/game-config';
import { barrelOriginY, ensureBatteryArt, mountOriginY } from '../assets/battery-art';
import { batteryAimDeg, recoilAt, turnToward } from '../assets/battery-shape';
import { BATTERY_ART_FLASH_RADIUS_M, BATTERY_ART_FLASH_S, BATTERY_COLUMN_M, BATTERY_GROUND_NIGHT, BATTERY_GUN_SHADOW, BATTERY_SOUND_LEN, batteryLookOf, type BatteryLook } from '../config/battery-art-config';
import { EXPLOSION_RING_RADIUS_UNITS } from '../assets/art-dims';
import { ADD_DEPTH_STEP } from '../config/fx-art-config';
import { MOON_DIR } from '../config/relief-art-config';
import { hudMarkStyle } from '../config/ui-config';
import {
  BATTERY_LABEL,
  BATTERY_LABEL_COLOR,
  BATTERY_LABEL_FONT_PX,
  BATTERY_SHELL_POOL_SIZE,
  BATTERY_SHELL_TINT,
  BATTERY_SIZE_M,
} from '../config/hunt-config';
import type { BoatState } from '../core/boat-motion';
import type { HitSpec } from '../core/gunnery';
import type { SeededRng } from '../core/rng';
import { createShoreBattery, stepShoreBattery, type ShoreBatteryCheck, type ShoreBatteryEvents, type ShoreBatteryParams, type ShoreBatteryState } from '../core/shore-battery';
import type { SmokeParams, SmokeState } from '../core/smoke';
import { SURVIVOR_SHELL_GUN } from '../core/survivor-shelling';
import { radToDeg } from '../core/units';
import type { SplashPool } from './splash-pool';
import { pick } from '../i18n/lang';
import { SHIP_LIGHT, shipDay } from './ship-lights';
import { drawBatteryArc } from './battery-arc';
import { bakeTint, flatRenderer } from './canvas-tint';
import { BATTERY_LABEL_EN } from '../i18n/en/barge';

export class ShoreBattery {
  readonly state: ShoreBatteryState;
  private readonly check: ShoreBatteryCheck;
  private readonly graphics: Phaser.GameObjects.GameObject;
  private readonly label: Phaser.GameObjects.Text;
  private readonly shellSprites: Phaser.GameObjects.Image[] = [];
  private readonly flash: Phaser.GameObjects.Image;
  private flashAge = Infinity;
  /** 絵の種類・地面・砲台・砲架・砲身・夜明けの明るさ（地面の tint）・砲の向き（度・0＝北）・反動の年・見た目の時計 */
  private readonly look: BatteryLook;
  private readonly ground: Phaser.GameObjects.Image;
  private readonly base: Phaser.GameObjects.Image;
  /** Canvas のレンダラーか（塗りつぶしの色と tint が効かない＝影は出さず、地面の夜は絵へ焼く） */
  private readonly flat: boolean;
  private readonly shadows: readonly Phaser.GameObjects.Image[];
  private readonly mount: Phaser.GameObjects.Image;
  private readonly barrel: Phaser.GameObjects.Image;
  private day = -1;
  private gunDeg = 0;
  private recoilAge = Infinity;
  private t = 0;
  /** 生存者の海へ最後に撃った点（v0.8.5 IP2。us_07 だけ書く。NaN は無し）: 自艇を追っていない間は砲をここへ向ける（見た目だけ） */
  private seaX = NaN;
  private seaY = NaN;
  /** 撃った数（v0.8.5 IP5。onFire ごと。見た目の合図だけ） */
  fireCount = 0;
  private readonly events: ShoreBatteryEvents = {
    onFire: (x, y) => {
      const r = (this.gunDeg * Math.PI) / 180;
      const mx = x + Math.sin(r) * this.look.gunLen * this.look.scale;
      const my = y - Math.cos(r) * this.look.gunLen * this.look.scale;
      this.fireCount++;
      this.flash.setPosition(mx, my).setAlpha(1).setVisible(true);
      this.flashAge = 0;
      this.recoilAge = 0;
      const s = BATTERY_SOUND_LEN * this.look.scale;
      this.splashes.muzzle(mx, my, true, this.gunDeg, this.look.muzzleMm, x + Math.sin(r) * s, y - Math.cos(r) * s); // 砲口の火花と硝煙（見た目だけ。音の出る点は前の絵の砲口のまま）
    },
    onImpact: (x, y, hit, gunIndex) => {
      if (hit) this.onBoatHit(this.p.hit, this.rng, x, y);
      else this.splashes.heavy(x, y, BATTERY_COLUMN_M); // 21 cm の水柱（音は前のまま。v0.13.16）
      this.onLand?.(x, y, gunIndex === SURVIVOR_SHELL_GUN); // 着弾の点（v0.8.5 S2。us_07 の systems/shore-guns だけ＝生存者の群を奪う。IP2 から生存者の海へ撃った弾か。us_03 の大発の狩りは null）
    },
  };

  constructor(
    private readonly scene: Phaser.Scene,
    readonly p: ShoreBatteryParams,
    private readonly rng: SeededRng,
    boat: BoatState,
    boatHalfLengthM: number,
    boatHalfBeamM: number,
    private readonly splashes: SplashPool,
    /** 砲弾が艇に当たった（世界が boat-damage で適用。終了理由は shore_battery） */
    private readonly onBoatHit: (spec: HitSpec, rng: SeededRng, x: number, y: number) => void,
    /** 着弾ごと（艇への命中も。v0.8.5 S2。乱数なし。aimed は生存者の海へ撃った弾＝v0.8.5 IP2）。無ければ何もしない */
    private readonly onLand: ((x: number, y: number, aimed: boolean) => void) | null = null,
    /** 岸の線の y（射界の輪の塗りは海の上だけ。省けば砲の高さ＝陸の側の薄れなし） */
    shoreY: number = p.y,
    /** 任務の何門目か（絵だけ: us_07 の 2 門目からは簡単な砲座） */
    order = 0,
  ) {
    this.state = createShoreBattery(BATTERY_SHELL_POOL_SIZE);
    this.check = { boat, boatHalfLengthM, boatHalfBeamM, boatAfloat: true, detectOpenM: 0, smokeFactor: 1, smoke: null, smokeParams: null, bargesAlerted: false, flashM: 0 };
    const l = (this.look = batteryLookOf(p.gun.id, order));
    const K = ensureBatteryArt(scene, l);
    this.flat = flatRenderer(scene);
    const D = DEPTH.destroyer; // 陸の塗りより上（砲台が陸に隠れない。艦艇と同じ深さ）
    const side = (units: number): number => units * l.scale;
    this.ground = scene.add.image(p.x, p.y, K.ground).setDisplaySize(side(l.groundUnits), side(l.groundUnits)).setDepth(D);
    this.graphics = drawBatteryArc(scene, p.x, p.y, p.gun.effectiveM, shoreY);
    this.base = scene.add.image(p.x, p.y, K.base).setPipeline(SHIP_LIGHT).setDisplaySize(side(l.artUnits), side(l.artUnits)).setDepth(D);
    const turning = (key: string, oy: number): Phaser.GameObjects.Image => scene.add.image(p.x, p.y, key).setOrigin(0.5, oy).setScale(l.scale / RENDER_SCALE).setDepth(D + ADD_DEPTH_STEP);
    this.shadows = [turning(K.mount, mountOriginY(l)).setTintFill(0x050608), turning(K.barrel, barrelOriginY(l)).setTintFill(0x050608)]; // 床に落ちる影（同じ形を黒く、月の反対へずらす）
    if (this.flat) for (const h of this.shadows) h.setVisible(false); // 2 つ目の赤い砲に見える
    this.mount = turning(K.mount, mountOriginY(l)).setPipeline(SHIP_LIGHT);
    this.barrel = turning(K.barrel, barrelOriginY(l)).setPipeline(SHIP_LIGHT);
    // 下にラベル（実機 1 回目「見えづらい」。位置は BATTERY_SIZE_M のまま）
    const half = (BATTERY_SIZE_M / 2) * l.scale;
    this.label = scene.add.text(p.x, p.y + half + l.labelGapM, pick(BATTERY_LABEL, BATTERY_LABEL_EN), hudMarkStyle(BATTERY_LABEL_FONT_PX, BATTERY_LABEL_COLOR)).setOrigin(0.5, 0).setDepth(D + 2 * ADD_DEPTH_STEP);
    for (let i = 0; i < BATTERY_SHELL_POOL_SIZE; i++) this.shellSprites.push(scene.add.image(0, 0, TEXTURE_KEYS.shell).setTint(BATTERY_SHELL_TINT).setScale(1 / RENDER_SCALE).setDepth(DEPTH.shell).setVisible(false));
    this.flash = scene.add.image(0, 0, TEXTURE_KEYS.muzzleFlash).setTint(BATTERY_SHELL_TINT).setScale((BATTERY_ART_FLASH_RADIUS_M * l.scale) / EXPLOSION_RING_RADIUS_UNITS / RENDER_SCALE).setDepth(FX_DEPTH.muzzle).setVisible(false); // IP1b: 24 → 62 m・0.12 → 0.24 秒
  }

  /** 固定ステップ（大発の後。大発の気づきと艇の射撃の閃光を読む） */
  step(feelDt: number, dt: number, boatAfloat: boolean, detectOpenM: number, smokeFactor: number, smoke: SmokeState | null, smokeParams: SmokeParams | null, bargesAlerted: boolean, flashM: number): void {
    const c = this.check;
    c.boatAfloat = boatAfloat;
    c.detectOpenM = detectOpenM;
    c.smokeFactor = smokeFactor;
    c.smoke = smoke;
    c.smokeParams = smokeParams;
    c.bargesAlerted = bargesAlerted;
    c.flashM = flashM;
    stepShoreBattery(this.state, this.p, c, this.rng, feelDt, dt, this.events);
  }

  /** 生存者の海へ 1 発（v0.8.5 IP2。systems/shore-guns が core/survivor-shelling の撃った時に呼ぶ。弾は core が砲弾のプールへ撃った）: 閃光・反動・火花と砲の向き（見た目だけ・乱数なし） */
  fireAtSea(x: number, y: number): void {
    this.seaX = x;
    this.seaY = y;
    this.events.onFire(this.p.x, this.p.y);
  }

  updateVisuals(realDt: number): void {
    this.aimGun(realDt);
    if (Math.abs(shipDay.t - this.day) > 0.01) {
      this.day = shipDay.t;
      this.tintGround(0);
      for (const h of this.shadows) h.setAlpha(BATTERY_GUN_SHADOW[0] + (BATTERY_GUN_SHADOW[1] - BATTERY_GUN_SHADOW[0]) * this.day);
    }
    const shells = this.state.shells;
    const out2 = (this.look.gunLen * this.look.scale) ** 2;
    for (let i = 0; i < shells.length; i++) {
      const s = shells[i]!;
      const img = this.shellSprites[i]!;
      if (!s.active) {
        if (img.visible) img.setVisible(false);
        continue;
      }
      const dx = s.x - this.p.x;
      const dy = s.y - this.p.y;
      const out = dx * dx + dy * dy > out2; // 砲口を出るまでは砲身の中
      if (img.visible !== out) img.setVisible(out);
      img.setPosition(s.x, s.y).setAngle(radToDeg(Math.atan2(s.vx, -s.vy)));
    }
    if (this.flashAge !== Infinity) {
      this.flashAge += realDt;
      if (this.flashAge >= BATTERY_ART_FLASH_S) {
        this.flashAge = Infinity;
        this.flash.setVisible(false);
        this.tintGround(0);
      } else {
        const f = 1 - this.flashAge / BATTERY_ART_FLASH_S;
        this.flash.setAlpha(f);
        this.tintGround(f);
      }
    }
  }

  /** 地面の明るさ: 夜は落とし、夜明けで昼の色へ。撃った瞬間（f 1 → 0）は砲口の火に暖かく照らされる */
  private tintGround(f: number): void {
    const v = BATTERY_GROUND_NIGHT + (1 - BATTERY_GROUND_NIGHT) * this.day;
    const up = (warm: number): number => Math.round(255 * Math.min(1, v + f * warm));
    const rgb = (up(0.5) << 16) | (up(0.3) << 8) | up(0.08);
    if (!this.flat) this.ground.setTint(rgb);
    else if (f === 0) bakeTint(this.scene, this.ground.texture.key, rgb); // 撃つたびには焼き直さない
  }

  /** 砲の向き（気づいて射界の中なら艇へ・ふだんは海へ首振り）と反動（見た目だけ。論理の状態は読むだけ） */
  private aimGun(realDt: number): void {
    this.t += realDt;
    const b = this.check.boat;
    const track = this.state.alerted && this.state.inArc;
    const sea = !track && !Number.isNaN(this.seaX); // 生存者の海を撃っている（v0.8.5 IP2。us_07 だけ。ほかの任務は NaN のまま＝今の向き）
    const target = sea ? batteryAimDeg(true, this.seaX - this.p.x, this.seaY - this.p.y, this.t) : batteryAimDeg(track, b.x - this.p.x, b.y - this.p.y, this.t);
    const l = this.look;
    this.gunDeg = turnToward(this.gunDeg, target, l.turnDps * realDt);
    if (this.recoilAge !== Infinity && (this.recoilAge += realDt) >= l.recoilS) this.recoilAge = Infinity;
    const back = l.recoil * l.scale * recoilAt(this.recoilAge, l.recoilS);
    const r = (this.gunDeg * Math.PI) / 180;
    this.mount.setAngle(this.gunDeg);
    const bx = this.p.x - Math.sin(r) * back;
    const by = this.p.y + Math.cos(r) * back;
    this.barrel.setPosition(bx, by).setAngle(this.gunDeg);
    const sx = -MOON_DIR[0] * l.scale;
    const sy = -MOON_DIR[1] * l.scale;
    this.shadows[0]!.setPosition(this.p.x + sx * l.shadow[0], this.p.y + sy * l.shadow[0]).setAngle(this.gunDeg);
    this.shadows[1]!.setPosition(bx + sx * l.shadow[1], by + sy * l.shadow[1]).setAngle(this.gunDeg);
  }

  destroy(): void {
    this.ground.destroy();
    this.base.destroy();
    for (const h of this.shadows) h.destroy();
    this.mount.destroy();
    this.barrel.destroy();
    this.graphics.destroy();
    this.label.destroy();
    for (const s of this.shellSprites) s.destroy();
    this.flash.destroy();
  }
}
