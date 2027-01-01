// 味方の駆逐艦 卯月の絵（v0.6.10 S5a。jp_04「多号作戦・オルモック湾へ」。docs/02 §6.11、spec-v0610 リードの決定 LD15・LD16）: 泊地の北東に止まった艦（assets/ally-destroyer-placeholder の
// tex-destroyer-friendly。輸送船と同じ薄い青・いつも見える）・ラベル「卯月」（船体の上＝北。HUD の矩形に重なれば出さない＝輸送船の「揚陸地点」の字と同じ ui/ally-ship-view の allyMarkLabelShown）・
// 海の上の見張りの扇（tex-ally-fan。ui/ally-fan の形＝速い PT の見張りの半径・陸を切り落とした 1 枚。薄く、照らす PT がいる間は少し濃く）・探照灯（敵の駆逐艦と同じ tex-searchlight を
// 光の向き core/gunnery の light.bearingDeg へ回す。消えたら ALLY_BEAM_FADE_S で薄れる）・砲弾（core の砲弾のプールと同じ数の絵。12 cm は点・25 mm は曳光、薄い青）・砲口の閃光・着弾の水柱（自分のプール）。
// 艦は動かない: 艦・ラベル・扇・探照灯の位置は起動時に 1 回。§7: 絵はみな起動時に作り、毎フレームは位置・角度・alpha・visible のうち変わるものだけ触る（Graphics.clear も setText もしない）。
// v0.10.1 IP1（ユーザーの実機の感想「射出元が艦の中心から全部出ているため不自然」）: 砲口の閃光と砲弾の絵は睦月型の絵の砲座から（12 cm は前後の砲・25 mm は両舷の台。systems/mount-shells）。
import Phaser from 'phaser';
import { SHELL_WHITE_KEY } from '../config/fire-art-config';
import { ALLY_BEAM_FADE_S, ALLY_FAN_ALPHA, ALLY_FAN_ALPHA_ACTIVE, ALLY_SPLASH_POOL_SIZE, ALLY_TRACER_TINT } from '../config/ally-config';
import { FX_DEPTH } from '../config/fx-depth-config';
import { DEPTH, RENDER_SCALE, TEXTURE_KEYS, artImageScale } from '../config/game-config';
import { SCREEN_BLEED } from '../config/screen-bleed';
import { LANDING_TEXT_HYST_PX } from '../config/landing-config';
import {
  ESCORT_LABEL_FONT_PX, ESCORT_LABEL_OFFSET_M, ESCORT_TEXT_COLOR, MUZZLE_FLASH_LIFETIME_S, MUZZLE_FLASH_SCALE, SEARCHLIGHT_ALPHA, SEARCHLIGHT_TEX_LENGTH_UNITS, SPLASH_SCALE_MISS, hudMarkStyle,
} from '../config/ui-config';
import type { AllyDestroyerParams } from '../core/ally-destroyer-data';
import type { MountPoint } from '../core/gun-mounts';
import type { GunneryState } from '../core/gunnery';
import { ShellMuzzles } from '../core/shell-muzzles';
import type { ShellState } from '../core/shells';
import { degToRad } from '../core/units';
import { landingNameEn } from '../i18n/en/landing';
import { isEn } from '../i18n/lang';
import { gunMountsForSprite, syncShellSprites, type ShellRetexture } from '../systems/mount-shells';
import { dressBeam } from '../systems/sea-light';
import { SplashPool } from '../systems/splash-pool';
import { allyFanFor } from '../ui/ally-fan';
import { allyMarkLabelShown, allyShipLabelYs } from '../ui/ally-ship-view';
import type { ScreenRect } from '../ui/landing-markers';
import { SHIP_LIGHT } from '../systems/ship-lights';

