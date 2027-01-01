// 技能の盤の顔（v0.13.20）: 煙幕・切替・見張り・消火・識別。どれも印と語（上に印・下に語）を出撃の間ずっと出す。
// 煙幕: 輪＝張っている残り（肩の小さい札に秒）→ 次に使えるまで（真ん中に秒）。見つかった瞬間に使えれば琥珀で 3 拍だけ呼ぶ。早すぎた押しには、親指の外に大きく秒。
// 消火: ふだんは濃い無地の面に沈めておき、燃えたら右側で一番目立つ（赤い面・脈・進みの輪・左に「火災！」）。識別: 求められている間だけ青く灯り、残りの輪が閉じる。
// 見張り: 出している間は琥珀。切替: 矢印の輪の真ん中に次の隊の番号（方針へ戻す時は艇と「自動へ」）。乗っている隊が隠れて外にまだ隊があれば（jp_03）、煙幕と同じ拍で呼ぶ。値は core/hud-view から読むだけ。
import { HALO_OUT, PAD_SKILL } from '../config/hud-dial-config';
import { CALL_SMOKE_DX, PAD_COMPOSE } from '../config/hud-pad-config';
import { NUM_L, NUM_M, NUM_S } from '../config/hud-atlas-config';
import { GAME_WIDTH } from '../config/game-config';
import { INK_AMBER, INK_BLUE, INK_DIM, INK_IVORY, INK_LUME, INK_RED, INK_RED_DEEP, INK_SMOKE, INK_WHITE } from '../config/hud-ink-config';
import { wordKey } from '../assets/hud-glyphs';
import type { HudFrame } from '../assets/hud-atlas-build';
import type { SkillKind } from '../config/hud-pad-config';
import { SWITCH_AUTO, SWITCH_NONE, type HudView } from '../core/hud-view';
import type { InputState } from '../core/input-state';
import type { HudDrawable } from '../systems/hud-layer';
import type { HudPen } from '../systems/hud-pen';
import type { MarkerField } from './marker-field';
import { drawSecondsCall } from './pad-call';
import type { PadPanel } from './pad-panel';

const ICON: Readonly<Record<SkillKind, string>> = { smoke: 'i-smoke', switch: 'i-swap', lookout: 'i-lookout', douse: 'i-douse', identify: 'i-identify' };
const WORD: Readonly<Record<SkillKind, string>> = { smoke: 'bSmoke', switch: 'bSwitch', lookout: 'bLook', douse: 'bDouse', identify: 'bId' };
const { icon: IY, word: WY } = PAD_COMPOSE.skill;
/** 眠っている盤の印と語の濃さ（泡の上で 3:1 より下げない） */
const SLEEP_A = 0.5;
/** 輪の半径（盤の縁のすぐ内） */
const RING_R = PAD_SKILL.r - 4.4;

export class SkillFaces implements HudDrawable {
  private readonly pad: HudFrame;
  private readonly sleep: HudFrame;
  private readonly lamp: HudFrame;
  private readonly glow: HudFrame;
  private readonly solid: HudFrame;
  private readonly plate: HudFrame;
  private readonly badge: HudFrame;
  private readonly sec: HudFrame;
  private readonly fireWord: HudFrame;
  private readonly autoWord: HudFrame;
  private readonly autoIcon: HudFrame;
  private readonly icons = {} as Record<SkillKind, HudFrame>;
  private readonly words = {} as Record<SkillKind, HudFrame>;
  t = 0;

  constructor(pen: HudPen, private readonly v: HudView, private readonly panel: PadPanel, private readonly input: InputState) {
    this.pad = pen.frameOf('pad44');
    this.sleep = pen.frameOf('sleep44');
    this.lamp = pen.frameOf('lamp44');
    this.glow = pen.frameOf('glow');
    this.solid = pen.frameOf('solid');
    this.plate = pen.frameOf('plate');
    this.badge = pen.frameOf('badge');
    this.sec = pen.unitOf(NUM_L, 's');
    this.fireWord = pen.frameOf(wordKey('fire'));
    this.autoWord = pen.frameOf(wordKey('bAuto'));
    this.autoIcon = pen.frameOf('i-auto');
    for (const k of Object.keys(ICON) as SkillKind[]) {
      this.icons[k] = pen.frameOf(ICON[k]);
      this.words[k] = pen.frameOf(wordKey(WORD[k]));
    }
  }

