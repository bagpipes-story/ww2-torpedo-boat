// 艇の札の上の段（v0.13.20）: 見つかり方（目の印・題・見つかる距離）と速さ（速力帯・kt）。速さが距離を買う、を 1 目で。
// 見つかった瞬間は升ごと赤く塗って 2.4 秒、その後は紺に戻して目・語・数だけ赤い（撃たれ続ける間に画面を赤く塗りつぶさない）。題は「発見された！」「照射中！」「照明弾！」「煙幕の中」に替わり、見失われる間は細い帯が縮む。
// 見つかっていない間の目は速さの帯に従う: 停止・静音は閉じた目、巡航は半目、全速は見開いた目が速さと同じ橙＝「速いほど見つかる」が見える。敵が距離のそばなら琥珀。
// 見つかったまま煙で線が切れている間は、赤い字と縮む帯のまま、印だけ赤い雲に（敵はまだ覚えている）。
// jp_02 は空からの見え方（機の印）、jp_03 は次の波まで（見つかる距離の無い任務）。
import { CARD, CARD_BRIGHT_S, CARD_RED_FADE_S, CARD_RED_OFF_S, CARD_RED_S, HERO, type CardWord } from '../config/hud-card-config';
import { NUM_H, NUM_L } from '../config/hud-atlas-config';
import { INK_AMBER, INK_IVORY, INK_LUME, INK_ORANGE, INK_RED, INK_RED_DEEP, INK_SMOKE, INK_WHITE } from '../config/hud-ink-config';
import { cardKey } from '../assets/hud-glyphs';
import type { HudFrame } from '../assets/hud-atlas-build';
import {
  AIR_HIDDEN, AIR_NONE, AIR_RADAR, STEALTH_AIR, STEALTH_CLEAR, STEALTH_FLARE, STEALTH_LIT, STEALTH_NEAR, STEALTH_SEEN, STEALTH_SMOKE, WAVE_NEXT, WAVE_NONE, WAVE_OFF, stealthHot, type HudView,
} from '../core/hud-view';
import type { HudPen } from '../systems/hud-pen';
import { Bright, cardBar, cardCap, cardDash } from './boat-card-parts';

/** 赤く塗ってから次に塗るまで（見つかる・外れるを繰り返す間に点滅しない） */
const REPAINT_S = 6;
const RANGE_STEP_M = 50;
/** 速力帯 → 札の色（帯の語と kt と、見つかっていない間の目と距離）: 全速だけ橙 */
const BAND_INK = [INK_IVORY, INK_IVORY, INK_IVORY, INK_ORANGE] as const;
/** 橙の数のいちばん薄い濃さ（ふだんの 0.8 では紺の上で茶色に濁る） */
const ORANGE_A = 0.95;

export class CardHero {
  private readonly eyes: { shut: HudFrame; half: HudFrame; open: HudFrame; smoke: HudFrame; plane: HudFrame; radar: HudFrame; beam: HudFrame; flare: HudFrame; rain: HudFrame };
  private readonly w: Record<'range' | 'seen' | 'lit' | 'flare' | 'hidden' | 'wave' | 'waveNone' | 'air' | 'airRadar' | 'noShips', HudFrame>;
  private readonly bands: readonly HudFrame[];
  private readonly m: HudFrame;
  private readonly kt: HudFrame;
  private wasHot = false;
  private seat = NaN;
  private redS = 0;
  private sinceRedS = REPAINT_S;
  private readonly rangeB = new Bright();
  private readonly bandB = new Bright();

