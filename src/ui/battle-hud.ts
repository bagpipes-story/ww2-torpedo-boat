// 戦闘の画面の組み立て（v0.13.20。「夜の計器」）: 任務（scenes/hud-scene）と殴り込み（scenes/raid-hud-scene）が同じ計器を使う。中身の値は core/hud-view に場面が書き、ここは作る・並べる・時計を進めるだけ。
// 左の親指＝舵輪、右の親指＝魚雷・機銃・技能、左上＝艇の札（見つかり方・速さ・時計・HP・燃料）、海の側（命令の板・上の 1 行・命中の印・縁の印）＝ui/sea-side。絵は 1 枚の層（systems/hud-layer）、字は知らせだけが Text。
import type Phaser from 'phaser';
import { DIAL_X, DIAL_Y, PAD_FAN, PAD_GUN, PAD_SKILL, PAD_TORPEDO } from '../config/hud-dial-config';
import { DEPTH, GAME_WIDTH } from '../config/game-config';
import { RAID_END_CAM, RAID_END_HUD_FADE_S } from '../config/raid-end-config';
import { REGISTRY_KEY_AIM } from '../core/aim-view';
import { HomeGate } from '../core/home-call';
import { createHudView, type HudView } from '../core/hud-view';
import type { HudTelemetry } from '../core/hud-telemetry';
import type { InputState } from '../core/input-state';
import type { SpreadConfig } from '../core/salvo';
import { StealthCalm } from '../core/stealth-calm';
import { REGISTRY_KEY_HUD_VIEW } from '../systems/boat-marks';
import { ControlToggleButtons } from '../systems/control-toggle-buttons';
import { HudLayer } from '../systems/hud-layer';
import { PauseControl, type Cancelable } from '../systems/pause-control';
import { VirtualStick } from '../systems/virtual-stick';
import { BoatCard } from './boat-card';
import { DialSea } from './dial-sea';
import { HelmFace } from './helm-face';
import { REGISTRY_KEY_HUD_ROOM, type HudRoom } from './hud-cover';
import { setMarkerHost, type MarkerHost } from './marker-host';
import { PadPanel, type PadHas } from './pad-panel';
import { WeaponFaces } from './pad-faces';
import { RingFaces } from './ring-faces';
import { SkillFaces } from './skill-faces';
import { SeaSide, type DeskAnswer } from './sea-side';

interface BattleHudOptions {
  readonly has: PadHas;
  readonly spread: SpreadConfig;
  readonly onEmpty: () => void;
  /** 魚雷がよく当たる距離 m（盤が金になる限り。見越し点の無い殴り込みは省く） */
  readonly goodM?: number;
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
  /** 左上の艇の札（right・bottom を［任務］の行・端の印・板が避ける） */
  readonly card: BoatCard;
  private readonly weapons: WeaponFaces;
  private readonly skills: SkillFaces;
  private readonly rings: RingFaces;
  /** 海の上の名札がよける物（systems/view-labels が読む） */
  private readonly room: HudRoom;
  private hot = false;
  private readonly calm = new StealthCalm();
  /** 引っ込んでいる秒（決着から。NaN はまだ戦っている）と、すっかり引っ込めた印 */
  private leaveS = NaN;
  private closed = false;
  private fading = false;
  /** 前のフレームの乗っている隊（替わったら、前の隊で始めた押しを捨てる） */
  private squadSeen = -2;
  /** 帰る段は、命中と撃沈の大きい印が消えてから */
  private readonly homeGate = new HomeGate();

  constructor(private readonly scene: Phaser.Scene, private readonly input: InputState, o: BattleHudOptions) {
    const layer = (this.layer = new HudLayer(scene, DEPTH.hud - 1));
    const pen = layer.pen;
    scene.registry.set(REGISTRY_KEY_HUD_VIEW, this.view);
    this.stick = new VirtualStick(scene, input);
    this.rings = layer.add(new RingFaces(pen));
    this.helm = layer.add(new HelmFace(pen, this.view, this.stick, new DialSea(scene, this.view)));
    this.card = layer.add(new BoatCard(pen, this.view));
    this.pads = new PadPanel(scene, input, o.has, o.spread, this.view, o.onEmpty);
    this.pads.aim.goodM = o.goodM ?? 0;
    this.pads.takeOver = () => this.takeHelm();
    this.weapons = layer.add(new WeaponFaces(pen, this.view, this.pads, o.spread));
    this.skills = layer.add(new SkillFaces(pen, this.view, this.pads, input));
    this.sea = new SeaSide(scene, layer, this.view);
    this.room = { cardRight: this.card.right, skills: this.pads.spots.map((s) => s.y), torpedo: o.has.torpedo, gun: o.has.gun, fan: o.has.fan !== null, rows: this.sea.rows };
    scene.registry.set(REGISTRY_KEY_HUD_ROOM, this.room);
    this.host = { layer, field: this.sea.field, goHome: false, t: 0 };
    setMarkerHost(scene, this.host);
    this.toggles = new ControlToggleButtons(scene, input, this.rings, () => this.stick.holdOrder());
    this.pause = new PauseControl(scene, input, () => [this.stick, this.pads, this.toggles, ...o.extra()], o.worldKey, o.quit ?? null);
    this.rings.pause = this.pause.button;
    this.pause.onReady = () => {
      this.pads.restore();
      this.stick.restore();
      this.adoptFingers();
    };
  }

