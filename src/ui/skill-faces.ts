// 技能の盤の顔（v0.13.20）: 煙幕・切替・見張り・消火・識別。形は印で分かる物だけにし、短い語は任務の始まりの数秒と、要る時だけ出す（ui/battle-hud の labels01）。
// 煙幕: 輪＝張っている残り → 次に使えるまで。消火: ふだんは沈めておき、燃えたら右側で一番目立つ（赤い面・脈・進みの輪・左に「火災！」）。見張り: 出しっぱなしの間は琥珀。
// 識別: 求められている間だけ青く灯り、残りの秒の輪が閉じる。切替: 真ん中に次の隊の番号。値は core/hud-view から読むだけ。
import { HALO_OUT, PAD_SKILL } from '../config/hud-dial-config';
import { NUM_L, NUM_M } from '../config/hud-atlas-config';
import { INK_AMBER, INK_BLUE, INK_DIM, INK_IVORY, INK_LUME, INK_RED, INK_RED_DEEP, INK_SMOKE, INK_WHITE } from '../config/hud-ink-config';
import { wordKey } from '../assets/hud-glyphs';
import type { HudFrame } from '../assets/hud-atlas-build';
import type { SkillKind } from '../config/hud-pad-config';
import { SWITCH_AUTO, SWITCH_NONE, type HudView } from '../core/hud-view';
import type { InputState } from '../core/input-state';
import type { HudDrawable } from '../systems/hud-layer';
import type { HudPen } from '../systems/hud-pen';
import type { MarkerField } from './marker-field';
import type { PadPanel } from './pad-panel';

const ICON: Readonly<Record<SkillKind, string>> = { smoke: 'smoke', switch: 'swap', lookout: 'lookout', douse: 'douse', identify: 'identify' };
const WORD: Readonly<Record<SkillKind, string>> = { smoke: 'bSmoke', switch: 'bSwitch', lookout: 'bLook', douse: 'bDouse', identify: 'bId' };

export class SkillFaces implements HudDrawable {
  private readonly pad: HudFrame;
  private readonly lamp: HudFrame;
  private readonly glow: HudFrame;
  private readonly solid: HudFrame;
  private readonly fireWord: HudFrame;
  private readonly autoWord: HudFrame;
  private readonly icons = {} as Record<SkillKind, HudFrame>;
  private readonly words = {} as Record<SkillKind, HudFrame>;
  t = 0;
  /** 語の濃さ 0〜1（始まりの数秒だけ 1） */
  labels01 = 1;

