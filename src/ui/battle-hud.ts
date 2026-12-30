// 戦闘の画面の組み立て（v0.13.20。「夜の計器」）: 任務（scenes/hud-scene）と殴り込み（scenes/raid-hud-scene）が同じ計器を使う。中身の値は core/hud-view に場面が書き、ここは作る・並べる・時計を進めるだけ。
// 左の親指＝舵輪と窓、右の親指＝魚雷・機銃・技能、下の真ん中＝いま大事な 1 つの知らせ、左上＝艇の帯、画面の縁＝方向の印。絵は 1 枚の層（systems/hud-layer）、字は知らせと命中の印だけが Text。
import type Phaser from 'phaser';
import { BADGE, DIAL_X, DIAL_Y, LAMP, PAD_CALL, PAD_FAN, PAD_GUN, PAD_SKILL, PAD_TORPEDO, STATE_TAB, STRIP } from '../config/hud-dial-config';
import { CONTROL_TOGGLE_PAUSE_X, CONTROL_TOGGLE_PAUSE_Y } from '../config/control-toggle-config';
import { DEPTH, GAME_WIDTH } from '../config/game-config';
import { REGISTRY_KEY_AIM } from '../core/aim-view';
import { TURN_NONE, createHudView, type HudView } from '../core/hud-view';
import type { InputState } from '../core/input-state';
import type { SpreadConfig } from '../core/salvo';
import { REGISTRY_KEY_HUD_VIEW } from '../systems/boat-marks';
import { ControlToggleButtons } from '../systems/control-toggle-buttons';
import { HudLayer } from '../systems/hud-layer';
import { PauseControl, type Cancelable } from '../systems/pause-control';
import { VirtualStick } from '../systems/virtual-stick';
import { BoatStrip } from './boat-strip';
import { HelmFace } from './helm-face';
import { Lamp } from './lamp';
import { MarkerField } from './marker-field';
import { setMarkerHost, type MarkerHost } from './marker-host';
import { viewOffX, viewOffY, type MarkerCam } from './marker-view';
import { PadPanel, type PadHas } from './pad-panel';
import { WeaponFaces } from './pad-faces';
import { RingFaces } from './ring-faces';
import { SkillFaces } from './skill-faces';
import { Stamp } from './stamp';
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
  readonly lamp: Lamp;
  readonly stamp: Stamp;
  readonly helm: HelmFace;
  readonly window: StealthWindow;
  readonly strip: BoatStrip;
  private readonly weapons: WeaponFaces;
  private readonly skills: SkillFaces;
  private readonly rings: RingFaces;
  private labelsS: number = LABELS.startS;
  private hot = false;
  /** ［任務］の行の真ん中と半分の幅（端の印が避ける。無ければ 0） */
  taskX = 0;
  taskHalfW = 0;
  /** 帯の下の小さい札（史実・カスタム）の幅。無ければ 0 */
  badgeW = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly input: InputState, o: BattleHudOptions) {
    const layer = (this.layer = new HudLayer(scene, DEPTH.hud - 1));
    const pen = layer.pen;
    this.host = { layer, field: new MarkerField(GAME_WIDTH), goHome: false, t: 0 };
    setMarkerHost(scene, this.host);
    scene.registry.set(REGISTRY_KEY_HUD_VIEW, this.view);
    this.stick = new VirtualStick(scene, input);
    this.rings = layer.add(new RingFaces(pen));
    this.window = layer.add(new StealthWindow(pen, this.view));
    this.helm = layer.add(new HelmFace(pen, this.view, this.stick));
    this.strip = layer.add(new BoatStrip(pen, this.view));
    this.pads = new PadPanel(scene, input, o.has, o.spread, this.view, o.onEmpty);
    this.weapons = layer.add(new WeaponFaces(pen, this.view, this.pads, o.spread));
    this.skills = layer.add(new SkillFaces(pen, this.view, this.pads, input));
    this.lamp = layer.add(new Lamp(scene, pen));
    this.stamp = layer.add(new Stamp(scene, pen));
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

  /** 端の印を置く前に（場面の印の refresh の前）: 避ける箱を並べる */
  beginMarkers(cam: MarkerCam): void {
    const f = this.host.field;
    const W = GAME_WIDTH;
    this.host.goHome = this.view.goHome;
    f.begin();
    f.keep(0, 0, this.strip.signsRight + 6, STRIP.y + STRIP.h + 4);
    if (this.badgeW > 0) f.keep(0, BADGE.y - 12, BADGE.x + this.badgeW, BADGE.y + 12);
    f.keep(0, CONTROL_TOGGLE_PAUSE_Y - 106, CONTROL_TOGGLE_PAUSE_X + 100, CONTROL_TOGGLE_PAUSE_Y + 106);
    f.keep(0, DIAL_Y - 146, DIAL_X + 146, 720);
    f.keep(DIAL_X, 556, 508, 720);
    if (this.window.tab01 > 0) f.keep(STATE_TAB.x0, STATE_TAB.y - 24, STATE_TAB.x1 + 4, STATE_TAB.y + 40);
    const spots = this.pads.spots;
    if (spots.length > 0) f.keep(W - 122, spots[spots.length - 1]!.y - 50, W, 460);
    f.keep(W - PAD_TORPEDO.dx - 84, PAD_TORPEDO.y - 84, W, 720);
    f.keep(W - PAD_GUN.dx - 62, PAD_GUN.y - 62, W, 720);
    if (this.view.running > 0 || this.pads.torpedo?.pressed) f.keep(W - PAD_CALL.dx - 130, PAD_CALL.y - 30, W - PAD_CALL.dx, PAD_CALL.y + 30);
    if (this.lamp.shown) f.keep(this.lamp.left, this.lamp.top - 2, this.lamp.right, LAMP.bottom + 2);
    if (this.taskHalfW > 0) f.keep(this.taskX - this.taskHalfW, 8, this.taskX + this.taskHalfW, 46);
    if (this.stamp.shown) f.keep(W / 2 - 170, 150, W / 2 + 170, 260);
    this.skills.keepTags(f);
    // 自艇のまわり（曲がれの矢印・撃たれた向きの弧が出ている間は広く）
    const own = this.view.turn !== TURN_NONE ? 104 : 56;
    const bx = W / 2 - viewOffX(cam) * cam.cameraZoom;
    const by = 360 - viewOffY(cam) * cam.cameraZoom;
    f.keep(bx - own, by - own, bx + own, by + own);
  }

  /** 毎フレームの終わり（view を書いた後）: 時計と動き。dt は実秒 */
  update(dt: number): void {
    const { view } = this;
    view.silentOn = this.input.silentOn;
    this.host.t += dt;
    const t = this.host.t;
    this.weapons.t = this.skills.t = this.helm.t = this.window.t = this.strip.t = this.lamp.t = t;
    this.stick.update();
    this.toggles.refresh(dt);
    this.pause.button.tick(dt * 1000);
    if (this.input.switchTap) this.stick.dropHold(); // 乗り換えで舵を持ち越さない（新しい隊がいきなり人の操縦になる）
    this.pads.update(dt);
    this.window.tick(dt);
    this.strip.tick(dt);
    this.stamp.tick(dt);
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
    this.lamp.destroy();
    this.stamp.destroy();
    this.layer.destroy();
  }
}
