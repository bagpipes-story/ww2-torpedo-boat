// 右の盤の持ち主（v0.13.20）: 魚雷・機銃・扇・技能（煙幕・切替・見張り・消火・識別）の指の受け口を作り、InputState に書く。任務と殴り込みで同じ物（中身の値は core/hud-view）。
// 指の決め: 魚雷＝離して撃つ（長押しで 2 → 3 → 4 本）・押している間は海に線・120 px より外へ滑らせて離せば撃たない。煙幕＝押した瞬間に出す（使える 0.6 秒前からの押しは待って出す）。
// 見張り＝短く押せば出しっぱなし・長く押せば押している間だけ。消火＝1 回押せば乗員が消し切るまで続ける（長押しでも同じ）。機銃＝押している間（出だしの待ちの間から押していれば引き継ぐ）。
// 扇＝触った 1 つ（狭・中・広）になる（外へ滑らせて離せば替えない）。殴り込みで方針が舵を取る隊を撃って引き継いだ時は、今の針路と速さを保つ（takeOver）。
// 指を取り上げられた時（touchcancel）は撃たない。一時停止は指の乗っている押しだけを取り消し、1 回押しの見張りと消火は再開の後に続ける（restore）。§7: update は値を比べるだけ・確保しない。
import type Phaser from 'phaser';
import { PAD_FAN, PAD_GUN, PAD_SKILL, PAD_TORPEDO } from '../config/hud-dial-config';
import { HIT, belowOf, fanCellAt, padAt, skillSpots, type PadId, type PadSpot, type SkillKind } from '../config/hud-pad-config';
import { GAME_WIDTH } from '../config/game-config';
import { TORPEDO_BUTTON_ARM_MS } from '../config/ui-config';
import { createAimView, REGISTRY_KEY_AIM, type AimView } from '../core/aim-view';
import { SWITCH_NONE, type HudView } from '../core/hud-view';
import type { InputState } from '../core/input-state';
import { salvoCountForHold, salvoSpreadDeg, type SpreadConfig } from '../core/salvo';
import { PadButton } from '../systems/pad-button';
import type { FanChoice } from '../systems/fan-choice';
import { PadCues } from './pad-cues';
import { createPadHints } from './pad-hints';

/** 滑らせて取り消す距離 px（魚雷・扇の板の外へ）・線を出し始める秒・見張りの出しっぱなしの境の秒・煙幕の先押しを待つ秒 */
const PAD_FEEL = { cancelPx: 120, fanSlidePx: 34, aimS: 0.12, latchS: 0.25, smokeBufferS: 0.6 } as const;

export interface PadHas {
  readonly torpedo: boolean;
  readonly gun: boolean;
  readonly fan: FanChoice | null;
  readonly skills: Readonly<Partial<Record<SkillKind, boolean>>>;
}

export class PadPanel {
  readonly spots: readonly PadSpot[];
  readonly torpedo?: PadButton;
  readonly gun?: PadButton;
  readonly fan?: PadButton;
  readonly skills: Partial<Record<SkillKind, PadButton>> = {};
  readonly aim: AimView;
  /** 金の盤・煙幕の呼びかけ・断った時の秒と、呼んでよいかの任務ごとの事情（場面が書く） */
  readonly cues = new PadCues();
  readonly hints = createPadHints();
  /** 撃つか機銃を押した瞬間（ui/battle-hud が、方針の舵を引き継ぐ） */
  takeOver?: () => void;
  /** 扇: 指が触っている 1 つ（−1 は触っていないか、外へ滑らせた） */
  fanTouch = -1;
  /** 出しっぱなしの見張り・続けている消火 */
  lookoutLatched = false;
  private lookoutWas = false;
  private dousing = false;
  /** 一時停止の前に続いていた（再開で戻す） */
  private readonly kept = { look: false, douse: false };
  private smokeWaitS = 0;
  /** この押しは撃てる押しか（0 本・撃てない間の押しは、離しても撃たない） */
  private aimed = false;
  private readonly buttons: PadButton[] = [];