  /** 方針が舵を取っている隊を、舵輪に触れずに撃って引き継ぐ: 今の針路と速さを、舵輪に触れるまで保つ */
  private takeHelm(): void {
    const { view, input } = this;
    if (view.autoHelm) this.stick.keepOrder(view.headingDeg, view.speedKt / Math.max(1, input.silentOn ? view.silentKt : view.maxKt));
  }

  /** 再開の後の待ちが明けた: もう画面に乗っている指を、舵輪と機銃だけが引き継ぐ */
  private adoptFingers(): void {
    for (const p of this.scene.input.manager.pointers) if (p.isDown && !this.stick.tryAdopt(p)) this.pads.adopt(p);
  }

  /** 知らせと印（毎フレーム。update の後・場面の縁の印の refresh の前）: 机の答えを板と行へ、縁の印の避ける箱を並べる */
  tellSea(d: DeskAnswer, news: HudTelemetry | null, dt: number): void {
    const { sea } = this;
    if (!Number.isNaN(this.leaveS)) {
      if (this.closed) return;
      sea.afterglow(news, dt);
      if (!sea.stamp.shown && this.fading) {
        this.closed = true;
        this.layer.show(false);
      }
      return;
    }
    const { spots } = this.pads;
    this.room.cardRight = sea.cardRight = this.card.right;
    sea.columnTop = spots.length > 0 ? spots[spots.length - 1]!.y : 720;
    sea.update(d, news, dt, this.host.t);
    sea.begin(this.host, this.pads.torpedo?.pressed ?? false, this.pads.gunDown && !Number.isNaN(this.view.reload01));
    this.skills.keepTags(sea.field);
  }

  /** 毎フレームの終わり（view を書いた後）: 時計と動き。dt は実秒 */
  update(dt: number): void {
    if (!Number.isNaN(this.leaveS)) {
      this.leaveS += dt;
      this.host.t += dt; // 端の印の薄れの時計（止めると、薄れかけのまま残る）
      if (!this.closed) this.layer.a = Math.max(0, 1 - this.leaveS / RAID_END_HUD_FADE_S);
      return;
    }
    const { view } = this;
    this.calm.step(view, dt);
    view.goHome = this.homeGate.step(view.goHome, this.sea.stamp.busy, dt);
    view.strikeBeat = this.sea.stamp.beats;
    view.silentOn = this.input.silentOn;
    view.order01 = this.stick.order01;
    this.host.t += dt;
    const t = this.host.t;
    this.weapons.t = this.skills.t = this.helm.t = this.card.t = t;
    this.stick.update();
    this.toggles.refresh(dt);
    this.pause.button.tick(dt * 1000);
    if (view.squadNo !== this.squadSeen) {
      // 乗っている隊が替わった（沈んで次の隊へ移った時も）: 前の隊で押し始めた魚雷は捨てる
      if (this.squadSeen !== -2) this.pads.torpedo?.cancel();
      this.squadSeen = view.squadNo;
      this.stick.dropHold();
    }
    if (this.input.switchTap) this.stick.dropHold(); // 乗り換えで舵を持ち越さない（新しい隊がいきなり人の操縦になる）
    if (!this.input.gunHeld && this.pads.gun?.pressed) this.pads.gun.cancel(); // 世界の側が機銃を放した（乗り換え・沈没。systems/raid-battle）: 盤も戻す
    this.pads.update(dt);
    view.gold01 = this.pads.cues.gold01; // 金の間はほかの琥珀の輪を沈める（ui/helm-ring・systems/boat-marks）
    this.helm.tick(dt);
    this.card.tick(dt);
    const hot = view.stealth >= 4;
    if (hot !== this.hot) {
      this.hot = hot;
      this.helm.flash01 = 1;
    }
    this.helm.flash01 = Math.max(0, this.helm.flash01 - dt * 1.6);
  }

  /** 戦いが終わった（殴り込みの決着）: 押しかけを取り消し、計器と盤はすっと薄れる。海の上の印も view が無くなれば出ない。命中と撃沈の印だけは最後まで見せる */
  leave(): void {
    if (!Number.isNaN(this.leaveS)) return;
    this.leaveS = 0;
    this.pause.closed = true; // 消えた計器の所を押しても、裏へ回って戻っても、終わった夜に一時停止の画面を重ねない
    this.layer.keep = this.sea.stamp;
    this.sea.stamp.settle(GAME_WIDTH * RAID_END_CAM.stampX, RAID_END_CAM.y - 6);
    for (const c of [this.stick, this.pads, this.toggles]) c.cancel();
    this.sea.hide();
    this.scene.registry.remove(REGISTRY_KEY_HUD_VIEW);
  }

  /** 夜の終わりの画面が上に出る: 残りの印も薄れて消え、層を隠す */
  close(): void {
    this.leave();
    this.fading = true;
    this.sea.stamp.fade();
    this.sea.loss.fade();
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
    this.scene.registry.remove(REGISTRY_KEY_HUD_ROOM);
    this.pause.destroy();
    this.toggles.destroy();
    this.pads.destroy();
    this.stick.destroy();
    this.sea.destroy();
    this.layer.destroy();
  }
}
