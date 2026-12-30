// 艇の札の右の列（v0.13.20。ある任務だけ）: その任務の相手。沈めるのが目的の任務（［任務］の行の無い us_02・us_04・us_06・jp_06）は相手の艦影（沈めた艦に金の線）、多ければ艦影 1 つと「沈めた/全部」。
// 殴り込みは沈めた護衛 n/N、jp_05 は機関の熱、jp_04 は揚陸の残り。出すのは HUD と Briefing がもう言っている数だけ。値は core/hud-view から。
import { CARD, CARD_BRIGHT_S, CARD_TALLY_MAX, SIDE, TILE, type CardWord } from '../config/hud-card-config';
import { NUM_L, NUM_M } from '../config/hud-atlas-config';
import { INK_AMBER, INK_BLUE, INK_DIM, INK_GOLD, INK_IVORY, INK_LUME, INK_ORANGE, INK_RED } from '../config/hud-ink-config';
import { cardKey } from '../assets/hud-glyphs';
import type { HudFrame } from '../assets/hud-atlas-build';
import { LAND_DONE, LAND_GOING, LAND_LOST, TALLY_ESCORTS, TALLY_NONE, type HudView } from '../core/hud-view';
import type { HudPen } from '../systems/hud-pen';
import { Bright, cardBar } from './boat-card-parts';

/** 沈めた艦影の色（灰） */
const SUNK_INK = 0x6f8294;
const { capY: CY, numY: NY, barY: BY, barH: BH } = TILE;

export class CardSide {
  private readonly f: Record<'silDD' | 'silAP' | 'strike' | 'engine' | 'glow', HudFrame>;
  private readonly w: Record<'heat' | 'heatWarn' | 'heatFinal' | 'limp' | 'land' | 'landDone' | 'landLost' | 'escorts', HudFrame>;
  private readonly sec: HudFrame;
  private readonly sunkB = new Bright();
  private readonly heatB = new Bright();

  constructor(pen: HudPen, private readonly v: HudView) {
    const f = (n: string): HudFrame => pen.frameOf(n);
    const w = (n: CardWord): HudFrame => pen.frameOf(cardKey(n));
    this.f = { silDD: f('silDD'), silAP: f('silAP'), strike: f('strike'), engine: f('engine'), glow: f('glow') };
    this.w = { heat: w('heat'), heatWarn: w('heatWarn'), heatFinal: w('heatFinal'), limp: w('limp'), land: w('land'), landDone: w('landDone'), landLost: w('landLost'), escorts: w('escorts') };
    this.sec = pen.unitOf(NUM_L, 's');
  }

  tick(dt: number): void {
    const { v } = this;
    this.sunkB.step(v.tallySunk * 4 + v.tallyTransport, dt, CARD_BRIGHT_S);
    this.heatB.step(v.heatStage, dt, CARD_BRIGHT_S);
  }

  draw(p: HudPen, t: number): void {
    const { v } = this;
    if (v.tally === TALLY_ESCORTS) this.escorts(p);
    else if (v.tally !== TALLY_NONE) this.ships(p);
    else if (!Number.isNaN(v.heat01)) this.heat(p, t);
    else this.landing(p);
  }

  private ship(p: HudPen, f: HudFrame, y: number, sunk: boolean, k: number): void {
    const { v } = this;
    p.img(f, SIDE.cx, y, sunk ? SUNK_INK : v.tallyGone ? INK_DIM : INK_RED, sunk ? 0.85 : v.tallyGone ? 0.4 : 0.92, k);
    if (sunk) p.img(this.f.strike, SIDE.cx, y, INK_GOLD, 1, k);
  }
  /** 沈める相手の艦影: 4 隻までは縦に並べる */
  private ships(p: HudPen): void {
    const { v, f } = this;
    const n = v.tallyOf + (v.tallyTransport > 0 ? 1 : 0);
    if (n <= CARD_TALLY_MAX) {
      const pitch = n <= 2 ? 44 : n === 3 ? 38 : 30;
      const k = n <= 3 ? 0.88 : 0.8;
      const y0 = CARD.y + CARD.h / 2 - ((n - 1) * pitch) / 2;
      for (let i = 0; i < v.tallyOf; i++) this.ship(p, f.silDD, y0 + i * pitch, i < v.tallySunk, k);
      if (v.tallyTransport > 0) this.ship(p, f.silAP, y0 + v.tallyOf * pitch, v.tallyTransport === 2, k);
      return;
    }
    this.ship(p, f.silDD, SIDE.topY, v.tallySunk >= v.tallyOf, 0.88);
    if (v.tallyTransport > 0) {
      this.count(p, v.tallySunk, v.tallyOf, CARD.rowB + 8);
      this.ship(p, f.silAP, 120, v.tallyTransport === 2, 0.8);
    } else this.countBar(p);
  }
  /** 沈めた/全部（真ん中ぞろえ） */
  private count(p: HudPen, n: number, of: number, y: number): void {
    const lit = this.sunkB.on01 > 0;
    const w = p.numWidth(NUM_L, n) + p.numWidth(NUM_M, of) + 13;
    const r = p.num(NUM_L, n, SIDE.cx - w / 2, y, n > 0 || lit ? INK_GOLD : INK_IVORY, this.sunkB.a);
    p.num(NUM_M, of, p.sign(NUM_M, '/', r, y + 4, INK_LUME, 0.62), y + 4, INK_LUME, 0.72);
  }
  private countBar(p: HudPen): void {
    const { v } = this;
    this.count(p, v.tallySunk, v.tallyOf, NY);
    cardBar(p, SIDE.x, BY, SIDE.w, BH, v.tallySunk / Math.max(1, v.tallyOf), INK_GOLD, 0.95);
  }
  private escorts(p: HudPen): void {
    const { v, w } = this;
    this.ship(p, this.f.silDD, SIDE.topY, v.tallySunk >= v.tallyOf, 0.88);
    p.img(w.escorts, SIDE.cx, CY, INK_LUME, 0.72);
    this.countBar(p);
  }