  constructor(scene: Phaser.Scene, private readonly input: InputState, readonly has: PadHas, private readonly spread: SpreadConfig, private readonly view: HudView, private readonly onEmpty: () => void) {
    const W = GAME_WIDTH;
    this.spots = skillSpots(W, has.skills);
    this.aim = (scene.registry.get(REGISTRY_KEY_AIM) as AimView | undefined) ?? createAimView();
    scene.registry.set(REGISTRY_KEY_AIM, this.aim);
    this.aim.on = false;
    const mine = (id: PadId) => (x: number, y: number): boolean => padAt(W, this.spots, has.fan !== null, x, y) === id;
    const make = (id: PadId, cx: number, cy: number, rx: number, ry: number, on: ConstructorParameters<typeof PadButton>[3], opts = {}): PadButton => {
      const b = new PadButton(scene, { x0: cx - rx, y0: cy - ry, x1: cx + rx, y1: Math.min(720, cy + ry) }, mine(id), on, opts);
      this.buttons.push(b);
      return b;
    };
    const arm = { armMs: TORPEDO_BUTTON_ARM_MS };
    if (has.torpedo) {
      const [tx, ty] = [W - PAD_TORPEDO.dx, PAD_TORPEDO.y];
      this.torpedo = make('torpedo', tx, ty, HIT.torpedo, HIT.torpedo, {
        down: () => this.torpedoDown(),
        move: (x, y) => { this.aim.cancelled = Math.hypot(x - tx, y - ty) > PAD_FEEL.cancelPx; },
        up: (s, cancelled) => this.torpedoUp(s, cancelled),
      }, arm);
      const fan = has.fan;
      let cell = 0;
      const onPlate = (x: number, y: number): boolean => Math.abs(x - (W - PAD_FAN.dx)) < HIT.fanX + PAD_FEEL.fanSlidePx && y > HIT.fanTop - PAD_FEEL.fanSlidePx;
      if (fan) {
        this.fan = make('fan', W - PAD_FAN.dx, PAD_FAN.y + 10, HIT.fanX, 48, {
          down: (x) => { this.fanTouch = cell = fanCellAt(W, x); },
          move: (x, y) => { this.fanTouch = onPlate(x, y) ? cell : -1; },
          up: (_s, c) => { if (!c && this.fanTouch >= 0) fan.select(this.fanTouch); this.fanTouch = -1; },
        }, arm);
      }
    }
    if (has.gun) this.gun = make('gun', W - PAD_GUN.dx, PAD_GUN.y, HIT.gun, HIT.gun, { down: () => { this.takeOver?.(); input.gunHeld = true; }, up: () => { input.gunHeld = false; } }, { ...arm, adopt: true });
    this.spots.forEach((s) => {
      const more = belowOf(s.y) / 2;
      this.skills[s.kind] = make(s.kind, W - HIT.columnX / 2, s.y + more, HIT.columnX / 2, PAD_SKILL.pitch / 2 + more, this.skillHandlers(s.kind));
    });
  }

  private skillHandlers(k: SkillKind): ConstructorParameters<typeof PadButton>[3] {
    const { input } = this;
    if (k === 'smoke') return { down: () => this.smokeDown() };
    if (k === 'switch') return { down: () => { if (this.view.nextSquad === SWITCH_NONE) this.skills.switch?.deny(); else input.switchTap = true; } };
    if (k === 'identify') return { down: () => { input.identifyTap = true; if (!this.view.identifyOn) this.skills.identify?.deny(); } };
    if (k === 'lookout') {
      return {
        down: () => { this.lookoutWas = this.lookoutLatched; this.lookoutLatched = false; input.lookout = true; },
        up: (s, c) => { this.lookoutLatched = !c && s < PAD_FEEL.latchS && !this.lookoutWas; input.lookout = this.lookoutLatched; },
      };
    }
    return {
      down: () => { input.extinguishHeld = true; if (this.view.fire) this.dousing = true; else this.skills.douse?.deny(); },
      up: () => { if (!this.dousing) input.extinguishHeld = false; },
    };
  }