export class AllyDestroyerView {
  private readonly sprite: Phaser.GameObjects.Image;
  private readonly label: Phaser.GameObjects.Text;
  private readonly fan: Phaser.GameObjects.Image;
  private readonly beam: Phaser.GameObjects.Image;
  private readonly flash: Phaser.GameObjects.Image;
  private readonly shells: Phaser.GameObjects.Image[] = [];
  /** 砲弾の絵が今どの砲のテクスチャか（−1 は未設定。12 cm は点・ほかは曳光） */
  private readonly shellGun: Int8Array;
  private readonly splashes: SplashPool;
  /** 扇が濃い（照らす PT がいる）・ラベルが出ている・探照灯が消えてからの実秒（Infinity は消えきった）・閃光の実秒 */
  private fanActive = false;
  private labelShown = true;
  private beamOffS = Infinity;
  private flashAge = Infinity;
  /** ラベルの中央の x・下端の y（ワールド。動かない） */
  private readonly labelX: number;
  private readonly labelY: number;
  /** 砲座からの砲弾の絵（v0.10.1 IP1）・砲口の点・12 cm は点・ほかは曳光（枠の砲が変わった時だけ） */
  private readonly muzzles: ShellMuzzles;
  private readonly pt: MountPoint = { x: 0, y: 0 };
  private readonly retex: ShellRetexture = (img, gun) => {
    img.setTexture(gun === this.p.sinkGunIndex ? SHELL_WHITE_KEY : TEXTURE_KEYS.gunTracer);
  };

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly p: AllyDestroyerParams,
    /** 陸のある任務（岸 coast）と海域の南の縁（扇を陸で切る。Boot と同じ値） */
    hasCoast: boolean,
    boundsHeight: number,
    /** ラベルが重なってはいけない HUD の矩形（論理 px。ui/landing-markers の landingHudRects。輸送船の字と同じ） */
    private readonly hud: readonly ScreenRect[],
  ) {
    const fan = allyFanFor(p, hasCoast, boundsHeight);
    this.fan = scene.add.image(p.x, p.y, TEXTURE_KEYS.allyFan).setOrigin(fan.originX, fan.originY).setScale(fan.mPerPx).setAlpha(ALLY_FAN_ALPHA).setDepth(DEPTH.returnRing);
    this.sprite = scene.add.image(p.x, p.y, TEXTURE_KEYS.destroyerFriendly).setScale(artImageScale(TEXTURE_KEYS.destroyerFriendly)).setPipeline(SHIP_LIGHT).setAngle(p.headingDeg).setDepth(DEPTH.destroyer);
    const h = degToRad(p.headingDeg);
    const halfY = (this.sprite.displayHeight / 2) * Math.abs(Math.cos(h)) + (this.sprite.displayWidth / 2) * Math.abs(Math.sin(h));
    this.labelX = p.x;
    this.labelY = allyShipLabelYs(p.y, halfY, ESCORT_LABEL_OFFSET_M, 0).labelY;
    this.label = scene.add.text(this.labelX, this.labelY, isEn() ? landingNameEn(p.labelJa) : p.labelJa, hudMarkStyle(ESCORT_LABEL_FONT_PX, ESCORT_TEXT_COLOR)).setOrigin(0.5, 1).setDepth(DEPTH.destroyer);
    // 探照灯: 光源（テクスチャの下端）を艦の位置に。角度 0 で北へ伸びる（敵の駆逐艦の systems/enemy-fire と同じ絵・倍率・濃さ）
    this.beam = scene.add
      .image(p.x, p.y, TEXTURE_KEYS.searchlight)
      .setOrigin(0.5, 1)
      .setAlpha(SEARCHLIGHT_ALPHA)
      .setDepth(DEPTH.light)
      .setScale(p.gunnery.searchlight.rangeM / SEARCHLIGHT_TEX_LENGTH_UNITS / RENDER_SCALE)
      .setVisible(false);
    dressBeam(scene, this.beam);
    this.flash = scene.add.image(p.x, p.y, TEXTURE_KEYS.muzzleFlash).setTint(ALLY_TRACER_TINT).setScale(MUZZLE_FLASH_SCALE / RENDER_SCALE).setDepth(FX_DEPTH.muzzle).setVisible(false);
    this.shellGun = new Int8Array(p.shellPoolSize).fill(-1);
    for (let i = 0; i < p.shellPoolSize; i++) this.shells.push(scene.add.image(0, 0, TEXTURE_KEYS.gunTracer).setScale(1 / RENDER_SCALE).setTint(ALLY_TRACER_TINT).setDepth(DEPTH.shell).setVisible(false));
    this.splashes = new SplashPool(scene, ALLY_SPLASH_POOL_SIZE, SPLASH_SCALE_MISS);
    this.muzzles = new ShellMuzzles(p.shellPoolSize, gunMountsForSprite(this.sprite, p.gunnery.guns));
  }

  /** 撃った（core の AllyFx。固定ステップの中。shells は core の砲弾のプール）: 出たばかりの弾に砲座を当て、その砲口に閃光（v0.10.1 IP1） */
  fired(x: number, y: number, shells: ReadonlyArray<ShellState>): void {
    const q = this.muzzles.fire(this.pt, shells, x, y, 0, this.p);
    this.flash.setPosition(q.x, q.y).setAlpha(1).setVisible(true);
    this.flashAge = 0;
    this.splashes.muzzle(q.x, q.y, true, this.muzzles.lastDeg, this.muzzles.lastGun === 0 ? 120 : 13); // 砲口の火花と硝煙（v0.7.0 IP1b。見た目だけ）
  }

  /** 着弾（core の AllyFx。固定ステップの中）: 水柱（生きた PT に当たれば橙で大きく） */
  impact(x: number, y: number, hit: boolean): void {
    this.splashes.impact(x, y, hit, 120);
  }

  /** 毎フレーム: 扇の濃さ（照らす PT の有無が変わったときだけ）・探照灯・砲弾・閃光・水柱・ラベル（g と target は core/ally-destroyer の状態を読むだけ） */
  update(realDt: number, g: GunneryState, target: number): void {
    const active = target >= 0;
    if (active !== this.fanActive) {
      this.fanActive = active;
      this.fan.setAlpha(active ? ALLY_FAN_ALPHA_ACTIVE : ALLY_FAN_ALPHA);
    }
    this.updateBeam(realDt, g);
    syncShellSprites(g.shells, this.shells, this.muzzles, 0, this.p, this.pt, this.shellGun, this.retex); // 砲座からのずれは着弾までに 0 へ（v0.10.1 IP1）
    if (this.flashAge !== Infinity) {
      this.flashAge += realDt;
      if (this.flashAge >= MUZZLE_FLASH_LIFETIME_S) {
        this.flashAge = Infinity;
        this.flash.setVisible(false);
      } else this.flash.setAlpha(1 - this.flashAge / MUZZLE_FLASH_LIFETIME_S);
    }
    this.splashes.updateVisuals(realDt);
    this.placeLabel();
  }

  /** 探照灯: 点いている間は光の向きへ（濃さはいつもの値）、消えたら向きはそのまま ALLY_BEAM_FADE_S で薄れて隠す */
  private updateBeam(realDt: number, g: GunneryState): void {
    const light = g.light;
    if (light.on) {
      this.beam.setAngle(light.bearingDeg);
      if (this.beamOffS !== 0) {
        this.beamOffS = 0;
        this.beam.setAlpha(SEARCHLIGHT_ALPHA).setVisible(true);
      }
      return;
    }
    if (this.beamOffS === Infinity) return;
    this.beamOffS += realDt;
    if (this.beamOffS >= ALLY_BEAM_FADE_S) {
      this.beamOffS = Infinity;
      this.beam.setVisible(false);
    } else this.beam.setAlpha(SEARCHLIGHT_ALPHA * (1 - this.beamOffS / ALLY_BEAM_FADE_S));
  }

  /** ラベル「卯月」: 箱を本当のカメラで論理画面へ写し、HUD の矩形に重なれば出さない（変わったときだけ setVisible。最初の描画の前＝worldView が空なら何もしない） */
  private placeLabel(): void {
    const cam = this.scene.cameras.main;
    const v = cam.worldView;
    if (v.width <= 0) return;
    const z = cam.zoom / RENDER_SCALE;
    const hw = (this.label.width / 2) * z;
    const cx = (this.labelX - v.x) * z - SCREEN_BLEED.x;
    const by = (this.labelY - v.y) * z;
    const shown = allyMarkLabelShown(this.labelShown, cx - hw, by - this.label.height * z, cx + hw, by, this.hud, LANDING_TEXT_HYST_PX);
    if (shown === this.labelShown) return;
    this.labelShown = shown;
    this.label.setVisible(shown);
  }

  destroy(): void {
    this.sprite.destroy();
    this.label.destroy();
    this.fan.destroy();
    this.beam.destroy();
    this.flash.destroy();
    for (const s of this.shells) s.destroy();
    this.splashes.destroy();
  }
}