  draw(p: HudPen): void {
    const { panel } = this;
    for (let i = 0; i < panel.spots.length; i++) {
      const s = panel.spots[i]!;
      const b = panel.skills[s.kind]!;
      const x = s.x + b.shakeX;
      const k = 1 - 0.06 * b.press01;
      if (b.press01 > 0.01) p.arc(x, s.y, PAD_SKILL.r + HALO_OUT - 2, 9, 0, 360, INK_LUME, 0.8 * b.press01, undefined, true);
      switch (s.kind) {
        case 'smoke': this.smoke(p, x, s.y, k); break;
        case 'switch': this.swap(p, x, s.y, k); break;
        case 'lookout': this.lookout(p, x, s.y, k); break;
        case 'douse': this.douse(p, x, s.y, k); break;
        default: this.identify(p, x, s.y, k);
      }
    }
  }

  /** 印と語 */
  private mark(p: HudPen, kind: SkillKind, x: number, y: number, k: number, tint: number, a = 1): void {
    p.img(this.icons[kind], x, y + IY * k, tint, a, k);
    p.img(this.words[kind], x, y + WY * k, tint, a, k);
  }
  /** 眠っている盤（今は使わない） */
  private asleep(p: HudPen, kind: SkillKind, x: number, y: number, k: number): void {
    p.img(this.sleep, x, y, INK_WHITE, 1, k);
    this.mark(p, kind, x, y, k, INK_IVORY, SLEEP_A);
  }

  private lookout(p: HudPen, x: number, y: number, k: number): void {
    const on = this.input.lookout;
    p.img(this.pad, x, y, INK_WHITE, 1, k);
    if (on) {
      p.img(this.glow, x, y + IY, INK_AMBER, 0.3, 1.1);
      p.arc(x, y, (PAD_SKILL.r - 1.8) * k, 3.4, 0, 360, INK_AMBER, 1);
    }
    this.mark(p, 'lookout', x, y, k, on ? 0xffd58c : INK_IVORY);
  }

  private smoke(p: HudPen, x: number, y: number, k: number): void {
    const { v, panel } = this;
    if (v.noBoat) return this.asleep(p, 'smoke', x, y, k); // 乗れる隊が無い
    const laying = v.smokeLeftS > 0;
    const cooling = !laying && v.smokeCoolS > 0;
    if (panel.cues.denyS > 0 && (laying || cooling)) this.denied(p, y, laying ? v.smokeLeftS : v.smokeCoolS, panel.cues.denyS);
    if (laying) {
      p.img(this.pad, x, y, INK_WHITE, 1, k);
      p.img(this.lamp, x, y, INK_SMOKE, 0.42, k);
      p.arc(x, y, RING_R, 5.4, 0, 360, 0x02060d, 0.6);
      p.arc(x, y, RING_R, 4.6, 0, 360 * Math.min(1, v.smokeLeftS / v.smokeTotalS), INK_WHITE, 0.95);
      this.mark(p, 'smoke', x, y, k, INK_WHITE);
      p.img(this.badge, x - 35, y - 31, INK_SMOKE, 1, 0.86);
      const n = Math.ceil(v.smokeLeftS);
      p.num(NUM_S, n, x - 35 - p.numWidth(NUM_S, n) / 2, y - 31, INK_WHITE);
    } else if (cooling) {
      p.img(this.pad, x, y, ASLEEP_TINT, 1, k);
      p.arc(x, y, RING_R, 5.4, 0, 360, 0x02060d, 0.6);
      p.arc(x, y, RING_R, 4, 0, 360 * (1 - Math.min(1, v.smokeCoolS / v.smokeCoolTotalS)), INK_DIM, 0.95);
      p.img(this.icons.smoke, x, y + IY, INK_IVORY, 0.22, k);
      p.img(this.words.smoke, x, y + WY, INK_IVORY, 0.55, k);
      const n = Math.ceil(v.smokeCoolS);
      p.num(NUM_L, n, x - p.numWidth(NUM_L, n) / 2, y + IY, INK_LUME);
    } else {
      this.calling(p, x, y, k, panel.cues.call01);
      this.mark(p, 'smoke', x, y, k, INK_IVORY);
    }
  }
  /** 盤の面。呼んでいる間（c は拍 0〜1）は琥珀に灯る（煙幕・切替） */
  private calling(p: HudPen, x: number, y: number, k: number, c: number): void {
    if (c > 0) p.arc(x, y, PAD_SKILL.r + 9, 24, 0, 360, INK_AMBER, 0.6 * c, undefined, true);
    p.img(this.pad, x, y, INK_WHITE, 1, k);
    if (c <= 0) return;
    p.img(this.lamp, x, y, INK_AMBER, 0.62 * c, k);
    p.arc(x, y, PAD_SKILL.r - 1.8, 4, 0, 360, INK_AMBER, c);
  }
  /** 早すぎた押し: 使えるまでの秒を親指の外に大きく */
  private denied(p: HudPen, y: number, s: number, left: number): void {
    drawSecondsCall(p, this.plate, this.sec, GAME_WIDTH - CALL_SMOKE_DX, y, Math.ceil(s), INK_IVORY, Math.min(1, left / 0.2));
  }

