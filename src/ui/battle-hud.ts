// 戦闘の画面の組み立て（v0.13.20。「夜の計器」）: 任務（scenes/hud-scene）と殴り込み（scenes/raid-hud-scene）が同じ計器を使う。中身の値は core/hud-view に場面が書き、ここは作る・並べる・時計を進めるだけ。
// 左の親指＝舵輪と窓、右の親指＝魚雷・機銃・技能、左上＝艇の帯、海の側（命令の板・上の 1 行・命中の印・縁の印）＝ui/sea-side。絵は 1 枚の層（systems/hud-layer）、字は知らせだけが Text。
import type Phaser from 'phaser';
import { DIAL_X, DIAL_Y, PAD_FAN, PAD_GUN, PAD_SKILL, PAD_TORPEDO } from '../config/hud-dial-config';
import { DEPTH, GAME_WIDTH } from '../config/game-config';
import { REGISTRY_KEY_AIM } from '../core/aim-view';
import { createHudView, type HudView } from '../core/hud-view';
import type { HudTelemetry } from '../core/hud-telemetry';
import type { InputState } from '../core/input-state';
import type { SpreadConfig } from '../core/salvo';
import { REGISTRY_KEY_HUD_VIEW } from '../systems/boat-marks';
import { ControlToggleButtons } from '../systems/control-toggle-buttons';
import { HudLayer } from '../systems/hud-layer';
import { PauseControl, type Cancelable } from '../systems/pause-control';
import { VirtualStick } from '../systems/virtual-stick';
import { BoatStrip } from './boat-strip';
import { HelmFace } from './helm-face';
import { setMarkerHost, type MarkerHost } from './marker-host';
import { PadPanel, type PadHas } from './pad-panel';
import { WeaponFaces } from './pad-faces';
import { RingFaces } from './ring-faces';
import { SkillFaces } from './skill-faces';
import { SeaSide, type DeskAnswer } from './sea-side';
import { StealthWindow } from './stealth-window';

/** 印の短い語を出しておく秒（始まり・一時停止の後）と、消える秒 */
const LABELS = { startS: 10, resumeS: 4, fadeS: 0.8 } as const;

export interface BattleHudOptions {
  readonly has: PadHas;
  readonly spread: SpreadConfig;
  readonly onEmpty: () => void;
  /** 一時停止で取り消すほかの操作（ピンチ） */
  readonly extra: () => readonly (Cancelable | undefined)[];
  /** 一時停止で止める世界と「やめる」の文（systems/pause-control） */
  readonly worldKey?: string;
  readonly quit?: ConstructorParameters<typeof PauseControl>[4];
}