  /** 機関の熱（jp_05）: 歯車・題・過熱／限界／不調の秒・帯 */
  private heat(p: HudPen, t: number): void {
    const { v, w, f } = this;
    const s = v.heatStage;
    const ink = s >= 2 ? INK_RED : s === 1 ? INK_ORANGE : INK_LUME;
    const beat = s >= 2 ? 0.88 + 0.12 * Math.sin(t * 8) : 1;
    if (s >= 2) p.img(f.glow, SIDE.cx, SIDE.topY, INK_RED, 0.4 * beat, 0.95);
    p.img(f.engine, SIDE.cx, SIDE.topY, ink, s === 0 ? 0.72 : beat, 0.92, s >= 3 ? 0 : t * (18 + 60 * v.heat01));
    p.img(s >= 3 ? w.limp : w.heat, SIDE.cx, CY, s === 0 ? INK_LUME : ink, s === 0 ? 0.72 : 1);
    if (s >= 3) {
      const n = Math.ceil(v.limpS);
      const wd = p.numWidth(NUM_L, n) + this.sec.w - 6;
      p.img(this.sec, p.num(NUM_L, n, SIDE.cx - wd / 2, NY, INK_RED) + this.sec.w / 2 - 1, NY + 4, INK_RED, 0.8);
    } else if (s > 0) p.img(s === 1 ? w.heatWarn : w.heatFinal, SIDE.cx, NY, ink, beat);
    else {
      const n = Math.round(v.heat01 * 100);
      const wd = p.numWidth(NUM_L, n) + 13;
      p.sign(NUM_M, '%', p.num(NUM_L, n, SIDE.cx - wd / 2, NY, INK_IVORY, this.heatB.a) + 1, NY + 4, INK_LUME, 0.62);
    }
    cardBar(p, SIDE.x, BY, SIDE.w, BH, v.heat01, s === 0 ? INK_AMBER : ink, 1);
  }

  /** 揚陸（jp_04）: 味方の輸送船・残りの秒・割合。済めば「完了」、先に沈めば「沈没」 */
  private landing(p: HudPen): void {
    const { v, w } = this;
    const lost = v.land === LAND_LOST;
    p.img(this.f.silAP, SIDE.cx, SIDE.topY, lost ? SUNK_INK : INK_BLUE, 0.95, 0.88);
    if (lost) p.img(this.f.strike, SIDE.cx, SIDE.topY, INK_RED, 1, 0.88);
    p.img(w.land, SIDE.cx, CY, INK_LUME, 0.72);
    if (v.land === LAND_GOING) {
      const wd = p.numWidth(NUM_L, v.landS) + this.sec.w - 6;
      p.img(this.sec, p.num(NUM_L, v.landS, SIDE.cx - wd / 2, NY, INK_IVORY, v.landS <= 10 ? 1 : 0.86) + this.sec.w / 2 - 1, NY + 4, INK_LUME, 0.72);
    } else p.img(v.land === LAND_DONE ? w.landDone : w.landLost, SIDE.cx, NY, v.land === LAND_DONE ? INK_BLUE : INK_RED);
    cardBar(p, SIDE.x, BY, SIDE.w, BH, v.land === LAND_DONE ? 1 : v.land01, lost ? INK_RED : INK_BLUE, 0.95);
  }
}