  constructor(pen: HudPen, private readonly v: HudView) {
    const f = (n: string): HudFrame => pen.frameOf(n);
    const w = (n: CardWord): HudFrame => pen.frameOf(cardKey(n));
    this.eyes = { shut: f('eyeShut'), half: f('eyeHalf'), open: f('eyeOpen'), smoke: f('smoke'), plane: f('plane'), radar: f('radar'), beam: f('beam'), flare: f('flare'), rain: f('rain') };
    this.w = { range: w('range'), seen: w('seen'), lit: w('lit'), flare: w('flare'), hidden: w('hidden'), wave: w('wave'), waveNone: w('waveNone'), air: w('air'), airRadar: w('airRadar'), noShips: w('noShips') };
    this.bands = [w('stop'), w('silent'), w('cruise'), w('full')];
    this.m = pen.unitOf(NUM_L, 'm');
    this.kt = pen.unitOf(NUM_L, 'kt');
  }

  tick(dt: number): void {
    const { v } = this;
    const hot = stealthHot(v.stealth);
    this.sinceRedS += dt;
    if (v.seat !== this.seat) { // 別の艇に乗った: もう見つかっている隊なら赤く塗らない（今見つかったのではない）・数も光らせない
      if (!Number.isNaN(this.seat)) this.wasHot = hot;
      this.seat = v.seat;
      this.redS = 0;
      this.rangeB.forget();
      this.bandB.forget();
    }
    if (hot && !this.wasHot && this.sinceRedS > REPAINT_S) {
      this.redS = CARD_RED_S + CARD_RED_FADE_S;
      this.sinceRedS = 0;
    }
    if (!hot) this.redS = Math.min(this.redS, CARD_RED_OFF_S); // 見失われたらすぐ消す（赤い板の上に閉じた目を残さない）
    this.wasHot = hot;
    this.redS = Math.max(0, this.redS - dt);
    this.rangeB.step(v.stealth * 100 + Math.round(v.detectM / RANGE_STEP_M), dt, CARD_BRIGHT_S);
    this.bandB.step(v.band, dt, CARD_BRIGHT_S);
  }

  draw(p: HudPen, t: number, solid: HudFrame): void {
    const red = Math.min(1, this.redS / CARD_RED_FADE_S);
    if (red > 0) p.plate(solid, CARD.x + 3, CARD.y + 3, HERO.split - CARD.x - 5, CARD.rowB - CARD.y - 5, INK_RED_DEEP, 0.96 * red);
    if (this.v.waveState !== WAVE_OFF) this.wave(p, t);
    else this.look(p, t, red);
    this.speed(p);
  }