export class BattleHud {
  readonly view: HudView = createHudView();
  readonly layer: HudLayer;
  readonly host: MarkerHost;
  readonly stick: VirtualStick;
  readonly pads: PadPanel;
  readonly toggles: ControlToggleButtons;
  readonly pause: PauseControl;
  /** 海の側（命令の板・上の 1 行・命中の印・縁の印の置き場） */
  readonly sea: SeaSide;
  readonly helm: HelmFace;
  readonly window: StealthWindow;
  readonly strip: BoatStrip;
  private readonly weapons: WeaponFaces;
  private readonly skills: SkillFaces;
  private readonly rings: RingFaces;
  private labelsS: number = LABELS.startS;
  private hot = false;
  /** 帯の下の小さい札（史実・カスタム）の幅。無ければ 0 */
  badgeW = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly input: InputState, o: BattleHudOptions) {
    const layer = (this.layer = new HudLayer(scene, DEPTH.hud - 1));
    const pen = layer.pen;
    scene.registry.set(REGISTRY_KEY_HUD_VIEW, this.view);
    this.stick = new VirtualStick(scene, input);
    this.rings = layer.add(new RingFaces(pen));
    this.window = layer.add(new StealthWindow(pen, this.view));
    this.helm = layer.add(new HelmFace(pen, this.view, this.stick));
    this.strip = layer.add(new BoatStrip(pen, this.view));
    this.pads = new PadPanel(scene, input, o.has, o.spread, this.view, o.onEmpty);
    this.weapons = layer.add(new WeaponFaces(pen, this.view, this.pads, o.spread));
    this.skills = layer.add(new SkillFaces(pen, this.view, this.pads, input));
    this.sea = new SeaSide(scene, layer, this.view);
    this.host = { layer, field: this.sea.field, goHome: false, t: 0 };
    setMarkerHost(scene, this.host);
    this.toggles = new ControlToggleButtons(scene, input, this.rings, () => this.stick.holdOrder());
    this.pause = new PauseControl(scene, input, () => [this.stick, this.pads, this.toggles, ...o.extra()], o.worldKey, o.quit ?? null);
    this.rings.pause = this.pause.button;
    this.pause.onReady = () => this.adoptFingers();
    this.pause.onResumed = () => { this.labelsS = Math.max(this.labelsS, LABELS.resumeS); };
  }

  /** 再開の後の待ちが明けた: もう画面に乗っている指を、舵輪と機銃だけが引き継ぐ */
  private adoptFingers(): void {
    for (const p of this.scene.input.manager.pointers) if (p.isDown && !this.stick.tryAdopt(p)) this.pads.adopt(p);
  }

  /** 知らせと印（毎フレーム。update の後・場面の縁の印の refresh の前）: 机の答えを板と行へ、縁の印の避ける箱を並べる */
  tellSea(d: DeskAnswer, news: HudTelemetry | null, dt: number): void {
    const { sea } = this;
    const { spots } = this.pads;
    sea.cardRight = this.strip.right;
    sea.columnTop = spots.length > 0 ? spots[spots.length - 1]!.y : 720;
    sea.update(d, news, dt, this.host.t);
    sea.begin(this.host, this.pads.torpedo?.pressed ?? false);
    this.skills.keepTags(sea.field);
  }

  /** 毎フレームの終わり（view を書いた後）: 時計と動き。dt は実秒 */
  update(dt: number): void {
    const { view } = this;
    view.silentOn = this.input.silentOn;
    this.host.t += dt;
    const t = this.host.t;
    this.weapons.t = this.skills.t = this.helm.t = this.window.t = this.strip.t = t;
    this.stick.update();
    this.toggles.refresh(dt);
    this.pause.button.tick(dt * 1000);
    if (this.input.switchTap) this.stick.dropHold(); // 乗り換えで舵を持ち越さない（新しい隊がいきなり人の操縦になる）
    this.pads.update(dt);
    this.window.tick(dt);
    this.strip.tick(dt);
    const hot = view.stealth >= 4;
    if (hot !== this.hot) {
      this.hot = hot;
      this.helm.flash01 = 1;
    }
    this.helm.flash01 = Math.max(0, this.helm.flash01 - dt * 1.6);
    this.labelsS = Math.max(-1, this.labelsS - dt);
    const a = this.labelsS >= LABELS.fadeS ? 1 : Math.max(0, this.labelsS / LABELS.fadeS);
    this.skills.labels01 = this.rings.labels01 = a;
  }

  /** 道具（scripts/headless と画面写し）が読む: 操作の場所 */
  shotPoints(): Record<string, [number, number]> {
    const W = GAME_WIDTH;
    const at: Record<string, [number, number]> = { stick: [DIAL_X, DIAL_Y], torpedo: [W - PAD_TORPEDO.dx, PAD_TORPEDO.y], gun: [W - PAD_GUN.dx, PAD_GUN.y], fan: [W - PAD_FAN.dx, PAD_FAN.y] };
    for (const s of this.pads.spots) {
      at[s.kind] = [W - PAD_SKILL.dx, s.y];
      if (s.kind === 'switch' || s.kind === 'identify') at['fourth'] = [W - PAD_SKILL.dx, s.y];
    }
    return at;
  }

  destroy(): void {
    this.scene.registry.remove(REGISTRY_KEY_HUD_VIEW);
    this.scene.registry.remove(REGISTRY_KEY_AIM);
    this.pause.destroy();
    this.toggles.destroy();
    this.pads.destroy();
    this.stick.destroy();
    this.sea.destroy();
    this.layer.destroy();
  }
}