  constructor(pen: HudPen, private readonly v: HudView, private readonly panel: PadPanel, private readonly input: InputState) {
    this.pad = pen.frameOf('pad44');
    this.lamp = pen.frameOf('lamp44');
    this.glow = pen.frameOf('glow');
    this.solid = pen.frameOf('solid');
    this.fireWord = pen.frameOf(wordKey('fire'));
    this.autoWord = pen.frameOf(wordKey('bAuto'));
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
      switch (s.kind) {
        case 'smoke': this.smoke(p, x, s.y, k); break;
        case 'switch': this.swap(p, x, s.y, k); break;
        case 'lookout': this.plain(p, 'lookout', x, s.y, k, this.input.lookout, false); break;
        case 'douse': this.douse(p, x, s.y, k); break;
        default: this.identify(p, x, s.y, k);
      }
      if (b.press01 > 0.01) p.arc(x, s.y, PAD_SKILL.r + HALO_OUT, 7, 0, 360, INK_LUME, 0.85 * b.press01, 0.85 * b.press01, true);
    }
  }

  /** 印と語: 語が出ている間は印を少し上へ小さく */
  private mark(p: HudPen, kind: SkillKind, x: number, y: number, k: number, tint: number, a: number, word01: number): void {
    p.img(this.icons[kind], x, y - 8 * word01, tint, a, (1.06 - 0.2 * word01) * k);
    if (word01 > 0.02) p.img(this.words[kind], x, y + 23, tint, a * word01);
  }

  private plain(p: HudPen, kind: SkillKind, x: number, y: number, k: number, on: boolean, off: boolean): void {
    p.img(this.pad, x, y, INK_WHITE, off ? 0.55 : 1, k);
    if (on) {
      p.img(this.lamp, x, y, INK_AMBER, 0.34, k);
      p.arc(x, y, PAD_SKILL.r - 2.4, 3, 0, 360, INK_AMBER, 1);
    }
    this.mark(p, kind, x, y, k, on ? INK_AMBER : INK_IVORY, off ? 0.36 : 1, this.labels01);
  }

  private smoke(p: HudPen, x: number, y: number, k: number): void {
    const { v } = this;
    const R = PAD_SKILL.r - 5.5;
    const laying = v.smokeLeftS > 0;
    const cooling = !laying && v.smokeCoolS > 0;
    p.img(this.pad, x, y, INK_WHITE, cooling ? 0.8 : 1, k);
    if (laying) {
      p.img(this.lamp, x, y, INK_SMOKE, 0.4, k);
      p.arc(x, y, R, 5, 0, 360 * Math.min(1, v.smokeLeftS / v.smokeTotalS), INK_WHITE, 0.95);
      p.img(this.icons.smoke, x, y - 9, INK_IVORY, 1, 0.84 * k);
      this.secs(p, x, y + 21, v.smokeLeftS, INK_IVORY);
    } else if (cooling) {
      p.arc(x, y, R, 4, 0, 360, 0x02060d, 0.7);
      p.arc(x, y, R, 4, 0, 360 * (1 - Math.min(1, v.smokeCoolS / v.smokeCoolTotalS)), INK_DIM, 0.95);
      p.img(this.icons.smoke, x, y - 9, INK_DIM, 0.5, 0.84 * k);
      this.secs(p, x, y + 21, v.smokeCoolS, INK_LUME);
    } else {
      p.arc(x, y, PAD_SKILL.r - 3, 2, 0, 360, INK_LUME, 0.4);
      this.mark(p, 'smoke', x, y, k, INK_IVORY, 1, this.labels01);
    }
  }

  private secs(p: HudPen, x: number, y: number, s: number, tint: number): void {
    const n = Math.ceil(s);
    p.num(NUM_M, n, x - p.numWidth(NUM_M, n) / 2, y, tint);
  }

  private douse(p: HudPen, x: number, y: number, k: number): void {
    const { v } = this;
    if (!v.fire) {
      this.plain(p, 'douse', x, y, k, false, true);
      return;
    }
    const beat = 0.5 + 0.5 * Math.sin(this.t * 7.5);
    p.img(this.glow, x, y, INK_RED, 0.3 + 0.4 * beat, 1.75);
    p.img(this.pad, x, y, INK_WHITE, 1, k);
    p.img(this.lamp, x, y, INK_RED_DEEP, 0.92, k);
    p.arc(x, y, PAD_SKILL.r + 5, 6, 0, 360, 0x04080f, 0.65);
    if (v.douse01 > 0) p.arc(x, y, PAD_SKILL.r + 5, 6, 0, 360 * v.douse01, INK_WHITE, 1);
    else p.arc(x, y, PAD_SKILL.r + 5, 3, 0, 360, INK_RED, 0.5 + 0.5 * beat);
    p.img(this.icons.douse, x, y - 8, INK_WHITE, 1, 0.92 * k);
    p.img(this.words.douse, x, y + 23, INK_WHITE, 1);
    this.tag(p, x, y, this.fireWord, INK_RED_DEEP);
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
      this.plain(p, 'identify', x, y, k, false, true);
      return;
    }
    const beat = 0.5 + 0.5 * Math.sin(this.t * 12);
    p.img(this.glow, x, y, INK_BLUE, 0.35 + 0.4 * beat, 1.75);
    p.img(this.pad, x, y, INK_WHITE, 1, k);
    p.img(this.lamp, x, y, 0x2f77c4, 0.6 + 0.35 * beat, k);
    p.arc(x, y, PAD_SKILL.r + 5, 6, 0, 360, 0x04080f, 0.65);
    if (v.identifyLeftS > 0) p.arc(x, y, PAD_SKILL.r + 5, 6, 0, 360 * Math.min(1, v.identifyLeftS / v.identifyTotalS), INK_WHITE, 1);
    p.img(this.icons.identify, x, y - 8, INK_WHITE, 1, 0.9 * k);
    p.img(this.words.identify, x, y + 23, INK_WHITE, 1);
  }

  private swap(p: HudPen, x: number, y: number, k: number): void {
    const n = this.v.nextSquad;
    const off = n === SWITCH_NONE;
    p.img(this.pad, x, y, INK_WHITE, off ? 0.55 : 1, k);
    p.img(this.icons.switch, x, y, off ? INK_DIM : INK_BLUE, off ? 0.4 : 0.95, 1.42 * k, 0);
    if (n === SWITCH_AUTO) p.img(this.autoWord, x, y, INK_IVORY, 1, 0.92);
    else if (!off) p.num(NUM_L, n + 1, x - p.numWidth(NUM_L, n + 1) / 2, y, INK_IVORY);
    if (!off && this.labels01 > 0.02) p.img(this.words.switch, x - PAD_SKILL.r - 34, y, INK_IVORY, this.labels01);
  }
}