  /** 見つかり方: 目・題・見つかる距離 */
  private look(p: HudPen, t: number, red: number): void {
    const { v, w, eyes } = this;
    const s = v.stealth;
    const hot = stealthHot(s);
    const radar = v.air === AIR_RADAR;
    const smoke = s === STEALTH_SMOKE;
    const near = s === STEALTH_NEAR;
    const clear = s === STEALTH_CLEAR || v.air === AIR_HIDDEN;
    const flying = v.air !== AIR_NONE;
    const band = flying || clear || smoke ? 0 : v.band; // 空から見られる任務・煙の中・相手がいない間は速さの色を付けない
    const icon = s === STEALTH_LIT ? eyes.beam : s === STEALTH_FLARE ? eyes.flare : radar ? eyes.radar : flying && !clear ? eyes.plane : smoke || (s === STEALTH_SEEN && v.smoked) ? eyes.smoke : hot || band === 3 ? eyes.open : near || band === 2 ? eyes.half : eyes.shut;
    const calm = BAND_INK[band]!;
    const ink = hot ? (red > 0.5 ? INK_WHITE : INK_RED) : near ? INK_AMBER : smoke ? INK_SMOKE : calm;
    const beat = hot && red <= 0.5 ? 0.86 + 0.14 * Math.sin(t * 5) : 1;
    p.img(icon, HERO.eyeX, HERO.eyeY, ink, clear ? 0.45 : hot ? beat : near || smoke ? 1 : band === 3 ? ORANGE_A : this.rangeB.a, hot ? 1 : 0.92);
    // 敵の艦隊がみな去った（夜明け）: 題を「狙う艦なし」に（追っていた人に、もう相手がいないと分かる）
    const gone = s === STEALTH_CLEAR && v.tallyGone && !v.noBoat;
    const word = !hot ? (gone ? w.noShips : smoke ? w.hidden : flying ? w.air : w.range) : s === STEALTH_LIT ? w.lit : s === STEALTH_FLARE ? w.flare : s === STEALTH_AIR && radar ? w.air : w.seen;
    cardCap(p, word, HERO.x, HERO.capY, hot || smoke ? ink : near ? INK_AMBER : INK_LUME, hot || smoke ? 1 : gone ? 0.85 : clear ? 0.42 : near ? 0.95 : 0.7);
    if (clear || v.detectM <= 0) {
      if (!hot) cardDash(p, HERO.x, HERO.numY); // 狙う艦がいない・止まっていて見えない
      return;
    }
    if (radar) { // レーダーに距離は無い（止まっていても映る）
      cardCap(p, w.airRadar, HERO.x, HERO.numY, ink, 1);
      return;
    }
    const n = Math.round(v.detectM / RANGE_STEP_M) * RANGE_STEP_M;
    const inkN = hot || near ? ink : calm;
    const a = hot || near ? 1 : band === 3 ? ORANGE_A : this.rangeB.a;
    const r = p.num(NUM_H, n, HERO.x, HERO.numY, inkN, a);
    p.img(this.m, r + this.m.w / 2 - 1, HERO.numY + 5, inkN, 0.72 * a);
    if (v.rain) p.img(eyes.rain, Math.min(HERO.rainX, r + this.m.w + 14), HERO.numY + 1, red > 0.5 ? INK_WHITE : 0x9cc4e6, 0.95, 0.42);
    if (hot && s !== STEALTH_AIR && v.hold01 > 0.01 && v.hold01 < 0.995) cardBar(p, HERO.x, HERO.barY, HERO.barW, HERO.barH, v.hold01, red > 0.5 ? INK_WHITE : INK_RED, 1); // 見失われかけ
  }

  /** 空襲下の退避（jp_03）: 次の波まで。10 秒を切れば赤。空襲が去った後は当てはまる波が無いので横棒 */
  private wave(p: HudPen, t: number): void {
    const { v, w } = this;
    const on = v.waveState === WAVE_NEXT;
    const near = on && v.waveS <= 10;
    const ink = near ? INK_RED : INK_LUME;
    p.img(this.eyes.plane, HERO.eyeX, HERO.eyeY, ink, on ? (near ? 0.8 + 0.2 * Math.sin(t * 7) : 0.9) : 0.45, 0.86);
    cardCap(p, w.wave, HERO.x, HERO.capY, ink, on || v.waveState === WAVE_NONE ? 0.72 : 0.42);
    if (on) p.clock(NUM_H, Math.max(0, Math.ceil(v.waveS)), HERO.x, HERO.numY, near ? INK_RED : INK_IVORY, near ? 1 : 0.9);
    else if (v.waveState === WAVE_NONE) cardCap(p, w.waveNone, HERO.x, HERO.numY, INK_IVORY, 0.8);
    else cardDash(p, HERO.x, HERO.numY);
  }

  /** 速力帯と kt（いつも同じ色）。守る上限を超えていれば明るく、全速でなければ琥珀に（全速はもう橙＝隣に似た色を 2 つ置かない。赤は見つかった時と敵だけ。超えた輪は舵輪の面が赤くなる） */
  private speed(p: HudPen): void {
    const { v } = this;
    if (v.noBoat) return cardDash(p, HERO.speedX, HERO.numY);
    const ink = v.over && v.band < 3 ? INK_AMBER : BAND_INK[v.band]!;
    cardCap(p, this.bands[v.band]!, HERO.speedX, HERO.capY, ink, 1);
    const a = v.over ? 1 : v.band === 3 ? ORANGE_A : this.bandB.a;
    const r = p.num(NUM_H, Math.max(0, Math.round(v.speedKt)), HERO.speedX, HERO.numY, ink, a);
    p.img(this.kt, r + this.kt.w / 2, HERO.numY + 5, ink, 0.66 * a);
  }
}