  private torpedoDown(): void {
    const { view } = this;
    this.aim.cancelled = false;
    this.aimed = view.aboard > 0 && view.torpOk;
    if (view.aboard <= 0) {
      this.torpedo!.deny();
      this.onEmpty();
    } else if (!view.torpOk) this.torpedo!.deny();
  }

  private torpedoUp(holdS: number, cancelled: boolean): void {
    const slid = this.aim.cancelled;
    this.aim.on = false;
    this.aim.cancelled = false;
    if (cancelled || slid || !this.aimed) return;
    const n = salvoCountForHold(holdS, this.spread, this.view.aboard);
    if (n >= 1) this.takeOver?.();
    if (n >= 2) {
      this.input.fireSalvoCount = n;
      this.input.fireSalvoSpreadDeg = salvoSpreadDeg(n, this.spread);
    } else if (n === 1) this.input.fireTap = true;
  }

  private smokeDown(): void {
    const { view } = this;
    if (view.smokeLeftS <= 0 && view.smokeCoolS <= 0) this.input.smokeTap = true;
    else if (view.smokeLeftS <= 0 && view.smokeCoolS <= PAD_FEEL.smokeBufferS) this.smokeWaitS = PAD_FEEL.smokeBufferS + 0.1;
    else {
      this.skills.smoke?.deny();
      this.cues.deny();
    }
  }

  /** 毎フレーム（view を書いた後） */
  update(dtS: number): void {
    const { view, input, torpedo, aim } = this;
    for (let i = 0; i < this.buttons.length; i++) this.buttons[i]!.tick(dtS * 1000);
    if (torpedo) {
      const live = torpedo.pressed && this.aimed && view.torpOk; // 押している間に撃てなくなれば（沈んだ・帰投した）線も本数も引く
      aim.on = live && torpedo.heldS >= PAD_FEEL.aimS;
      aim.count = live ? salvoCountForHold(torpedo.heldS, this.spread, view.aboard) : 0;
      aim.spacingDeg = this.spread.spacingDeg;
    }
    this.cues.step(dtS, view, aim, this.hints);
    if (this.dousing && !view.fire) {
      this.dousing = false;
      if (!this.skills.douse?.pressed) input.extinguishHeld = false;
    }
    if (this.smokeWaitS > 0) {
      this.smokeWaitS -= dtS;
      if (view.smokeCoolS <= 0 && view.smokeLeftS <= 0) {
        this.smokeWaitS = 0;
        input.smokeTap = true;
      }
    }
  }

  /** 一時停止の後: もう機銃に乗っている指を引き継ぐ */
  adopt(p: Phaser.Input.Pointer): boolean {
    return this.gun?.tryAdopt(p) ?? false;
  }

  /** 撃てる押しで魚雷を押している */
  get aiming(): boolean {
    return this.aimed && this.torpedo !== undefined && this.torpedo.pressed;
  }
  /** いま指が乗っているか（機銃は PC のキーと道具からの射撃も入る） */
  get gunDown(): boolean {
    return this.input.gunHeld;
  }

  /** 押しかけを取り消す（一時停止）。1 回押しの見張りと消火の続きは覚えて切る（restore が戻す） */
  cancel(): void {
    this.kept.look ||= this.lookoutLatched;
    this.kept.douse ||= this.dousing;
    for (const b of this.buttons) b.cancel();
    this.aim.on = false;
    this.lookoutLatched = false;
    this.dousing = false;
    this.smokeWaitS = 0;
  }

  /** 再開の後の待ちが明けた: 指を乗せていなくても続いていた物を戻す（消火はまだ燃えていれば） */
  restore(): void {
    const { input, kept } = this;
    if (kept.look) this.lookoutLatched = input.lookout = true;
    if (kept.douse && this.view.fire) this.dousing = input.extinguishHeld = true;
    kept.look = kept.douse = false;
  }

  destroy(): void {
    this.aim.on = this.aim.lock = false;
    for (const b of this.buttons) b.destroy();
  }
}