  private douse(p: HudPen, x: number, y: number, k: number): void {
    const { v } = this;
    if (!v.fire) {
      this.asleep(p, 'douse', x, y, k);
      return;
    }
    const beat = 0.5 + 0.5 * Math.sin(this.t * 7.5);
    p.img(this.glow, x, y, INK_RED, 0.3 + 0.35 * beat, 1.75);
    p.img(this.pad, x, y, INK_WHITE, 1, k);
    p.img(this.lamp, x, y, INK_RED_DEEP, 0.95, k);
    this.called(p, x, y, v.douse01, INK_RED, 0.5 + 0.5 * beat);
    this.mark(p, 'douse', x, y, k, INK_WHITE);
    this.tag(p, x, y, this.fireWord, INK_RED_DEEP);
  }
  /** 呼んでいる盤の外の輪: 進み（無ければ脈の細い輪） */
  private called(p: HudPen, x: number, y: number, f: number, ink: number, a: number): void {
    const r = PAD_SKILL.r + 4.6;
    p.arc(x, y, r, 7.4, 0, 360, 0x04080f, 0.75);
    if (f > 0) p.arc(x, y, r, 5, 0, 360 * f, INK_WHITE, 1);
    else p.arc(x, y, r, 3, 0, 360, ink, a);
  }

  /** 端の印が避ける: 出ている札（火災！） */
  keepTags(f: MarkerField): void {
    const b = this.panel.skills.douse;
    if (!this.v.fire || !b) return;
    for (let i = 0; i < this.panel.spots.length; i++) {
      const s = this.panel.spots[i]!;
      if (s.kind === 'douse') f.keep(s.x - PAD_SKILL.r - 40 - this.fireWord.w, s.y - 24, s.x, s.y + 24);
    }
  }

  /** 盤の左の札（要る時の一言） */
  private tag(p: HudPen, x: number, y: number, word: HudFrame, fill: number): void {
    const w = word.w + 18;
    const x1 = x - PAD_SKILL.r - 16;
    p.plate(this.solid, x1 - w, y - 20, w, 40, fill, 0.94);
    p.img(word, x1 - w / 2, y, INK_WHITE, 1);
  }

  private identify(p: HudPen, x: number, y: number, k: number): void {
    const { v } = this;
    if (!v.identifyOn) {
      this.asleep(p, 'identify', x, y, k);
      return;
    }
    const beat = 0.5 + 0.5 * Math.sin(this.t * 12);
    p.img(this.glow, x, y, INK_BLUE, 0.35 + 0.35 * beat, 1.75);
    p.img(this.pad, x, y, INK_WHITE, 1, k);
    p.img(this.lamp, x, y, 0x2f77c4, 0.7 + 0.25 * beat, k);
    this.called(p, x, y, v.identifyLeftS > 0 ? Math.min(1, v.identifyLeftS / v.identifyTotalS) : 0, INK_BLUE, 0.5 + 0.5 * beat);
    this.mark(p, 'identify', x, y, k, INK_WHITE);
  }

  private swap(p: HudPen, x: number, y: number, k: number): void {
    const n = this.v.nextSquad;
    if (n === SWITCH_NONE) {
      this.asleep(p, 'switch', x, y, k);
      return;
    }
    const cy = y + IY * k;
    const c = this.panel.cues.swap01;
    this.calling(p, x, y, k, c);
    p.img(this.icons.switch, x, cy, c > 0.4 ? INK_IVORY : INK_BLUE, 1, k);
    if (n === SWITCH_AUTO) p.img(this.autoIcon, x, cy, INK_IVORY, 1, k);
    else p.num(NUM_M, n + 1, x - (p.numWidth(NUM_M, n + 1) * SWAP_NUM_K) / 2, cy, INK_IVORY, 1, SWAP_NUM_K);
    p.img(n === SWITCH_AUTO ? this.autoWord : this.words.switch, x, y + WY * k, INK_IVORY, 1, k);
  }
}

/** 次の隊の番号の大きさ（矢印の輪の中いっぱい） */
const SWAP_NUM_K = 1.18;
/** 冷えている盤の面の色 */
const ASLEEP_TINT = 0xa9b6c0;
